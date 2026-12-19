import { useEffect, useState, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { Download, AlertTriangle } from 'lucide-react'

function StatBox({ label, value, color = 'aid' }) {
  return (
    <div style={{ border: `2px solid ${color === 'red' ? '#ef4444' : color === 'amber' ? '#f59e0b' : '#34936e'}`, borderRadius: 8, padding: '12px 16px', marginBottom: 12 }}>
      <div style={{ fontSize: 28, fontWeight: 700, color: color === 'red' ? '#ef4444' : color === 'amber' ? '#f59e0b' : '#34936e' }}>{value}</div>
      <div style={{ fontSize: 12, color: '#56b08d', marginTop: 2 }}>{label}</div>
    </div>
  )
}

export default function Reports() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const reportRef = useRef()

  // Fetch only; the effect below applies the result once it arrives.
  async function fetchReportData() {
    const [{ data: inv }, { data: locs }, { data: sh }, { data: routes }] = await Promise.all([
      supabase.from('inventory').select('*, locations(name)'),
      supabase.from('locations').select('*'),
      supabase.from('shipments').select('*, from_location:locations!shipments_from_location_id_fkey(name), to_location:locations!shipments_to_location_id_fkey(name)'),
      supabase.from('routes').select('*'),
    ])
    return { inventory: inv || [], locations: locs || [], shipments: sh || [], routes: routes || [] }
  }

  async function generatePDF() {
    setGenerating(true)
    try {
      const html2pdf = (await import('html2pdf.js')).default
      const element = reportRef.current
      await html2pdf().set({
        margin: 10,
        filename: `AidOps-Report-${new Date().toISOString().slice(0, 10)}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      }).from(element).save()
    } finally {
      setGenerating(false)
    }
  }

  useEffect(() => {
    let active = true
    fetchReportData().then((result) => {
      if (!active) return
      setData(result)
      setLoading(false)
    })
    return () => { active = false }
  }, [])

  if (loading) return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="w-6 h-6 border-2 border-aid-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  const critical = data.inventory.filter(i => i.status === 'critical')
  const delivered = data.shipments.filter(s => s.status === 'delivered')
  const openRoutes = data.routes.filter(r => r.status === 'open')
  const generatedAt = new Date().toLocaleString()

  // Group inventory by location
  const byLocation = {}
  data.inventory.forEach(item => {
    const loc = item.locations?.name || 'Unknown'
    if (!byLocation[loc]) byLocation[loc] = []
    byLocation[loc].push(item)
  })

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-aid-50">Donor Report</h1>
          <p className="text-aid-500 mt-1">One-click PDF for donor submissions</p>
        </div>
        <button
          onClick={generatePDF}
          disabled={generating}
          className="flex items-center gap-2 bg-aid-500 hover:bg-aid-400 disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors"
        >
          <Download size={16} />
          {generating ? 'Generating...' : 'Download PDF'}
        </button>
      </div>

      {/* Preview card */}
      <div className="glass rounded-2xl p-2 mb-6">
        <div
          ref={reportRef}
          style={{
            background: '#fff',
            color: '#111',
            fontFamily: 'Georgia, serif',
            padding: '40px',
            borderRadius: 8,
          }}
        >
          {/* Header */}
          <div style={{ borderBottom: '3px solid #34936e', paddingBottom: 20, marginBottom: 28 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h1 style={{ fontSize: 28, fontWeight: 700, color: '#0b231b', margin: 0 }}>AidOps</h1>
                <p style={{ fontSize: 13, color: '#56b08d', margin: '4px 0 0' }}>Humanitarian Supply Chain Report</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ fontSize: 11, color: '#888', margin: 0 }}>Generated</p>
                <p style={{ fontSize: 12, color: '#333', margin: '2px 0 0' }}>{generatedAt}</p>
              </div>
            </div>
          </div>

          {/* Summary stats */}
          <h2 style={{ fontSize: 16, fontWeight: 700, color: '#0b231b', marginBottom: 16 }}>Operations Summary</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 12, marginBottom: 32 }}>
            <StatBox label="Total Items"        value={data.inventory.length} />
            <StatBox label="Critical Stock"     value={critical.length}       color="red" />
            <StatBox label="Deliveries Made"    value={delivered.length}      />
            <StatBox label="Open Routes"        value={openRoutes.length}     />
          </div>

          {/* Inventory by location */}
          <h2 style={{ fontSize: 16, fontWeight: 700, color: '#0b231b', marginBottom: 16 }}>Inventory by Location</h2>
          {Object.entries(byLocation).map(([loc, items]) => (
            <div key={loc} style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, color: '#257658', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>{loc}</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: '#f0f9f4' }}>
                    {['Item', 'Category', 'Quantity', 'Unit', 'Status', 'Expiry'].map(h => (
                      <th key={h} style={{ textAlign: 'left', padding: '6px 10px', color: '#34936e', fontWeight: 600, fontSize: 11 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, i) => (
                    <tr key={item.id} style={{ background: i % 2 === 0 ? '#fff' : '#f9fffe' }}>
                      <td style={{ padding: '6px 10px', fontWeight: 500 }}>{item.name}</td>
                      <td style={{ padding: '6px 10px', color: '#666' }}>{item.category || '—'}</td>
                      <td style={{ padding: '6px 10px', fontWeight: 600 }}>{item.quantity}</td>
                      <td style={{ padding: '6px 10px', color: '#666' }}>{item.unit}</td>
                      <td style={{ padding: '6px 10px' }}>
                        <span style={{
                          background: item.status === 'critical' ? '#fee2e2' : item.status === 'low' ? '#fef3c7' : '#dcfce7',
                          color: item.status === 'critical' ? '#dc2626' : item.status === 'low' ? '#d97706' : '#16a34a',
                          padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600, textTransform: 'capitalize'
                        }}>{item.status}</span>
                      </td>
                      <td style={{ padding: '6px 10px', color: '#666' }}>{item.expiry_date || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

          {/* Shipment log */}
          <h2 style={{ fontSize: 16, fontWeight: 700, color: '#0b231b', marginBottom: 16, marginTop: 32 }}>Shipment Log</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginBottom: 32 }}>
            <thead>
              <tr style={{ background: '#f0f9f4' }}>
                {['Reference', 'From', 'To', 'Status', 'Date'].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '6px 10px', color: '#34936e', fontWeight: 600, fontSize: 11 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.shipments.length === 0 ? (
                <tr><td colSpan={5} style={{ padding: '12px 10px', color: '#999', fontStyle: 'italic' }}>No shipments recorded</td></tr>
              ) : data.shipments.map((sh, i) => (
                <tr key={sh.id} style={{ background: i % 2 === 0 ? '#fff' : '#f9fffe' }}>
                  <td style={{ padding: '6px 10px', fontFamily: 'monospace', fontSize: 11 }}>{sh.reference}</td>
                  <td style={{ padding: '6px 10px' }}>{sh.from_location?.name || '—'}</td>
                  <td style={{ padding: '6px 10px' }}>{sh.to_location?.name || '—'}</td>
                  <td style={{ padding: '6px 10px', textTransform: 'capitalize' }}>{sh.status?.replace('_', ' ')}</td>
                  <td style={{ padding: '6px 10px', color: '#666', fontSize: 11 }}>{sh.created_at ? new Date(sh.created_at).toLocaleDateString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Footer */}
          <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: 16, marginTop: 16 }}>
            <p style={{ fontSize: 10, color: '#999', textAlign: 'center' }}>
              This report was generated by AidOps — Humanitarian Supply Chain Management System · aidops.net
            </p>
          </div>
        </div>
      </div>

      {/* Alerts section */}
      {critical.length > 0 && (
        <div className="glass rounded-2xl p-5 border border-red-500/20">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle size={16} className="text-red-400" />
            <h2 className="font-display font-semibold text-red-400">Critical Stock Alerts</h2>
          </div>
          <div className="space-y-2">
            {critical.map(item => (
              <div key={item.id} className="flex items-center justify-between text-sm">
                <span className="text-aid-300">{item.name}</span>
                <div className="flex items-center gap-3">
                  <span className="text-aid-500 text-xs">{item.locations?.name}</span>
                  <span className="text-red-400 font-mono">{item.quantity} {item.unit}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
