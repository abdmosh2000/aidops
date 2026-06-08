import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Plus, QrCode, X, Check, Truck, Package, ArrowRight, CheckCircle, Clock, XCircle } from 'lucide-react'
import QRCode from 'qrcode'

const STATUS_COLORS = {
  pending:    'text-amber-400 bg-amber-500/10 border-amber-500/30',
  in_transit: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
  delivered:  'text-green-400 bg-green-500/10 border-green-500/30',
  cancelled:  'text-red-400 bg-red-500/10 border-red-500/30',
}

const STATUS_ICONS = {
  pending:    Clock,
  in_transit: Truck,
  delivered:  CheckCircle,
  cancelled:  XCircle,
}

function QRModal({ shipment, onClose }) {
  const [qrUrl, setQrUrl] = useState('')

  useEffect(() => {
    const data = JSON.stringify({
      id: shipment.id,
      ref: shipment.reference,
      from: shipment.from_location?.name,
      to: shipment.to_location?.name,
      status: shipment.status,
    })
    QRCode.toDataURL(data, {
      width: 280,
      margin: 2,
      color: { dark: '#0b231b', light: '#f0f9f4' },
    }).then(setQrUrl)
  }, [shipment])

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="glass rounded-2xl p-6 w-full max-w-sm text-center">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-aid-100">Shipment QR</h2>
          <button onClick={onClose} className="text-aid-500 hover:text-aid-300"><X size={18} /></button>
        </div>
        <p className="text-aid-400 text-sm mb-1 font-mono">{shipment.reference}</p>
        <p className="text-aid-600 text-xs mb-4">
          {shipment.from_location?.name} → {shipment.to_location?.name}
        </p>
        {qrUrl && <img src={qrUrl} alt="QR" className="mx-auto rounded-xl w-52 h-52" />}
        <p className="text-aid-600 text-xs mt-4">Driver scans this on pickup & delivery</p>
        <a
          href={qrUrl}
          download={`${shipment.reference}.png`}
          className="mt-4 inline-block bg-aid-500 hover:bg-aid-400 text-white px-6 py-2 rounded-xl text-sm transition-colors"
        >
          Download QR
        </a>
      </div>
    </div>
  )
}

