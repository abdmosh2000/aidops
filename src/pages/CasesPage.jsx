import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useOrgData } from '../context/OrgDataContext'
import { listOpenCases } from '../data/queries'
import { lotLabel, unitOf, qty } from '../domain/ops'
import { Button, Card, Chip, Empty, Loading, Page, Unavailable } from '../components/ui'
import { useResource } from '../hooks/useResource'

// Open review work, derived by the database from line state, so a case closes
// by itself the moment its quantity or hold is resolved.
export default function CasesPage() {
  const { supabase, org } = useAuth()
  const { lotsById, productsById } = useOrgData()
  const res = useResource(`cases:${org.id}`, () => listOpenCases(supabase, org.id))

  const groups = { quantity: [], quality: [] }
  for (const c of res.data || []) groups[c.kind]?.push(c)

  const section = (kind, title, help, tone) => (
    <Card title={`${title} (${groups[kind].length})`}>
      <p className="mb-3 text-sm text-muted">{help}</p>
      {groups[kind].length === 0 ? <Empty>None open.</Empty> : (
        <ul className="divide-y divide-line">
          {groups[kind].map((c) => {
            const lot = lotsById[c.lot_id]
            return (
              <li key={`${c.line_id}-${kind}`} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <Link to={`/shipments/${c.transfer_id}`} className="font-mono font-semibold text-ink hover:underline">{c.reference}</Link>
                  <p className="text-sm text-muted">{lotLabel(lot, productsById)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <Chip tone={tone}>{qty(c.quantity, unitOf(lot, productsById))}</Chip>
                  <span className="text-sm capitalize text-muted">{c.owner_role}</span>
                  <Link to={`/shipments/${c.transfer_id}`} className="text-sm text-action hover:underline">Decide</Link>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )

  return (
    <Page title="Open cases" subtitle="What the next shift can't release yet, and who decides it."
      actions={<Button onClick={res.reload} busy={res.refreshing}>Refresh</Button>}>
      {res.initialLoading ? <Loading /> : !res.ok ? <Unavailable what="Open cases" code={res.code} onRetry={res.reload} /> : <>
        {section('quantity', 'Unconfirmed differences',
          'Dispatched but not counted at the destination. Close with a later receipt or an approved shortage.', 'disc')}
        {section('quality', 'Damaged on hold',
          'Counted but not usable. Close with release after inspection, or disposal.', 'hold')}
      </>}
    </Page>
  )
}
