import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { getLocally, isOnline } from '../lib/offlineSync'
import { Package, AlertTriangle, MapPin, TrendingDown, ArrowRight } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { Link } from 'react-router-dom'

function StatCard({ icon: Icon, label, value, sub, color = 'aid' }) {
  const colors = {
    aid: 'text-aid-400 bg-aid-500/10 border-aid-500/20',
    red: 'text-red-400 bg-red-500/10 border-red-500/20',
    amber: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    green: 'text-green-400 bg-green-500/10 border-green-500/20',
  }
  return (
    <div className="glass rounded-2xl p-5">
      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center mb-4 ${colors[color]}`}>
        <Icon size={18} />
      </div>
      <p className="text-3xl font-display font-bold text-aid-50">{value}</p>
      <p className="text-aid-400 text-sm mt-1">{label}</p>
      {sub && <p className="text-aid-600 text-xs mt-1">{sub}</p>}
    </div>
  )
}

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) {
    return (
      <div className="glass rounded-xl px-3 py-2 text-xs">
        <p className="text-aid-300 font-medium">{label}</p>
        <p className="text-aid-400">{payload[0].value} units</p>
      </div>
    )
  }
  return null
}

export default function Dashboard() {
  const [stats, setStats] = useState({ total: 0, critical: 0, low: 0, locations: 0 })
  const [chartData, setChartData] = useState([])
  const [criticalItems, setCriticalItems] = useState([])
  const [loading, setLoading] = useState(true)

  // Fetch and compute only; the effect below applies the result once it arrives.
  async function fetchDashboard() {
    let inventory
    if (isOnline()) {
      const { data } = await supabase.from('inventory').select('*, locations(name)')
      inventory = data || []
    } else {
      inventory = (await getLocally('inventory')) || []
    }

    const critical = inventory.filter(i => i.status === 'critical')
    const low = inventory.filter(i => i.status === 'low')
    const locationSet = new Set(inventory.map(i => i.location_id))

    // Group by location for chart
    const byLocation = {}
    inventory.forEach(item => {
      const loc = item.locations?.name || item.location_id || 'Unknown'
      byLocation[loc] = (byLocation[loc] || 0) + (item.quantity || 0)
    })

    return {
      stats: { total: inventory.length, critical: critical.length, low: low.length, locations: locationSet.size },
      criticalItems: critical.slice(0, 5),
      chartData: Object.entries(byLocation).map(([name, qty]) => ({ name, qty })),
    }
  }

  useEffect(() => {
    let active = true
    fetchDashboard()
      .then((r) => {
        if (!active) return
        setStats(r.stats)
        setCriticalItems(r.criticalItems)
        setChartData(r.chartData)
      })
      .catch((err) => console.error(err))
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  if (loading) return (
    <div className="flex items-center justify-center h-full min-h-screen">
      <div className="w-6 h-6 border-2 border-aid-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-aid-50">Operations Dashboard</h1>
        <p className="text-aid-500 mt-1">Real-time supply chain overview</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard icon={Package}       label="Total Items"       value={stats.total}     color="aid" />
        <StatCard icon={AlertTriangle} label="Critical Stock"    value={stats.critical}  color="red" />
        <StatCard icon={TrendingDown}  label="Low Stock"         value={stats.low}       color="amber" />
        <StatCard icon={MapPin}        label="Active Locations"  value={stats.locations} color="green" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart */}
        <div className="glass rounded-2xl p-6">
          <h2 className="font-display font-semibold text-aid-200 mb-6">Stock by Location</h2>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chartData} barSize={28}>
                <XAxis dataKey="name" tick={{ fill: '#56b08d', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#56b08d', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(52,147,110,0.1)' }} />
                <Bar dataKey="qty" radius={[6, 6, 0, 0]}>
                  {chartData.map((_, i) => (
                    <Cell key={i} fill={i % 2 === 0 ? '#34936e' : '#257658'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-[220px] text-aid-600 text-sm">
              No inventory data yet
            </div>
          )}
        </div>

        {/* Critical items */}
        <div className="glass rounded-2xl p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-display font-semibold text-aid-200">Critical Items</h2>
            <Link to="/inventory" className="flex items-center gap-1 text-aid-500 hover:text-aid-300 text-xs transition-colors">
              View all <ArrowRight size={12} />
            </Link>
          </div>
          {criticalItems.length > 0 ? (
            <div className="space-y-3">
              {criticalItems.map(item => (
                <div key={item.id} className="flex items-center justify-between py-2 border-b border-aid-800/50 last:border-0">
                  <div>
                    <p className="text-aid-200 text-sm font-medium">{item.name}</p>
                    <p className="text-aid-600 text-xs">{item.locations?.name || 'Unknown location'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-red-400 text-sm font-mono font-medium">{item.quantity}</p>
                    <span className="status-critical text-xs px-2 py-0.5 rounded-full">Critical</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-center h-full min-h-[180px] text-aid-600 text-sm">
              No critical items 🎉
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