function ShipmentModal({ onClose, onSave, locations, inventory }) {
  const [form, setForm] = useState({ from_location_id: '', to_location_id: '', notes: '' })
  const [selectedItems, setSelectedItems] = useState([])

  function toggleItem(item) {
    setSelectedItems(prev => {
      const exists = prev.find(i => i.id === item.id)
      if (exists) return prev.filter(i => i.id !== item.id)
      return [...prev, { ...item, sendQty: 1 }]
    })
  }

  function updateQty(id, qty) {
    setSelectedItems(prev => prev.map(i => i.id === id ? { ...i, sendQty: parseInt(qty) || 1 } : i))
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="glass rounded-2xl p-6 w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display font-bold text-aid-100">New Shipment</h2>
          <button onClick={onClose} className="text-aid-500 hover:text-aid-300"><X size={18} /></button>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          {[
            { label: 'From Location', key: 'from_location_id' },
            { label: 'To Location',   key: 'to_location_id' },
          ].map(({ label, key }) => (
            <div key={key}>
              <label className="block text-aid-400 text-xs mb-1 uppercase tracking-wider">{label}</label>
              <select
                value={form[key]}
                onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                className="w-full bg-aid-950/60 border border-aid-700/40 rounded-xl px-3 py-2 text-aid-100 text-sm focus:outline-none focus:border-aid-500"
              >
                <option value="">Select...</option>
                {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
          ))}
        </div>

        <div className="mb-6">
          <label className="block text-aid-400 text-xs mb-3 uppercase tracking-wider">Select Items to Ship</label>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {inventory.filter(i => i.location_id === form.from_location_id).map(item => {
              const selected = selectedItems.find(s => s.id === item.id)
              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${
                    selected ? 'border-aid-500/50 bg-aid-500/10' : 'border-aid-700/30 hover:border-aid-600/50'
                  }`}
                  onClick={() => toggleItem(item)}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-4 h-4 rounded border-2 flex items-center justify-center ${selected ? 'border-aid-500 bg-aid-500' : 'border-aid-600'}`}>
                      {selected && <Check size={10} className="text-white" />}
                    </div>
                    <div>
                      <p className="text-aid-200 text-sm">{item.name}</p>
                      <p className="text-aid-600 text-xs">Available: {item.quantity} {item.unit}</p>
                    </div>
                  </div>
                  {selected && (
                    <input
                      type="number"
                      value={selected.sendQty}
                      min={1}
                      max={item.quantity}
                      onClick={e => e.stopPropagation()}
                      onChange={e => updateQty(item.id, e.target.value)}
                      className="w-16 bg-aid-950/60 border border-aid-700/40 rounded-lg px-2 py-1 text-aid-100 text-sm text-center focus:outline-none"
                    />
                  )}
                </div>
              )
            })}
            {inventory.filter(i => i.location_id === form.from_location_id).length === 0 && (
              <p className="text-aid-600 text-sm text-center py-4">
                {form.from_location_id ? 'No inventory at this location' : 'Select a from-location first'}
              </p>
            )}
          </div>
        </div>

        <div className="mb-6">
          <label className="block text-aid-400 text-xs mb-1 uppercase tracking-wider">Notes</label>
          <textarea
            value={form.notes}
            onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            rows={2}
            className="w-full bg-aid-950/60 border border-aid-700/40 rounded-xl px-3 py-2 text-aid-100 text-sm focus:outline-none focus:border-aid-500 resize-none"
          />
        </div>

        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 border border-aid-700/50 text-aid-400 py-2.5 rounded-xl text-sm hover:bg-aid-800/40 transition-colors">Cancel</button>
          <button
            onClick={() => onSave(form, selectedItems)}
            className="flex-1 bg-aid-500 hover:bg-aid-400 text-white py-2.5 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2"
          >
            <Truck size={14} /> Create Shipment
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Shipments() {
  const [shipments, setShipments] = useState([])
  const [locations, setLocations] = useState([])
  const [inventory, setInventory] = useState([])
  const [modal, setModal] = useState(false)
  const [qrShipment, setQrShipment] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => { loadAll() }, [])

  async function loadAll() {
    setLoading(true)
    const [{ data: sh }, { data: locs }, { data: inv }] = await Promise.all([
      supabase.from('shipments').select('*, from_location:locations!shipments_from_location_id_fkey(name), to_location:locations!shipments_to_location_id_fkey(name)').order('created_at', { ascending: false }),
      supabase.from('locations').select('*'),
      supabase.from('inventory').select('*'),
    ])
    setShipments(sh || [])
    setLocations(locs || [])
    setInventory(inv || [])
    setLoading(false)
  }

  async function createShipment(form, items) {
    const { data: sh } = await supabase.from('shipments').insert({
      from_location_id: form.from_location_id,
      to_location_id: form.to_location_id,
      notes: form.notes,
      status: 'pending',
      dispatched_at: new Date().toISOString(),
    }).select().single()

    if (sh && items.length > 0) {
      await supabase.from('shipment_items').insert(
        items.map(i => ({ shipment_id: sh.id, inventory_id: i.id, quantity: i.sendQty }))
      )
    }
    setModal(false)
    loadAll()
  }

  async function updateStatus(id, status) {
    const update = { status }
    if (status === 'delivered') update.delivered_at = new Date().toISOString()
    await supabase.from('shipments').update(update).eq('id', id)
    loadAll()
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-aid-50">Shipments</h1>
          <p className="text-aid-500 mt-1">Track supply movements between locations</p>
        </div>
        <button
          onClick={() => setModal(true)}
          className="flex items-center gap-2 bg-aid-500 hover:bg-aid-400 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors"
        >
          <Plus size={16} /> New Shipment
        </button>
      </div>

      {loading ? (
        <div className="text-center text-aid-600 py-12">Loading...</div>
      ) : (
        <div className="space-y-3">
          {shipments.length === 0 && (
            <div className="glass rounded-2xl p-12 text-center text-aid-600 text-sm">No shipments yet</div>
          )}
          {shipments.map(sh => {
            const Icon = STATUS_ICONS[sh.status] || Clock
            return (
              <div key={sh.id} className="glass rounded-2xl p-5 flex items-center gap-5">
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 ${STATUS_COLORS[sh.status]}`}>
                  <Icon size={16} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-1">
                    <span className="font-mono text-aid-300 text-sm font-medium">{sh.reference}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full border capitalize ${STATUS_COLORS[sh.status]}`}>{sh.status?.replace('_', ' ')}</span>
                  </div>
                  <div className="flex items-center gap-2 text-aid-500 text-sm">
                    <span>{sh.from_location?.name || '—'}</span>
                    <ArrowRight size={12} />
                    <span>{sh.to_location?.name || '—'}</span>
                  </div>
                  {sh.notes && <p className="text-aid-600 text-xs mt-1">{sh.notes}</p>}
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {sh.status === 'pending' && (
                    <button
                      onClick={() => updateStatus(sh.id, 'in_transit')}
                      className="text-xs bg-blue-500/20 text-blue-400 border border-blue-500/30 px-3 py-1.5 rounded-lg hover:bg-blue-500/30 transition-colors"
                    >
                      Dispatch
                    </button>
                  )}
                  {sh.status === 'in_transit' && (
                    <button
                      onClick={() => updateStatus(sh.id, 'delivered')}
                      className="text-xs bg-green-500/20 text-green-400 border border-green-500/30 px-3 py-1.5 rounded-lg hover:bg-green-500/30 transition-colors"
                    >
                      Mark Delivered
                    </button>
                  )}
                  <button
                    onClick={() => setQrShipment(sh)}
                    className="text-aid-500 hover:text-aid-300 p-2 rounded-lg hover:bg-aid-800/40 transition-colors"
                  >
                    <QrCode size={16} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {modal && (
        <ShipmentModal
          locations={locations}
          inventory={inventory}
          onClose={() => setModal(false)}
          onSave={createShipment}
        />
      )}
      {qrShipment && <QRModal shipment={qrShipment} onClose={() => setQrShipment(null)} />}
    </div>
  )
}
