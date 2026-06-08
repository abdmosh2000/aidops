import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { saveLocally, getLocally, queueSync, isOnline } from '../lib/offlineSync'
import { Plus, Search, QrCode, Edit2, Trash2, X, Check } from 'lucide-react'
import QRCode from 'qrcode'

const STATUS_OPTIONS = ['ok', 'low', 'critical']

function StatusBadge({ status }) {
  const cls = {
    ok: 'status-ok',
    low: 'status-low',
    critical: 'status-critical',
  }[status] || 'status-ok'
  return <span className={`${cls} text-xs px-2 py-0.5 rounded-full capitalize`}>{status}</span>
}

function ItemModal({ item, locations, onClose, onSave }) {
  const [form, setForm] = useState(item || {
    name: '', category: '', quantity: 0, unit: 'units',
    location_id: '', status: 'ok', expiry_date: '', notes: ''
  })

  function handleChange(k, v) {
    setForm(f => {
      const updated = { ...f, [k]: v }
      // Auto-set status based on quantity
      if (k === 'quantity') {
        const q = parseInt(v) || 0
        updated.status = q === 0 ? 'critical' : q <= 10 ? 'low' : 'ok'
      }
      return updated
    })
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="glass rounded-2xl p-6 w-full max-w-lg">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display font-bold text-aid-100">{item ? 'Edit Item' : 'Add Item'}</h2>
          <button onClick={onClose} className="text-aid-500 hover:text-aid-300"><X size={18} /></button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {[
            { label: 'Item Name', key: 'name', type: 'text', full: true },
            { label: 'Category', key: 'category', type: 'text' },
            { label: 'Quantity', key: 'quantity', type: 'number' },
            { label: 'Unit', key: 'unit', type: 'text', placeholder: 'units / kg / boxes' },
            { label: 'Expiry Date', key: 'expiry_date', type: 'date' },
          ].map(({ label, key, type, full, placeholder }) => (
            <div key={key} className={full ? 'col-span-2' : ''}>
              <label className="block text-aid-400 text-xs mb-1 uppercase tracking-wider">{label}</label>
              <input
                type={type}
                value={form[key] || ''}
                onChange={e => handleChange(key, e.target.value)}
                placeholder={placeholder}
                className="w-full bg-aid-950/60 border border-aid-700/40 rounded-xl px-3 py-2 text-aid-100 text-sm placeholder-aid-700 focus:outline-none focus:border-aid-500"
              />
            </div>
          ))}

          <div>
            <label className="block text-aid-400 text-xs mb-1 uppercase tracking-wider">Location</label>
            <select
              value={form.location_id || ''}
              onChange={e => handleChange('location_id', e.target.value)}
              className="w-full bg-aid-950/60 border border-aid-700/40 rounded-xl px-3 py-2 text-aid-100 text-sm focus:outline-none focus:border-aid-500"
            >
              <option value="">Select location</option>
              {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-aid-400 text-xs mb-1 uppercase tracking-wider">Status</label>
            <select
              value={form.status}
              onChange={e => handleChange('status', e.target.value)}
              className="w-full bg-aid-950/60 border border-aid-700/40 rounded-xl px-3 py-2 text-aid-100 text-sm focus:outline-none focus:border-aid-500"
            >
              {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="col-span-2">
            <label className="block text-aid-400 text-xs mb-1 uppercase tracking-wider">Notes</label>
            <textarea
              value={form.notes || ''}
              onChange={e => handleChange('notes', e.target.value)}
              rows={2}
              className="w-full bg-aid-950/60 border border-aid-700/40 rounded-xl px-3 py-2 text-aid-100 text-sm placeholder-aid-700 focus:outline-none focus:border-aid-500 resize-none"
            />
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 border border-aid-700/50 text-aid-400 py-2.5 rounded-xl text-sm hover:bg-aid-800/40 transition-colors">Cancel</button>
          <button onClick={() => onSave(form)} className="flex-1 bg-aid-500 hover:bg-aid-400 text-white py-2.5 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2">
            <Check size={14} /> Save Item
          </button>
        </div>
      </div>
    </div>
  )
}

function QRModal({ item, onClose }) {
  const [qrUrl, setQrUrl] = useState('')

  useEffect(() => {
    const data = JSON.stringify({ id: item.id, name: item.name, quantity: item.quantity, status: item.status })
    QRCode.toDataURL(data, { width: 256, margin: 2, color: { dark: '#0b231b', light: '#f0f9f4' } })
      .then(setQrUrl)
  }, [item])

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="glass rounded-2xl p-6 w-full max-w-sm text-center">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-aid-100">QR Code</h2>
          <button onClick={onClose} className="text-aid-500 hover:text-aid-300"><X size={18} /></button>
        </div>
        <p className="text-aid-400 text-sm mb-4">{item.name}</p>
        {qrUrl && <img src={qrUrl} alt="QR" className="mx-auto rounded-xl w-48 h-48" />}
        <p className="text-aid-600 text-xs mt-4">Scan to verify shipment contents</p>
        <a
          href={qrUrl}
          download={`aidops-${item.name}.png`}
          className="mt-4 inline-block bg-aid-500 hover:bg-aid-400 text-white px-6 py-2 rounded-xl text-sm transition-colors"
        >
          Download QR
        </a>
      </div>
    </div>
  )
}

export default function Inventory() {
  const [items, setItems] = useState([])
  const [locations, setLocations] = useState([])
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [modal, setModal] = useState(null) // null | 'add' | {item}
  const [qrItem, setQrItem] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => { loadAll() }, [])

  async function loadAll() {
    setLoading(true)
    try {
      if (isOnline()) {
        const [{ data: inv }, { data: locs }] = await Promise.all([
          supabase.from('inventory').select('*, locations(name)').order('created_at', { ascending: false }),
          supabase.from('locations').select('*'),
        ])
        setItems(inv || [])
        setLocations(locs || [])
        if (inv) await saveLocally('inventory', inv)
        if (locs) await saveLocally('locations', locs)
      } else {
        const [inv, locs] = await Promise.all([getLocally('inventory'), getLocally('locations')])
        setItems(inv)
        setLocations(locs)
      }
    } finally {
      setLoading(false)
    }
  }

  async function saveItem(form) {
    const payload = { ...form, quantity: parseInt(form.quantity) || 0, updated_at: new Date().toISOString() }
    if (isOnline()) {
      if (form.id) {
        await supabase.from('inventory').update(payload).eq('id', form.id)
      } else {
        await supabase.from('inventory').insert(payload)
      }
    } else {
      await queueSync({ type: form.id ? 'update' : 'insert', table: 'inventory', payload })
      await saveLocally('inventory', { ...payload, id: payload.id || Date.now().toString() })
    }
    setModal(null)
    loadAll()
  }

  async function deleteItem(id) {
    if (!confirm('Delete this item?')) return
    if (isOnline()) {
      await supabase.from('inventory').delete().eq('id', id)
    } else {
      await queueSync({ type: 'delete', table: 'inventory', id })
    }
    loadAll()
  }

  const filtered = items.filter(i => {
    const matchSearch = i.name?.toLowerCase().includes(search.toLowerCase())
    const matchStatus = filterStatus === 'all' || i.status === filterStatus
    return matchSearch && matchStatus
  })

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-aid-50">Inventory</h1>
          <p className="text-aid-500 mt-1">{items.length} items across all locations</p>
        </div>
        <button
          onClick={() => setModal('add')}
          className="flex items-center gap-2 bg-aid-500 hover:bg-aid-400 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors"
        >
          <Plus size={16} /> Add Item
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-aid-600" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search items..."
            className="w-full bg-aid-900/40 border border-aid-700/40 rounded-xl pl-9 pr-4 py-2.5 text-aid-200 text-sm placeholder-aid-700 focus:outline-none focus:border-aid-500"
          />
        </div>
        <div className="flex gap-2">
          {['all', 'critical', 'low', 'ok'].map(s => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className={`px-3 py-2 rounded-xl text-xs font-medium capitalize transition-colors ${
                filterStatus === s ? 'bg-aid-500 text-white' : 'text-aid-500 hover:text-aid-300 border border-aid-700/40'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="glass rounded-2xl overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-aid-700/30">
              {['Item', 'Category', 'Qty', 'Location', 'Status', 'Expiry', ''].map(h => (
                <th key={h} className="text-left text-aid-500 text-xs uppercase tracking-wider px-4 py-3 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="text-center text-aid-600 py-12 text-sm">Loading...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={7} className="text-center text-aid-600 py-12 text-sm">No items found</td></tr>
            ) : filtered.map(item => (
              <tr key={item.id} className="border-b border-aid-800/40 hover:bg-aid-800/20 transition-colors">
                <td className="px-4 py-3">
                  <p className="text-aid-200 text-sm font-medium">{item.name}</p>
                </td>
                <td className="px-4 py-3 text-aid-500 text-sm">{item.category || '—'}</td>
                <td className="px-4 py-3 font-mono text-aid-300 text-sm">{item.quantity} <span className="text-aid-600 text-xs">{item.unit}</span></td>
                <td className="px-4 py-3 text-aid-500 text-sm">{item.locations?.name || '—'}</td>
                <td className="px-4 py-3"><StatusBadge status={item.status} /></td>
                <td className="px-4 py-3 text-aid-600 text-xs">{item.expiry_date || '—'}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button onClick={() => setQrItem(item)} className="text-aid-600 hover:text-aid-300 transition-colors"><QrCode size={14} /></button>
                    <button onClick={() => setModal(item)} className="text-aid-600 hover:text-aid-300 transition-colors"><Edit2 size={14} /></button>
                    <button onClick={() => deleteItem(item.id)} className="text-aid-600 hover:text-red-400 transition-colors"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <ItemModal
          item={modal === 'add' ? null : modal}
          locations={locations}
          onClose={() => setModal(null)}
          onSave={saveItem}
        />
      )}

      {qrItem && <QRModal item={qrItem} onClose={() => setQrItem(null)} />}
    </div>
  )
}
