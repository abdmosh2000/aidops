import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import {
  LayoutDashboard, Package, MapPin, QrCode,
  Truck, FileText, LogOut, Wifi, WifiOff, Package2
} from 'lucide-react'
import { useState, useEffect } from 'react'

const navItems = [
  { to: '/dashboard',  icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/inventory',  icon: Package,          label: 'Inventory' },
  { to: '/locations',  icon: MapPin,            label: 'Locations' },
  { to: '/shipments',  icon: QrCode,            label: 'Shipments' },
  { to: '/routes',     icon: Truck,             label: 'Routes' },
  { to: '/reports',    icon: FileText,          label: 'Reports' },
]

export default function Sidebar() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [online, setOnline] = useState(navigator.onLine)

  useEffect(() => {
    const on  = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  return (
    <aside className="w-64 min-h-screen glass border-r border-aid-700/30 flex flex-col">
      {/* Logo */}
      <div className="flex items-center gap-3 px-6 py-6 border-b border-aid-700/30">
        <div className="w-8 h-8 bg-aid-500 rounded-lg flex items-center justify-center">
          <Package2 size={16} className="text-white" />
        </div>
        <span className="font-display text-xl font-bold text-aid-100">AidOps</span>
      </div>

      {/* Online status */}
      <div className={`mx-4 mt-4 flex items-center gap-2 text-xs px-3 py-2 rounded-lg ${online ? 'status-ok' : 'status-critical'}`}>
        {online ? <Wifi size={12} /> : <WifiOff size={12} />}
        {online ? 'Connected' : 'Offline — changes queued'}
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-6 space-y-1">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'bg-aid-500/20 text-aid-300 border border-aid-500/30'
                  : 'text-aid-500 hover:text-aid-300 hover:bg-aid-800/40'
              }`
            }
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* User */}
      <div className="px-4 py-4 border-t border-aid-700/30">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-full bg-aid-600 flex items-center justify-center text-white text-xs font-bold">
            {profile?.full_name?.[0] ?? 'U'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-aid-200 text-xs font-medium truncate">{profile?.full_name ?? 'User'}</p>
            <p className="text-aid-500 text-xs capitalize">{profile?.role ?? 'staff'}</p>
          </div>
        </div>
        <button
          onClick={handleSignOut}
          className="w-full flex items-center gap-2 text-aid-500 hover:text-red-400 text-xs px-3 py-2 rounded-lg hover:bg-red-500/10 transition-all"
        >
          <LogOut size={13} />
          Sign out
        </button>
      </div>
    </aside>
  )
}
