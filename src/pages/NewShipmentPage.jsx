import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useOrgData } from '../context/OrgDataContext'
import { listBalances } from '../data/queries'
import { can, CAN_CREATE, lotLabel, unitOf, suggestReference, fromLocalInput, expiryStatus, qty } from '../domain/ops'
import { parseCount } from '../domain/quantity'
import { messageFor } from '../domain/messages'
import {Button, Card, Field, Notice, Page, Loading, Unavailable, inputCls } from '../components/ui'
import { useResource } from '../hooks/useResource'

let lineKey = 0
const newLine = () => ({ key: ++lineKey, lotId: '', quantity: '' })

export default function NewShipmentPage() {
  const { supabase, org, memberships, adapter } = useAuth()
  const { activeSites, lots, lotsById, productsById } = useOrgData()
  const navigate = useNavigate()
  const balances = useResource(`bal:${org.id}`, () => listBalances(supabase, org.id))

  const [reference, setReference] = useState(suggestReference)
  const [fromSite, setFromSite] = useState('')
  const [toSite, setToSite] = useState('')
  const [due, setDue] = useState('')
  const [lines, setLines] = useState([newLine()])
  const [errors, setErrors] = useState([])
  const [failed, setFailed] = useState(null) // a network-failed submission to retry as-is
  const [busy, setBusy] = useState(false)

  const originChoices = activeSites.filter((s) => can(memberships, CAN_CREATE, s.id))
  if (originChoices.length === 0) {
    return (
      <Page title="New shipment">
        <Notice kind="warn">Your role can't create shipments. Ask an admin, coordinator or storekeeper.</Notice>
      </Page>
    )
  }

  const usableAt = (lotId) => balances.data?.find((b) => b.site_id === fromSite && b.lot_id === lotId)?.usable ?? 0
  const lotChoices = fromSite ? lots.filter((l) => usableAt(l.id) > 0) : []

  // Changing the origin invalidates the chosen lots.
  function changeOrigin(id) {
    setFromSite(id)
    setLines([newLine()])
    if (id === toSite) setToSite('')
  }

  function setLine(key, patch) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  }

  function validate() {
    const problems = []
    if (!reference.trim()) problems.push(messageFor('INVALID_REFERENCE'))
    if (!fromSite || !toSite) problems.push('Choose an origin and a destination.')
    if (fromSite && fromSite === toSite) problems.push(messageFor('SAME_SITE'))
    const chosen = lines.filter((l) => l.lotId)
    if (chosen.length === 0) problems.push(messageFor('NO_LINES'))
    if (new Set(chosen.map((l) => l.lotId)).size !== chosen.length) problems.push(messageFor('DUPLICATE_LINE'))
    for (const l of chosen) {
      const q = parseCount(l.quantity)
      const label = lotLabel(lotsById[l.lotId], productsById)
      if (!Number.isSafeInteger(q) || q <= 0) problems.push(`${label}: enter a whole quantity above zero.`)
      else if (q > usableAt(l.lotId)) problems.push(`${label}: only ${usableAt(l.lotId)} usable at the origin.`)
    }
    return problems
  }

  async function submit(e) {
    e.preventDefault()
    const problems = validate()
    setErrors(problems)
    if (problems.length) return
    setBusy(true)
    const r = failed
      ? await adapter.retry(failed)
      : await adapter.createTransfer({
          org: org.id, reference: reference.trim(), fromSite, toSite, dueAt: fromLocalInput(due),
          lines: lines.filter((l) => l.lotId).map((l) => ({ lotId: l.lotId, quantity: parseCount(l.quantity) })),
        })
    setBusy(false)
    if (r.ok) { navigate(`/shipments/${r.data.transfer.id}`); return }
    setFailed(r.retryable ? r : null)
    setErrors([messageFor(r.code)])
  }

  // Editing the form after a network failure starts a fresh submission.
  const edit = (fn) => (...args) => { setFailed(null); fn(...args) }

  return (
    <Page title="New shipment" subtitle="Nothing moves until the shipment is dispatched. Stock is checked again at dispatch.">
      <form onSubmit={submit} className="space-y-5">
        <Card title="Route">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Reference" htmlFor="ref">
              <input id="ref" className={`${inputCls} font-mono`} value={reference} onChange={edit((e) => setReference(e.target.value))} />
            </Field>
            <Field label="Due at destination (optional)" htmlFor="due" hint="Used to judge whether the first receipt was on time.">
              <input id="due" type="datetime-local" className={inputCls} value={due} onChange={edit((e) => setDue(e.target.value))} />
            </Field>
            <Field label="From" htmlFor="from">
              <select id="from" className={inputCls} value={fromSite} onChange={edit((e) => changeOrigin(e.target.value))}>
                <option value="">Choose origin</option>
                {originChoices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="To" htmlFor="to">
              <select id="to" className={inputCls} value={toSite} onChange={edit((e) => setToSite(e.target.value))}>
                <option value="">Choose destination</option>
                {activeSites.filter((s) => s.id !== fromSite).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
          </div>
        </Card>

        <Card title="Lines" actions={
          <Button onClick={edit(() => setLines((ls) => [...ls, newLine()]))} disabled={!fromSite}><Plus size={14} /> Add line</Button>
        }>
          {!fromSite ? <p className="text-sm text-muted">Choose an origin to see the lots it can send.</p> :
            balances.initialLoading ? <Loading /> :
            !balances.ok ? <Unavailable what="Stock at the origin" code={balances.code} onRetry={balances.reload} /> :
            lotChoices.length === 0 ? <p className="text-sm text-muted">This site has no usable stock to send.</p> : (
              <div className="space-y-3">
                {lines.map((l, i) => {
                  const lot = lotsById[l.lotId]
                  const exp = lot ? expiryStatus(lot.expiry) : 'none'
                  return (
                    <div key={l.key} className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end">
                      <Field label={`Lot ${i + 1}`} htmlFor={`lot-${l.key}`}
                        hint={lot ? `${qty(usableAt(l.lotId), unitOf(lot, productsById))} usable${lot.expiry ? ` · expires ${lot.expiry}` : ''}` : undefined}>
                        <select id={`lot-${l.key}`} className={inputCls} value={l.lotId} onChange={edit((e) => setLine(l.key, { lotId: e.target.value }))}>
                          <option value="">Choose lot</option>
                          {lotChoices.map((x) => (
                            <option key={x.id} value={x.id}>{lotLabel(x, productsById)} — {usableAt(x.id)} usable{x.expiry ? ` · exp ${x.expiry}` : ''}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label={`Quantity${lot ? ` (${unitOf(lot, productsById)})` : ''}`} htmlFor={`qty-${l.key}`}>
                        <input id={`qty-${l.key}`} inputMode="numeric" className={`${inputCls} tabular-nums`} value={l.quantity}
                          onChange={edit((e) => setLine(l.key, { quantity: e.target.value }))} />
                      </Field>
                      <Button variant="ghost" aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1}
                        onClick={edit(() => setLines((ls) => ls.filter((x) => x.key !== l.key)))}><Trash2 size={16} /></Button>
                      {exp === 'expired' && <div className="sm:col-span-3"><Notice kind="error">This lot has expired and will be refused at dispatch.</Notice></div>}
                      {exp === 'soon' && <div className="sm:col-span-3"><Notice kind="warn">This lot expires within 60 days.</Notice></div>}
                    </div>
                  )
                })}
              </div>
            )}
        </Card>

        {errors.length > 0 && <Notice kind="error"><ul className="list-inside list-disc">{errors.map((x, i) => <li key={i}>{x}</li>)}</ul></Notice>}

        <div className="flex gap-2">
          <Button type="submit" variant="primary" busy={busy}>{failed ? 'Retry' : 'Create shipment'}</Button>
          <Link to="/shipments" className="inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm text-muted hover:text-ink">Cancel</Link>
        </div>
      </form>
    </Page>
  )
}
