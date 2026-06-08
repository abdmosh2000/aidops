import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Plus, MapPin, X, Check, Edit2, Trash2 } from 'lucide-react'

function LocationModal({ loc, onClose, onSave }) {
  const [form, setForm] = useState(loc || { name: '', type: 'warehouse', address: '', notes: '' })

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="glass rounded-2xl p-6 w-full max-w-md">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display font-bold text-aid-100">{loc ? 'Edit Location' : 'Add Location'}</h2>
          <button onClick={onClose} className="text-aid-500 hover:text-aid-300"><X size={18} /></button>
        </div>
        <div className="space-y-4">
          {[
            { label: 'Location Name', key: 'name', type: 'text' },
            { label: 'Address', key: 'address', type: 'text' },
          ].map(({ label, key, type }) => (
            <div key={key}>
              <label className="block text-aid-400 text-xs mb-1 uppercase tracking-wider">{label}</label>
              <input
                type={type}
                value={form[key] || ''}
                onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                className="w-full bg-aid-950/60 border border-aid-700/40 rounded-xl px-3 py-2 text-aid-100 text-sm focus:outline-none focus:border-aid-500"
              />
            </div>
          ))}
          <div>
            <label className="block text-aid-400 text-xs mb-1 uppercase tracking-wider">Type</label>
            <select
              value={form.type}
              onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
              className="w-full bg-aid-950/60 border border-aid-700/40 rounded-xl px-3 py-2 text-aid-100 text-sm focus:outline-none focus:border-aid-500"
            >
              {['warehouse', 'checkpoint', 'distribution_point', 'field_base'].map(t => (
                <option key={t} value={t}>{t.replace('_', ' ')}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-aid-400 text-xs mb-1 uppercase tracking-wider">Notes</label>
            <textarea
              value={form.notes || ''}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              rows={2}
              className="w-full bg-aid-950/60 border border-aid-700/40 rounded-xl px-3 py-2 text-aid-100 text-sm focus:outline-none focus:border-aid-500 resize-none"
            />
          </div>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 border border-aid-700/50 text-aid-400 py-2.5 rounded-xl text-sm hover:bg-aid-800/40 transition-colors">Cancel</button>
          <button onClick={() => onSave(form)} className="flex-1 bg-aid-500 hover:bg-aid-400 text-white py-2.5 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2">
            <Check size={14} /> Save
          </button>
        </div>
      </div>
    </div>
  )
}

const TYPE_COLORS = {
  warehouse: 'text-aid-400 bg-aid-500/10 border-aid-500/20',
  checkpoint: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  distribution_point: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  field_base: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
}

export default function Locations() {
  const [locations, setLocations] = useState([])
  const [modal, setModal] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => { load() }, [])

  async function load() {
    const { data } = await supabase.from('locations').select('*, inventory(count)').order('name')
    setLocations(data || [])
    setLoading(false)
  }

  async function save(form) {
    if (form.id) await supabase.from('locations').update(form).eq('id', form.id)
    else await supabase.from('locations').insert(form)
    setModal(null)
    load()
  }

  async function remove(id) {
    if (!confirm('Delete this location?')) return
    await supabase.from('locations').delete().eq('id', id)
    load()
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-aid-50">Locations</h1>
          <p className="text-aid-500 mt-1">Warehouses, checkpoints & distribution points</p>
        </div>
        <button
          onClick={() => setModal('add')}
          className="flex items-center gap-2 bg-aid-500 hover:bg-aid-400 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors"
        >
          <Plus size={16} /> Add Location
        </button>
      </div>

      {loading ? (
        <div className="text-center text-aid-600 py-12">Loading...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {locations.map(loc => (
            <div key={loc.id} className="glass rounded-2xl p-5">
              <div className="flex items-start justify-between mb-4">
                <div className="w-10 h-10 bg-aid-500/20 border border-aid-500/30 rounded-xl flex items-center justify-center">
                  <MapPin size={16} className="text-aid-400" />
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setModal(loc)} className="text-aid-600 hover:text-aid-300 transition-colors"><Edit2 size={14} /></button>
                  <button onClick={() => remove(loc.id)} className="text-aid-600 hover:text-red-400 transition-colors"><Trash2 size={14} /></button>
                </div>
              </div>
              <h3 className="font-display font-semibold text-aid-100 mb-1">{loc.name}</h3>
              {loc.address && <p className="text-aid-500 text-xs mb-3">{loc.address}</p>}
              <div className="flex items-center justify-between">
                <span className={`text-xs px-2 py-0.5 rounded-full border capitalize ${TYPE_COLORS[loc.type] || TYPE_COLORS.warehouse}`}>
                  {loc.type?.replace('_', ' ')}
                </span>
                <span className="text-aid-500 text-xs">{loc.inventory?.[0]?.count ?? 0} items</span>
              </div>
            </div>
          ))}
          {locations.length === 0 && (
            <div className="col-span-3 text-center text-aid-600 py-12 text-sm">No locations yet. Add your first one.</div>
          )}
        </div>
      )}

      {modal && <LocationModal loc={modal === 'add' ? null : modal} onClose={() => setModal(null)} onSave={save} />}
    </div>
  )
}
