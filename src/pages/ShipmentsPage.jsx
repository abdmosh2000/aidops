import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useOrgData } from '../context/OrgDataContext'
import { listTransfers, listLines } from '../data/queries'
import { can, CAN_CREATE, quantityByUnit, formatQuantities, formatDateTime } from '../domain/ops'
import {Card, Page, Loading, Unavailable, Empty, StatusChip } from '../components/ui'
import { useResource } from '../hooks/useResource'

const FILTERS = [
  ['open', 'Open', (s) => s === 'pending' || s === 'dispatched' || s === 'receiving'],
  ['closed', 'Closed', (s) => s === 'closed'],
  ['cancelled', 'Cancelled', (s) => s === 'cancelled'],
  ['all', 'All', () => true],
]

export default function ShipmentsPage() {
  const { supabase, org, memberships } = useAuth()
  const { sitesById, lotsById, productsById } = useOrgData()
  const [filter, setFilter] = useState('open')

  const res = useResourceTransfers(supabase, org.id)
  const canCreate = can(memberships, CAN_CREATE)

  return (
    <Page
      title="Shipments"
      subtitle="Transfers between your sites, from dispatch to a confirmed receipt."
      actions={canCreate && (
        <Link to="/shipments/new" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-action px-4 text-sm font-semibold text-white hover:bg-action-hover">
          <Plus size={16} /> New shipment
        </Link>
      )}
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter shipments">
        {FILTERS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
            className={`min-h-[36px] rounded-full border px-3 text-sm ${filter === key ? 'border-pine bg-pine text-white' : 'border-line bg-white text-muted hover:text-ink'}`}>
            {label}
          </button>
        ))}
      </div>

      <Card>
        {res.initialLoading ? <Loading /> : !res.ok ? <Unavailable what="Shipments" code={res.code} onRetry={res.reload} /> : (() => {
          const match = FILTERS.find((f) => f[0] === filter)[2]
          const rows = res.data.transfers.filter((t) => match(t.status))
          if (rows.length === 0) {
            return <Empty>{res.data.transfers.length === 0 ? 'No shipments yet.' : 'No shipments in this view.'}</Empty>
          }
          return (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-muted">
                    <th className="py-2">Reference</th><th className="py-2">Route</th><th className="py-2">Quantity</th>
                    <th className="py-2">Due</th><th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((t) => {
                    const lines = res.data.lines.filter((l) => l.transfer_id === t.id)
                    return (
                      <tr key={t.id} className="hover:bg-canvas">
                        <td className="py-3"><Link to={`/shipments/${t.id}`} className="font-mono font-semibold text-ink hover:underline">{t.reference}</Link></td>
                        <td className="py-3 text-muted">{sitesById[t.from_site]?.name} → {sitesById[t.to_site]?.name}</td>
                        <td className="py-3 tabular-nums">{formatQuantities(quantityByUnit(lines, lotsById, productsById))}</td>
                        <td className="py-3 text-muted">{formatDateTime(t.due_at)}</td>
                        <td className="py-3"><StatusChip status={t.status} /></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        })()}
      </Card>
    </Page>
  )
}

function useResourceTransfers(supabase, orgId) {
  return useResource(`transfers:${orgId}`, async () => {
    const t = await listTransfers(supabase, orgId)
    if (!t.ok) return t
    const l = await listLines(supabase, t.data.map((x) => x.id))
    if (!l.ok) return l
    return { ok: true, data: { transfers: t.data, lines: l.data } }
  })
}
