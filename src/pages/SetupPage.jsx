import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useOrgData } from '../context/OrgDataContext'
import { listBalances } from '../data/queries'
import { can, CAN_SETUP, lotLabel } from '../domain/ops'
import { parseCount } from '../domain/quantity'
import { messageFor } from '../domain/messages'
import { Button, Card, Empty, Field, Notice, Page, inputCls } from '../components/ui'
import { useResource } from '../hooks/useResource'

const SITE_KINDS = [['store', 'Warehouse / store'], ['clinic', 'Clinic'], ['checkpoint', 'Checkpoint'], ['field', 'Field base']]

export default function SetupPage() {
  const { supabase, org, memberships, adapter } = useAuth()
  const { sites, products, lots, productsById, sitesById, refreshReference } = useOrgData()
  const balances = useResource(`bal:${org.id}`, () => listBalances(supabase, org.id))
  const isAdmin = can(memberships, ['admin'])
  const [sampleShown, setSampleShown] = useState(false)

  if (!can(memberships, CAN_SETUP)) {
    return <Page title="Setup"><Notice kind="warn">Only admins and coordinators can change sites and products.</Notice></Page>
  }

  return (
    <Page title="Setup" subtitle="Sites, products and opening stock for your organisation.">
      {(sites.length === 0 || sampleShown) && isAdmin && (
        <SampleSetup adapter={adapter} org={org} onStart={() => setSampleShown(true)}
          onDone={() => { refreshReference(); balances.reload() }} />
      )}
      <SitesCard sites={sites} adapter={adapter} org={org} onChange={refreshReference} />
      <LotsCard lots={lots} products={products} productsById={productsById} adapter={adapter} org={org} onChange={refreshReference} />
      {isAdmin && (
        <OpeningCard sites={sites} lots={lots} productsById={productsById} sitesById={sitesById} balances={balances}
          adapter={adapter} org={org} />
      )}
    </Page>
  )
}

function useSubmit() {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  async function submit(send, okText) {
    setBusy(true); setMsg(null)
    const r = await send()
    setBusy(false)
    setMsg(r.ok ? { kind: 'success', text: okText } : { kind: 'error', text: messageFor(r.code) })
    return r.ok
  }
  return { busy, msg, submit }
}

