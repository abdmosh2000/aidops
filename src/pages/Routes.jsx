import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Plus, Truck, X, Check, AlertTriangle, CheckCircle, XCircle } from 'lucide-react'

const STATUS_CONFIG = {
  open:   { color: 'text-green-400 bg-green-500/10 border-green-500/30', icon: CheckCircle, label: 'Open' },
  risky:  { color: 'text-amber-400 bg-amber-500/10 border-amber-500/30', icon: AlertTriangle, label: 'Risky' },
  closed: { color: 'text-red-400 bg-red-500/10 border-red-500/30',       icon: XCircle,      label: 'Closed' },
}

function RouteModal({ route, locations, onClose, onSave }) {
  const [form, setForm] = useState(route || { name: '', from_location_id: '', to_location_id: '', status: 'open', notes: '' })

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="glass rounded-2xl p-6 w-full max-w-md">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display font-bold text-aid-100">{route ? 'Update Route' : 'Add Route'}</h2>
          <button onClick={onClose} className="text-aid-500 hover:text-aid-300"><X size={18} /></button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-aid-400 text-xs mb-1 uppercase tracking-wider">Route Name</label>
            <input
              type="text"
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Rafah → Khan Yunis"
              className="w-full bg-aid-950/60 border border-aid-700/40 rounded-xl px-3 py-2 text-aid-100 text-sm focus:outline-none focus:border-aid-500"
            />
          </div>

          {[
            { label: 'From', key: 'from_location_id' },
            { label: 'To',   key: 'to_location_id' },
          ].map(({ label, key }) => (
            <div key={key}>
              <label className="block text-aid-400 text-xs mb-1 uppercase tracking-wider">{label}</label>
              <select
                value={form[key]}
                onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                className="w-full bg-aid-950/60 border border-aid-700/40 rounded-xl px-3 py-2 text-aid-100 text-sm focus:outline-none focus:border-aid-500"
              >
                <option value="">Select location</option>
                {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
          ))}

          <div>
            <label className="block text-aid-400 text-xs mb-2 uppercase tracking-wider">Status</label>
            <div className="flex gap-2">
              {Object.entries(STATUS_CONFIG).map(([val, cfg]) => {
                const Icon = cfg.icon
                return (
                  <button
                    key={val}
                    onClick={() => setForm(f => ({ ...f, status: val }))}
                    className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border text-xs font-medium transition-all ${
                      form.status === val ? cfg.color : 'border-aid-700/40 text-aid-600 hover:text-aid-400'
                    }`}
                  >
                    <Icon size={12} /> {cfg.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label className="block text-aid-400 text-xs mb-1 uppercase tracking-wider">Field Notes</label>
            <textarea
              value={form.notes}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              rows={2}
              placeholder="Road conditions, checkpoints, security situation..."
              className="w-full bg-aid-950/60 border border-aid-700/40 rounded-xl px-3 py-2 text-aid-100 text-sm focus:outline-none focus:border-aid-500 resize-none placeholder-aid-700"
            />
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 border border-aid-700/50 text-aid-400 py-2.5 rounded-xl text-sm hover:bg-aid-800/40 transition-colors">Cancel</button>
          <button onClick={() => onSave(form)} className="flex-1 bg-aid-500 hover:bg-aid-400 text-white py-2.5 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2">
            <Check size={14} /> Save Route
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Routes() {
  const [routes, setRoutes] = useState([])
  const [locations, setLocations] = useState([])
  const [modal, setModal] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => { loadAll() }, [])

  async function loadAll() {
    setLoading(true)
    const [{ data: r }, { data: l }] = await Promise.all([
      supabase.from('routes').select('*, from_location:locations!routes_from_location_id_fkey(name), to_location:locations!routes_to_location_id_fkey(name)').order('updated_at', { ascending: false }),
      supabase.from('locations').select('*'),
    ])
    setRoutes(r || [])
    setLocations(l || [])
    setLoading(false)
  }

  async function save(form) {
    const payload = { ...form, updated_at: new Date().toISOString() }
    if (form.id) await supabase.from('routes').update(payload).eq('id', form.id)
    else await supabase.from('routes').insert(payload)
    setModal(null)
    loadAll()
  }

  async function remove(id) {
    if (!confirm('Delete this route?')) return
    await supabase.from('routes').delete().eq('id', id)
    loadAll()
  }

  const counts = { open: 0, risky: 0, closed: 0 }
  routes.forEach(r => { if (counts[r.status] !== undefined) counts[r.status]++ })

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-aid-50">Route Status</h1>
          <p className="text-aid-500 mt-1">Field staff report corridor conditions in real time</p>
        </div>
        <button
          onClick={() => setModal('add')}
          className="flex items-center gap-2 bg-aid-500 hover:bg-aid-400 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors"
        >
          <Plus size={16} /> Add Route
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        {Object.entries(STATUS_CONFIG).map(([status, cfg]) => {
          const Icon = cfg.icon
          return (
            <div key={status} className={`rounded-2xl p-4 border ${cfg.color}`}>
              <div className="flex items-center gap-2 mb-1">
                <Icon size={16} />
                <span className="font-display font-semibold text-sm">{cfg.label}</span>
              </div>
              <p className="text-3xl font-display font-bold">{counts[status]}</p>
              <p className="text-xs opacity-70 mt-1">routes</p>
            </div>
          )
        })}
      </div>

      {loading ? (
        <div className="text-center text-aid-600 py-12">Loading...</div>
      ) : (
        <div className="space-y-3">
          {routes.length === 0 && (
            <div className="glass rounded-2xl p-12 text-center text-aid-600 text-sm">No routes yet. Add your first corridor.</div>
          )}
          {routes.map(route => {
            const cfg = STATUS_CONFIG[route.status] || STATUS_CONFIG.open
            const Icon = cfg.icon
            return (
              <div key={route.id} className="glass rounded-2xl p-5 flex items-center gap-4">
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 ${cfg.color}`}>
                  <Icon size={16} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-aid-200 font-medium text-sm">{route.name}</p>
                  <p className="text-aid-500 text-xs mt-0.5">
                    {route.from_location?.name} → {route.to_location?.name}
                  </p>
                  {route.notes && <p className="text-aid-600 text-xs mt-1 italic">"{route.notes}"</p>}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className={`text-xs px-2 py-0.5 rounded-full border ${cfg.color}`}>{cfg.label}</span>
                  <button onClick={() => setModal(route)} className="text-aid-600 hover:text-aid-300 text-xs px-3 py-1.5 rounded-lg hover:bg-aid-800/40 transition-colors">Update</button>
                  <button onClick={() => remove(route.id)} className="text-aid-600 hover:text-red-400 text-xs px-3 py-1.5 rounded-lg hover:bg-red-500/10 transition-colors">Remove</button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {modal && (
        <RouteModal
          route={modal === 'add' ? null : modal}
          locations={locations}
          onClose={() => setModal(null)}
          onSave={save}
        />
      )}
    </div>
  )
}
