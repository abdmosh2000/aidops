import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useOrgData } from '../context/OrgDataContext'
import { listBalances, listTransfers, listOpenCases, listLines } from '../data/queries'
import { stockByProduct, quantityByUnit, formatQuantities, formatDateTime, lotLabel, unitOf, qty } from '../domain/ops'
import {Card, Page, Loading, Unavailable, Empty, StatusChip, Chip, Button } from '../components/ui'
import { useResource } from '../hooks/useResource'

// Action-first overview: what needs a decision, what is moving, what is in stock.
export default function DashboardPage() {
  const { supabase, org } = useAuth()
  const { lots, products, lotsById, productsById, sitesById, sites } = useOrgData()

  const cases = useResource(`cases:${org.id}`, () => listOpenCases(supabase, org.id))
  const stock = useResource(`bal:${org.id}`, () => listBalances(supabase, org.id))
  const moving = useResource(`moving:${org.id}`, async () => {
    const t = await listTransfers(supabase, org.id)
    if (!t.ok) return t
    const active = t.data.filter((x) => x.status === 'pending' || x.status === 'dispatched' || x.status === 'receiving')
    const l = await listLines(supabase, active.map((x) => x.id))
    if (!l.ok) return l
    return { ok: true, data: { transfers: active, lines: l.data, asOf: new Date().toISOString() } }
  })

  const reloadAll = () => { cases.reload(); stock.reload(); moving.reload() }

  if (sites.length === 0) {
    return (
      <Page title="Dashboard">
        <Card title="Set up your organisation">
          <p className="text-sm text-muted">Add your sites, products and opening stock before creating shipments.</p>
          <Link to="/setup" className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-action px-4 text-sm font-semibold text-white">
            Go to setup <ArrowRight size={14} />
          </Link>
        </Card>
      </Page>
    )
  }

  return (
    <Page
      title="Dashboard"
      subtitle={moving.ok ? `As of ${formatDateTime(moving.data.asOf)}` : undefined}
      actions={<Button onClick={reloadAll} busy={moving.refreshing || stock.refreshing || cases.refreshing}>Refresh</Button>}
    >
      <Card title="Needs a decision" actions={<Link to="/cases" className="text-sm text-action hover:underline">All open cases</Link>}>
        {cases.initialLoading ? <Loading /> : !cases.ok ? <Unavailable what="Open cases" code={cases.code} onRetry={cases.reload} /> :
          cases.data.length === 0 ? <Empty>No open cases. Every counted kit is accounted for.</Empty> : (
            <ul className="divide-y divide-line">
              {cases.data.slice(0, 6).map((c) => {
                const lot = lotsById[c.lot_id]
                return (
                  <li key={`${c.line_id}-${c.kind}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div className="flex items-center gap-2">
                      <Chip tone={c.kind === 'quality' ? 'hold' : 'disc'}>{c.kind === 'quality' ? 'Damaged on hold' : 'Unconfirmed'}</Chip>
                      <Link to={`/shipments/${c.transfer_id}`} className="font-mono text-sm text-ink hover:underline">{c.reference}</Link>
                      <span className="text-sm text-muted">{lotLabel(lot, productsById)}</span>
                    </div>
                    <span className="text-sm tabular-nums text-ink">{qty(c.quantity, unitOf(lot, productsById))} · {c.owner_role}</span>
                  </li>
                )
              })}
            </ul>
          )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Shipments in progress" actions={<Link to="/shipments" className="text-sm text-action hover:underline">All shipments</Link>}>
          {moving.initialLoading ? <Loading /> : !moving.ok ? <Unavailable what="Shipments" code={moving.code} onRetry={moving.reload} /> :
            moving.data.transfers.length === 0 ? <Empty>Nothing awaiting dispatch or in transit.</Empty> : (
              <ul className="divide-y divide-line">
                {moving.data.transfers.slice(0, 8).map((t) => {
                  const lines = moving.data.lines.filter((l) => l.transfer_id === t.id)
                  const overdue = t.due_at && Date.parse(t.due_at) < Date.parse(moving.data.asOf) && lines.some((l) => l.in_transit > 0)
                  return (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <Link to={`/shipments/${t.id}`} className="font-mono text-sm text-ink hover:underline">{t.reference}</Link>
                        <p className="text-xs text-muted">{sitesById[t.from_site]?.name} → {sitesById[t.to_site]?.name}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {overdue && <Chip tone="disc">Overdue</Chip>}
                        <span className="text-sm tabular-nums">{formatQuantities(quantityByUnit(lines, lotsById, productsById))}</span>
                        <StatusChip status={t.status} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
        </Card>

        <Card title="Stock by product" actions={<Link to="/inventory" className="text-sm text-action hover:underline">Inventory</Link>}>
          {stock.initialLoading ? <Loading /> : !stock.ok ? <Unavailable what="Stock" code={stock.code} onRetry={stock.reload} /> : (() => {
            const rows = stockByProduct(stock.data, lots, products)
            if (rows.length === 0) return <Empty>No stock recorded yet. Record opening stock in Setup.</Empty>
            return (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs uppercase tracking-wide text-muted">
                  <th className="py-2">Product</th><th className="py-2 text-right">Usable</th><th className="py-2 text-right">On hold</th><th className="py-2 text-right">Sites</th>
                </tr></thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={`${r.productId}-${r.unit}`}>
                      <td className="py-2">{r.name} <span className="text-muted">· {r.sku}</span></td>
                      <td className="py-2 text-right tabular-nums">{qty(r.usable, r.unit)}</td>
                      <td className="py-2 text-right tabular-nums">{r.held ? qty(r.held, r.unit) : '—'}</td>
                      <td className="py-2 text-right tabular-nums">{r.sites}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          })()}
        </Card>
      </div>
    </Page>
  )
}
