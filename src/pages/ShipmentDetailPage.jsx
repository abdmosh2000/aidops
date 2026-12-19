import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, QrCode, RotateCw, X } from 'lucide-react'
import QRCode from 'qrcode'
import { useAuth } from '../context/AuthContext'
import { useOrgData } from '../context/OrgDataContext'
import { loadTransfer } from '../data/queries'
import {
  can, CAN_DISPATCH, CAN_RECEIVE, CAN_APPROVE_SHORTAGE, CAN_DECIDE_HOLD, lotLabel, unitOf,
  remainingToCount, previewReceipt, previewDecision, recordedAReceipt, minutesBetween,
  toLocalInput, fromLocalInput, formatDateTime, qty,
} from '../domain/ops'
import { parseCount } from '../domain/quantity'
import { messageFor } from '../domain/messages'
import {Button, Card, Chip, Field, Notice, Page, Loading, Unavailable, StatusChip, inputCls } from '../components/ui'
import { useResource } from '../hooks/useResource'

const BUCKET_LABEL = {
  external: 'opening', usable: 'usable', held: 'on hold', in_transit: 'in transit',
  outstanding: 'unconfirmed', shortage: 'approved shortage', disposed: 'disposed',
}

export default function ShipmentDetailPage() {
  const { id } = useParams()
  const { supabase, user, memberships, adapter } = useAuth()
  const { sitesById, lotsById, productsById } = useOrgData()
  const res = useResource(`transfer:${id}`, () => loadTransfer(supabase, id))
  const [notice, setNotice] = useState(null)
  const [failed, setFailed] = useState(null) // { label, result } — a network failure that can be retried as-is
  const [busy, setBusy] = useState(null)
  const [showQr, setShowQr] = useState(false)

  if (res.initialLoading) return <Page title="Shipment"><Loading /></Page>
  if (!res.ok) {
    return (
      <Page title="Shipment">
        <BackLink />
        <Unavailable what="This shipment" code={res.code} onRetry={res.code === 'NOT_FOUND' ? undefined : res.reload} />
      </Page>
    )
  }

  const { transfer: t, lines, receipts, movements } = res.data
  const from = sitesById[t.from_site]?.name ?? 'Unknown site'
  const to = sitesById[t.to_site]?.name ?? 'Unknown site'

  // Run a command. Success reloads the record; a version conflict reloads it
  // too, keeping whatever the user typed; a network failure can be retried with
  // the same operation id, so it can never be applied twice.
  async function run(label, send) {
    setBusy(label); setNotice(null)
    const r = await send()
    setBusy(null)
    if (r.ok) {
      setFailed(null)
      setNotice({ kind: 'success', text: r.replayed ? `${label}: this was already recorded. Nothing changed.` : `${label}: saved.` })
      res.reload()
      return true
    }
    if (r.code === 'VERSION_CONFLICT') res.reload()
    setFailed(r.retryable ? { label, result: r } : null)
    setNotice({ kind: 'error', text: messageFor(r.code) })
    return false
  }

  const canDispatch = t.status === 'pending' && can(memberships, CAN_DISPATCH, t.from_site)
  const openToCount = lines.filter((l) => remainingToCount(l) > 0)
  const canReceive = (t.status === 'dispatched' || t.status === 'receiving') && openToCount.length > 0 && can(memberships, CAN_RECEIVE, t.to_site)
  const selfRecorded = recordedAReceipt(receipts, user.id)
  const decisionLines = lines.filter((l) => l.outstanding > 0 || l.held > 0)

  return (
    <Page
      title={<span className="font-mono">{t.reference}</span>}
      subtitle={<span className="inline-flex items-center gap-2">{from} <ArrowRight size={14} aria-hidden="true" /> {to}</span>}
      actions={<>
        <Button onClick={() => setShowQr(true)}><QrCode size={16} /> Label</Button>
        <Button onClick={res.reload} busy={res.refreshing}><RotateCw size={14} /> Refresh</Button>
      </>}
    >
      <BackLink />

      {notice && (
        <Notice kind={notice.kind} action={failed && (
          <Button variant="secondary" className="min-h-[36px]" busy={busy === failed.label}
            onClick={() => run(failed.label, () => adapter.retry(failed.result))}>Retry</Button>
        )}>{notice.text}</Notice>
      )}

      <Card>
        <dl className="grid gap-4 text-sm sm:grid-cols-4">
          <div><dt className="text-xs uppercase tracking-wide text-muted">Status</dt><dd className="mt-1"><StatusChip status={t.status} /></dd></div>
          <div><dt className="text-xs uppercase tracking-wide text-muted">Due</dt><dd className="mt-1">{formatDateTime(t.due_at)}</dd></div>
          <div><dt className="text-xs uppercase tracking-wide text-muted">Dispatched</dt><dd className="mt-1">{formatDateTime(t.dispatched_at)}</dd></div>
          <div><dt className="text-xs uppercase tracking-wide text-muted">Record version</dt><dd className="mt-1 tabular-nums">{t.version}</dd></div>
        </dl>
      </Card>

      <Card title="Lines">
        <LinesTable lines={lines} lotsById={lotsById} productsById={productsById} />
      </Card>

      {canDispatch && (
        <DispatchPanel busy={busy} lines={lines} lotsById={lotsById} productsById={productsById}
          onDispatch={() => run('Dispatch', () => adapter.dispatch({ transferId: t.id, version: t.version }))}
          onCancel={(reason) => run('Cancel', () => adapter.cancel({ transferId: t.id, version: t.version, reason }))} />
      )}
      {t.status === 'pending' && !canDispatch && (
        <Notice kind="info">Waiting for a storekeeper or coordinator at {from} to dispatch this shipment.</Notice>
      )}

      {canReceive && (
        <ReceivePanel lines={openToCount} lotsById={lotsById} productsById={productsById} busy={busy === 'Receipt'} dispatchedAt={t.dispatched_at}
          onSubmit={(eventAt, entries) => run('Receipt', () => adapter.receive({ transferId: t.id, version: t.version, eventAt, lines: entries }))} />
      )}

      {decisionLines.length > 0 && (
        <Card title="Open decisions">
          <p className="mb-4 text-sm text-muted">
            The receiving team records what it counted. Differences and damaged stock are decided separately, by someone else.
          </p>
          <div className="space-y-4">
            {decisionLines.map((l) => (
              <DecisionPanel key={l.id} line={l} lot={lotsById[l.lot_id]} productsById={productsById}
                canShortage={can(memberships, CAN_APPROVE_SHORTAGE, t.to_site)}
                canHold={can(memberships, CAN_DECIDE_HOLD, t.to_site)}
                selfRecorded={selfRecorded} busy={busy}
                onDecide={(kind, quantity, reason) => run(
                  kind === 'shortage' ? 'Shortage approval' : kind === 'release' ? 'Release' : 'Disposal',
                  () => kind === 'shortage'
                    ? adapter.approveShortage({ transferId: t.id, version: t.version, lineId: l.id, quantity, reason })
                    : adapter.decideHold({ transferId: t.id, version: t.version, lineId: l.id, action: kind, quantity, reason }),
                )} />
            ))}
          </div>
        </Card>
      )}

      <History receipts={receipts} movements={movements} dueAt={t.due_at} lotsById={lotsById} productsById={productsById} />

      {showQr && <QrLabel reference={t.reference} from={from} to={to} transferId={t.id} onClose={() => setShowQr(false)} />}
    </Page>
  )
}