function SitesCard({ sites, adapter, org, onChange }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState('store')
  const { busy, msg, submit } = useSubmit()
  return (
    <Card title="Sites">
      {sites.length === 0 ? <Empty>No sites yet.</Empty> : (
        <ul className="mb-4 divide-y divide-line text-sm">
          {sites.map((s) => (
            <li key={s.id} className="flex justify-between py-2"><span>{s.name}</span><span className="capitalize text-muted">{s.kind}</span></li>
          ))}
        </ul>
      )}
      <form className="grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end" onSubmit={async (e) => {
        e.preventDefault()
        if (await submit(() => adapter.createSite({ org: org.id, name: name.trim(), kind }), `Site “${name.trim()}” added.`)) { setName(''); onChange() }
      }}>
        <Field label="Site name" htmlFor="site-name"><input id="site-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Type" htmlFor="site-kind">
          <select id="site-kind" className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>
            {SITE_KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Button type="submit" variant="primary" busy={busy} disabled={!name.trim()}>Add site</Button>
      </form>
      {msg && <div className="mt-3"><Notice kind={msg.kind}>{msg.text}</Notice></div>}
    </Card>
  )
}

function LotsCard({ lots, products, productsById, adapter, org, onChange }) {
  const [f, setF] = useState({ sku: '', name: '', unit: 'kit', code: '', expiry: '' })
  const { busy, msg, submit } = useSubmit()
  const set = (k) => (e) => {
    const v = e.target.value
    // Choosing an existing SKU fills its name and unit.
    if (k === 'sku') {
      const p = products.find((x) => x.sku.toLowerCase() === v.trim().toLowerCase())
      setF({ ...f, sku: v, ...(p ? { name: p.name, unit: p.unit } : {}) })
    } else setF({ ...f, [k]: v })
  }
  const valid = f.sku.trim() && f.unit.trim() && f.code.trim()
  return (
    <Card title="Products and lots">
      {lots.length === 0 ? <Empty>No lots yet.</Empty> : (
        <ul className="mb-4 divide-y divide-line text-sm">
          {lots.map((l) => (
            <li key={l.id} className="flex justify-between py-2">
              <span>{lotLabel(l, productsById)}</span>
              <span className="text-muted">{productsById[l.product_id]?.unit}{l.expiry ? ` · expires ${l.expiry}` : ' · no expiry'}</span>
            </li>
          ))}
        </ul>
      )}
      <form className="grid gap-3 sm:grid-cols-3" onSubmit={async (e) => {
        e.preventDefault()
        const ok = await submit(() => adapter.createLot({
          org: org.id, sku: f.sku.trim(), productName: f.name.trim() || f.sku.trim(), unit: f.unit.trim(),
          lotCode: f.code.trim(), expiry: f.expiry || null,
        }), `Lot ${f.code.trim()} added.`)
        if (ok) { setF({ ...f, code: '', expiry: '' }); onChange() }
      }}>
        <Field label="SKU" htmlFor="sku"><input id="sku" list="known-skus" className={inputCls} value={f.sku} onChange={set('sku')} /></Field>
        <datalist id="known-skus">{products.map((p) => <option key={p.id} value={p.sku}>{p.name}</option>)}</datalist>
        <Field label="Product name" htmlFor="pname"><input id="pname" className={inputCls} value={f.name} onChange={set('name')} /></Field>
        <Field label="Unit" htmlFor="unit" hint="Base unit, e.g. kit, kg, box. Never mixed in totals."><input id="unit" className={inputCls} value={f.unit} onChange={set('unit')} /></Field>
        <Field label="Lot code" htmlFor="lotcode"><input id="lotcode" className={`${inputCls} font-mono`} value={f.code} onChange={set('code')} /></Field>
        <Field label="Expiry (optional)" htmlFor="expiry"><input id="expiry" type="date" className={inputCls} value={f.expiry} onChange={set('expiry')} /></Field>
        <div className="flex items-end"><Button type="submit" variant="primary" busy={busy} disabled={!valid}>Add lot</Button></div>
      </form>
      {msg && <div className="mt-3"><Notice kind={msg.kind}>{msg.text}</Notice></div>}
    </Card>
  )
}

function OpeningCard({ sites, lots, productsById, sitesById, balances, adapter, org }) {
  const [f, setF] = useState({ site: '', lot: '', qty: '' })
  const { busy, msg, submit } = useSubmit()
  const qty = parseCount(f.qty)
  const existing = (balances.data || []).filter((b) => b.usable + b.held > 0)
  return (
    <Card title="Opening stock">
      <p className="mb-4 text-sm text-muted">Record what each site holds when you start using AidOps. Once per site and lot; after that, stock only changes through shipments.</p>
      {existing.length > 0 && (
        <ul className="mb-4 divide-y divide-line text-sm">
          {existing.map((b) => (
            <li key={`${b.site_id}-${b.lot_id}`} className="flex justify-between py-2">
              <span>{sitesById[b.site_id]?.name} · {lotLabel(lots.find((l) => l.id === b.lot_id), productsById)}</span>
              <span className="tabular-nums">{b.usable} usable{b.held ? ` · ${b.held} held` : ''}</span>
            </li>
          ))}
        </ul>
      )}
      <form className="grid gap-3 sm:grid-cols-[1fr_1fr_140px_auto] sm:items-end" onSubmit={async (e) => {
        e.preventDefault()
        const ok = await submit(() => adapter.recordOpening({ org: org.id, site: f.site, lot: f.lot, quantity: qty }), 'Opening stock recorded.')
        if (ok) { setF({ site: '', lot: '', qty: '' }); balances.reload() }
      }}>
        <Field label="Site" htmlFor="o-site">
          <select id="o-site" className={inputCls} value={f.site} onChange={(e) => setF({ ...f, site: e.target.value })}>
            <option value="">Choose site</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Lot" htmlFor="o-lot">
          <select id="o-lot" className={inputCls} value={f.lot} onChange={(e) => setF({ ...f, lot: e.target.value })}>
            <option value="">Choose lot</option>{lots.map((l) => <option key={l.id} value={l.id}>{lotLabel(l, productsById)}</option>)}
          </select>
        </Field>
        <Field label="Quantity" htmlFor="o-qty">
          <input id="o-qty" inputMode="numeric" className={`${inputCls} tabular-nums`} value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} />
        </Field>
        <Button type="submit" variant="primary" busy={busy} disabled={!f.site || !f.lot || !(qty > 0)}>Record</Button>
      </form>
      {msg && <div className="mt-3"><Notice kind={msg.kind}>{msg.text}</Notice></div>}
    </Card>
  )
}

// One click to try AidOps with fictional data, using the same commands as the
// forms above. Stops at the first error and says where.
function SampleSetup({ adapter, org, onStart, onDone }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [done, setDone] = useState(false)
  async function run() {
    onStart()
    setBusy(true); setMsg(null)
    const steps = [
      ['Central store', () => adapter.createSite({ org: org.id, name: 'Central store', kind: 'store' })],
      ['Cedar clinic', () => adapter.createSite({ org: org.id, name: 'Cedar clinic', kind: 'clinic' })],
      ['Hygiene kit lot', () => adapter.createLot({ org: org.id, sku: 'KIT-HYG', productName: 'Hygiene kit', unit: 'kit', lotCode: 'LOT-24A', expiry: '2027-12-31' })],
    ]
    const ids = []
    for (const [label, step] of steps) {
      const r = await step()
      if (!r.ok) { setBusy(false); setMsg({ kind: 'error', text: `${label}: ${messageFor(r.code)}` }); onDone(); return }
      ids.push(r.data)
    }
    const [store, clinic, lot] = ids
    for (const [label, site, qty] of [['Store opening stock', store, 300], ['Clinic opening stock', clinic, 40]]) {
      const r = await adapter.recordOpening({ org: org.id, site, lot, quantity: qty })
      if (!r.ok) { setBusy(false); setMsg({ kind: 'error', text: `${label}: ${messageFor(r.code)}` }); onDone(); return }
    }
    setBusy(false)
    setMsg({ kind: 'success', text: 'Sample setup added: Central store (300 kits) and Cedar clinic (40 kits).' })
    setDone(true)
    onDone()
  }
  return (
    <Card title="Start with sample data">
      <p className="text-sm text-muted">Adds two fictional sites and 340 hygiene kits so you can try a shipment straight away. Don't use real records while testing.</p>
      {!done && <Button variant="primary" className="mt-3" busy={busy} onClick={run}>Add sample setup</Button>}
      {msg && <div className="mt-3"><Notice kind={msg.kind}>{msg.text}</Notice></div>}
    </Card>
  )
}
