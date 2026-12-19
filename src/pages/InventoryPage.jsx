import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useOrgData } from '../context/OrgDataContext'
import { listBalances } from '../data/queries'
import { expiryStatus, qty } from '../domain/ops'
import { Card, Chip, Empty, Loading, Page, Unavailable, inputCls } from '../components/ui'
import { useResource } from '../hooks/useResource'

// Confirmed stock per site and lot. Usable and on-hold are separate; totals are
// only ever shown per product and unit.
export default function InventoryPage() {
  const { supabase, org } = useAuth()
  const { sites, sitesById, lotsById, productsById } = useOrgData()
  const res = useResource(`bal:${org.id}`, () => listBalances(supabase, org.id))
  const [site, setSite] = useState('')
  const [search, setSearch] = useState('')

  const rows = (res.data || [])
    .map((b) => {
      const lot = lotsById[b.lot_id]
      const product = lot && productsById[lot.product_id]
      return { ...b, lot, product, site: sitesById[b.site_id] }
    })
    .filter((r) => r.lot && r.product && (r.usable > 0 || r.held > 0))
    .filter((r) => !site || r.site_id === site)
    .filter((r) => {
      const q = search.trim().toLowerCase()
      if (!q) return true
      return [r.product.name, r.product.sku, r.lot.code, r.site?.name].some((v) => v?.toLowerCase().includes(q))
    })
    .sort((a, b) => (a.site?.name || '').localeCompare(b.site?.name || '') || a.product.sku.localeCompare(b.product.sku) || (a.lot.expiry || '9999').localeCompare(b.lot.expiry || '9999'))

  const totals = {}
  for (const r of rows) {
    const k = `${r.product.sku}|${r.product.unit}`
    totals[k] ||= { sku: r.product.sku, name: r.product.name, unit: r.product.unit, usable: 0, held: 0 }
    totals[k].usable += r.usable
    totals[k].held += r.held
  }

  return (
    <Page title="Inventory" subtitle="Confirmed stock. Kits in transit or unconfirmed are not counted here until they are received.">
      <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
        <label className="block">
          <span className="sr-only">Site</span>
          <select className={inputCls} value={site} onChange={(e) => setSite(e.target.value)}>
            <option value="">All sites</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="sr-only">Search</span>
          <input className={inputCls} placeholder="Search product, SKU, lot or site" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      </div>

      <Card>
        {res.initialLoading ? <Loading /> : !res.ok ? <Unavailable what="Inventory" code={res.code} onRetry={res.reload} /> :
          rows.length === 0 ? <Empty>{(res.data || []).length === 0 ? 'No stock recorded yet.' : 'Nothing matches this filter.'}</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-muted">
                    <th className="py-2">Site</th><th className="py-2">Product</th><th className="py-2">Lot</th><th className="py-2">Expiry</th>
                    <th className="py-2 text-right">Usable</th><th className="py-2 text-right">On hold</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => {
                    const exp = expiryStatus(r.lot.expiry)
                    return (
                      <tr key={`${r.site_id}-${r.lot_id}`}>
                        <td className="py-2.5">{r.site?.name}</td>
                        <td className="py-2.5">{r.product.name} <span className="text-muted">· {r.product.sku}</span></td>
                        <td className="py-2.5 font-mono text-xs">{r.lot.code}</td>
                        <td className="py-2.5">
                          {r.lot.expiry ?? <span className="text-muted">—</span>}{' '}
                          {exp === 'expired' && <Chip tone="disc">Expired</Chip>}
                          {exp === 'soon' && <Chip tone="hold">Expires soon</Chip>}
                        </td>
                        <td className="py-2.5 text-right tabular-nums">{qty(r.usable, r.product.unit)}</td>
                        <td className="py-2.5 text-right tabular-nums">{r.held ? <Chip tone="hold">{qty(r.held, r.product.unit)}</Chip> : '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot className="border-t-2 border-ink">
                  {Object.values(totals).map((tt) => (
                    <tr key={`${tt.sku}-${tt.unit}`} className="font-semibold">
                      <td className="py-2" colSpan={4}>Total · {tt.name}</td>
                      <td className="py-2 text-right tabular-nums">{qty(tt.usable, tt.unit)}</td>
                      <td className="py-2 text-right tabular-nums">{tt.held ? qty(tt.held, tt.unit) : '—'}</td>
                    </tr>
                  ))}
                </tfoot>
              </table>
            </div>
          )}
      </Card>
    </Page>
  )
}