function BackLink() {
  return (
    <Link to="/shipments" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
      <ArrowLeft size={14} /> All shipments
    </Link>
  )
}

function LinesTable({ lines, lotsById, productsById }) {
  const cols = [
    ['planned', 'Planned'], ['in_transit', 'In transit'], ['accepted', 'Accepted'], ['held', 'On hold'],
    ['outstanding', 'Unconfirmed'], ['released', 'Released'], ['disposed', 'Disposed'], ['shortage', 'Shortage'],
  ]
  return (
    <>
    <ul className="space-y-3 sm:hidden">
      {lines.map((l) => {
        const lot = lotsById[l.lot_id]
        const unit = unitOf(lot, productsById)
        return (
          <li key={l.id} className="rounded-xl border border-line p-3">
            <div className="font-medium text-ink">{lotLabel(lot, productsById)}</div>
            <div className="mb-2 text-xs text-muted">{lot?.expiry ? `Expires ${lot.expiry}` : 'No expiry'}</div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              {cols.filter(([k]) => l[k] > 0 || k === 'planned').map(([k, label]) => (
                <div key={k} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className={`text-right tabular-nums ${k === 'outstanding' ? 'font-semibold text-disc' : k === 'held' ? 'font-semibold text-hold' : 'text-ink'}`}>{qty(l[k], unit)}</dd>
                </div>
              ))}
            </dl>
          </li>
        )
      })}
    </ul>
    <div className="hidden overflow-x-auto sm:block">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-muted">
            <th className="py-2">Lot</th>
            {cols.map(([k, label]) => <th key={k} className="py-2 text-right">{label}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {lines.map((l) => {
            const lot = lotsById[l.lot_id]
            return (
              <tr key={l.id}>
                <td className="py-2.5">
                  <div className="text-ink">{lotLabel(lot, productsById)}</div>
                  <div className="text-xs text-muted">{unitOf(lot, productsById)}{lot?.expiry ? ` · expires ${lot.expiry}` : ''}</div>
                </td>
                {cols.map(([k]) => (
                  <td key={k} className={`py-2.5 text-right tabular-nums ${l[k] ? 'text-ink' : 'text-muted/50'}`}>
                    {k === 'outstanding' && l[k] > 0 ? <Chip tone="disc">{l[k]}</Chip> : k === 'held' && l[k] > 0 ? <Chip tone="hold">{l[k]}</Chip> : l[k]}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
    </>
  )
}

function DispatchPanel({ busy, lines, lotsById, productsById, onDispatch, onCancel }) {
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  return (
    <Card title="Dispatch">
      <p className="text-sm text-muted">
        Dispatching moves {lines.map((l) => qty(l.planned, unitOf(lotsById[l.lot_id], productsById))).join(', ')} out of usable stock at the origin and into transit.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" busy={busy === 'Dispatch'} onClick={onDispatch}>Dispatch now</Button>
        {!cancelling && <Button variant="danger" onClick={() => setCancelling(true)}>Cancel shipment</Button>}
      </div>
      {cancelling && (
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <Field label="Reason for cancelling" htmlFor="cancel-reason">
            <input id="cancel-reason" className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <Button variant="danger" busy={busy === 'Cancel'} disabled={!reason.trim()} onClick={() => onCancel(reason.trim())}>Confirm cancel</Button>
          <Button variant="ghost" onClick={() => setCancelling(false)}>Keep shipment</Button>
        </div>
      )}
    </Card>
  )
}

// Counting form. Real counts start blank. Nothing changes until the server
// confirms; the preview shows what will happen to each line.
function ReceivePanel({ lines, lotsById, productsById, busy, dispatchedAt, onSubmit }) {
  const [counts, setCounts] = useState({})
  const [countedAt, setCountedAt] = useState(() => toLocalInput())
  const [countedAtEdited, setCountedAtEdited] = useState(false)
  const [errors, setErrors] = useState([])

  const entry = (id) => counts[id] || { accepted: '', held: '' }
  const touched = lines.filter((l) => entry(l.id).accepted !== '' || entry(l.id).held !== '')

  async function submit(e) {
    e.preventDefault()
    const problems = []
    const payload = []
    if (touched.length === 0) problems.push('Enter a count for at least one line.')
    for (const l of touched) {
      const a = entry(l.id).accepted === '' ? 0 : parseCount(entry(l.id).accepted)
      const h = entry(l.id).held === '' ? 0 : parseCount(entry(l.id).held)
      const p = previewReceipt(l, a, h)
      if (!p.ok) problems.push(`${lotLabel(lotsById[l.lot_id], productsById)}: ${messageFor(p.code)}`)
      else payload.push({ lineId: l.id, accepted: a, held: h })
    }
    // Untouched means "counted just now": send the exact time, not the minute
    // shown in the field, which could fall before the dispatch time.
    const eventAt = countedAtEdited ? fromLocalInput(countedAt) : new Date().toISOString()
    if (!eventAt) problems.push('Enter when the goods were counted.')
    else if (dispatchedAt && Date.parse(eventAt) < Date.parse(dispatchedAt)) problems.push(messageFor('INVALID_TIME'))
    setErrors(problems)
    if (problems.length) return
    if (await onSubmit(eventAt, payload)) { setCounts({}); setCountedAtEdited(false); setCountedAt(toLocalInput()) }
  }

  return (
    <Card title="Receive">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">Count what physically arrived. Leave a line blank if it hasn't been counted yet; it stays in transit.</p>
        <Field label="Counted at" htmlFor="counted-at" hint="When the goods were counted, even if you're entering it later.">
          <input id="counted-at" type="datetime-local" className={`${inputCls} sm:max-w-xs`} value={countedAt}
            min={dispatchedAt ? toLocalInput(dispatchedAt) : undefined}
            onChange={(e) => { setCountedAt(e.target.value); setCountedAtEdited(true) }} />
        </Field>
        {lines.map((l) => {
          const lot = lotsById[l.lot_id]
          const unit = unitOf(lot, productsById)
          const en = entry(l.id)
          const a = en.accepted === '' ? 0 : parseCount(en.accepted)
          const h = en.held === '' ? 0 : parseCount(en.held)
          const p = (en.accepted !== '' || en.held !== '') ? previewReceipt(l, a, h) : null
          const set = (k) => (e) => setCounts((c) => ({ ...c, [l.id]: { ...entry(l.id), [k]: e.target.value } }))
          return (
            <div key={l.id} className="rounded-xl border border-line p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink">{lotLabel(lot, productsById)}</span>
                <span className="text-sm text-muted">{qty(remainingToCount(l), unit)} {l.in_transit > 0 ? 'in transit' : 'still unconfirmed'}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={`Accepted for use (${unit})`} htmlFor={`acc-${l.id}`}>
                  <input id={`acc-${l.id}`} inputMode="numeric" className={`${inputCls} tabular-nums`} value={en.accepted} onChange={set('accepted')} />
                </Field>
                <Field label={`Damaged · on hold (${unit})`} htmlFor={`held-${l.id}`}>
                  <input id={`held-${l.id}`} inputMode="numeric" className={`${inputCls} tabular-nums`} value={en.held} onChange={set('held')} />
                </Field>
              </div>
              {p && (p.ok
                ? <p className="mt-3 text-sm text-muted">After this count: {p.after.outstanding > 0
                    ? <><Chip tone="disc">{qty(p.after.outstanding, unit)} unconfirmed</Chip> to investigate.</>
                    : 'every dispatched unit on this line is counted.'}</p>
                : <p className="mt-3 text-sm text-disc">{messageFor(p.code)}</p>)}
            </div>
          )
        })}
        {errors.length > 0 && <Notice kind="error"><ul className="list-inside list-disc">{errors.map((x, i) => <li key={i}>{x}</li>)}</ul></Notice>}
        <Button type="submit" variant="primary" busy={busy}>Confirm receipt</Button>
      </form>
    </Card>
  )
}

function DecisionPanel({ line, lot, productsById, canShortage, canHold, selfRecorded, busy, onDecide }) {
  const unit = unitOf(lot, productsById)
  const [kind, setKind] = useState(null)
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState('')

  function open(k) {
    setKind(k)
    setQuantity(String(k === 'shortage' ? line.outstanding : line.held))
    setReason('')
  }

  const q = parseCount(quantity)
  const preview = kind ? previewDecision(line, kind, q) : null
  const blockedBySelf = selfRecorded
  const label = { shortage: 'Approve shortage', release: 'Release to usable', dispose: 'Dispose' }

  return (
    <div className="rounded-xl border border-line p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="font-medium text-ink">{lotLabel(lot, productsById)}</span>
        {line.outstanding > 0 && <Chip tone="disc">{qty(line.outstanding, unit)} unconfirmed</Chip>}
        {line.held > 0 && <Chip tone="hold">{qty(line.held, unit)} damaged on hold</Chip>}
      </div>

      {blockedBySelf ? (
        <Notice kind="info">{messageFor('SELF_APPROVAL')}</Notice>
      ) : (
        <div className="flex flex-wrap gap-2">
          {line.outstanding > 0 && canShortage && <Button aria-pressed={kind === 'shortage'} onClick={() => open('shortage')}>Approve as shortage</Button>}
          {line.held > 0 && canHold && <Button aria-pressed={kind === 'release'} onClick={() => open('release')}>Release after inspection</Button>}
          {line.held > 0 && canHold && <Button aria-pressed={kind === 'dispose'} onClick={() => open('dispose')}>Dispose</Button>}
          {line.outstanding > 0 && <span className="self-center text-xs text-muted">If the rest arrives, record it in Receive above.</span>}
          {!canShortage && !canHold && <span className="text-sm text-muted">A coordinator or quality reviewer decides these.</span>}
        </div>
      )}

      {kind && !blockedBySelf && (
        <div className="mt-4 space-y-3 rounded-xl border border-dashed border-action/50 bg-canvas p-4">
          <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
            <Field label={`Quantity (${unit})`} htmlFor={`dq-${line.id}`}>
              <input id={`dq-${line.id}`} inputMode="numeric" className={`${inputCls} tabular-nums`} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </Field>
            <Field label="Reason (required)" htmlFor={`dr-${line.id}`}>
              <input id={`dr-${line.id}`} className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}
                placeholder={kind === 'shortage' ? 'e.g. Waybill checked with driver; 3 kits never loaded' : 'e.g. Inspected: packaging intact'} />
            </Field>
          </div>
          {preview?.ok ? (
            <table className="text-sm">
              <thead><tr className="text-xs uppercase tracking-wide text-muted"><th className="pr-6 text-left"></th><th className="pr-6 text-right">Before</th><th className="text-right">After</th></tr></thead>
              <tbody>
                {[['outstanding', 'Unconfirmed'], ['held', 'On hold'], ['released', 'Released to usable'], ['disposed', 'Disposed'], ['shortage', 'Approved shortage']].map(([k, lbl]) => (
                  <tr key={k} className={line[k] !== preview.after[k] ? 'font-semibold text-action' : 'text-muted'}>
                    <td className="pr-6">{lbl}</td><td className="pr-6 text-right tabular-nums">{line[k]}</td><td className="text-right tabular-nums">{preview.after[k]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : preview && <p className="text-sm text-disc">{messageFor(preview.code)}</p>}
          <div className="flex gap-2">
            <Button variant="primary" busy={busy && busy !== 'Receipt' && busy !== 'Dispatch'} disabled={!preview?.ok || !reason.trim()}
              onClick={async () => { if (await onDecide(kind, q, reason.trim())) setKind(null) }}>
              Confirm: {label[kind]}
            </Button>
            <Button variant="ghost" onClick={() => setKind(null)}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  )
}

function History({ receipts, movements, dueAt, lotsById, productsById }) {
  return (
    <Card title="History">
      {receipts.length > 0 && (
        <div className="mb-5">
          <h3 className="mb-2 text-sm font-semibold text-ink">Receipts</h3>
          <ul className="space-y-1 text-sm">
            {receipts.map((r, i) => {
              const delay = minutesBetween(r.occurred_at, r.recorded_at)
              const early = dueAt ? minutesBetween(r.occurred_at, dueAt) : null
              return (
                <li key={r.id} className="flex flex-wrap gap-x-4 text-muted">
                  <span className="text-ink">Receipt {i + 1}</span>
                  <span>Counted {formatDateTime(r.occurred_at)}</span>
                  <span>Confirmed by server {formatDateTime(r.recorded_at)}{delay > 1 ? ` (${delay} min later)` : ''}</span>
                  {early != null && <span>{early >= 0 ? `${early} min before due` : `${-early} min after due`}</span>}
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <h3 className="mb-2 text-sm font-semibold text-ink">Stock movements</h3>
      {movements.length === 0 ? <p className="text-sm text-muted">Nothing has moved yet.</p> : (
        <ul className="divide-y divide-line text-sm">
          {movements.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <span className="w-28 shrink-0 text-muted">{formatDateTime(m.event_at)}</span>
              <span className="capitalize text-ink">{m.kind}</span>
              <span className="tabular-nums">{qty(m.quantity, unitOf(lotsById[m.lot_id], productsById))}</span>
              <span className="text-muted">{BUCKET_LABEL[m.from_bucket]} → {BUCKET_LABEL[m.to_bucket]}</span>
              {m.reason && <span className="text-muted">“{m.reason}”</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// The label carries only a link to this record. Opening it requires signing in
// and access to the shipment; scanning never changes custody.
function QrLabel({ reference, from, to, transferId, onClose }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let active = true
    QRCode.toDataURL(`${window.location.origin}/shipments/${transferId}`, { width: 240, margin: 1 }).then((d) => { if (active) setSrc(d) })
    return () => { active = false }
  }, [transferId])
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Shipment label">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center">
        <div className="mb-3 flex justify-end"><Button variant="ghost" aria-label="Close" onClick={onClose}><X size={16} /></Button></div>
        <p className="font-mono text-lg font-bold">{reference}</p>
        <p className="text-sm text-muted">{from} → {to}</p>
        {src && <img src={src} alt={`QR code linking to shipment ${reference}`} className="mx-auto my-4 h-48 w-48" />}
        <p className="text-xs text-muted">Opens this record for signed-in staff with access. Scanning does not confirm delivery.</p>
        <div className="mt-4 flex justify-center gap-2">
          <Button onClick={() => window.print()}>Print</Button>
          {src && <a href={src} download={`${reference}.png`} className="inline-flex min-h-[44px] items-center rounded-xl border border-line px-4 text-sm font-semibold">Download</a>}
        </div>
      </div>
    </div>
  )
}
