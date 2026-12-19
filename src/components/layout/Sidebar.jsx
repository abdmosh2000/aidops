import { NavLink } from 'react-router-dom'
import { LogOut, PlayCircle } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { navItems } from './nav'

function roleSummary(memberships, sitesById) {
  return memberships
    .map((m) => `${m.role}${m.site_id ? ` · ${sitesById[m.site_id]?.name ?? 'site'}` : ''}`)
    .join(', ')
}

export default function Sidebar({ sitesById }) {
  const { user, org, orgs, memberships, selectOrg, signOut } = useAuth()
  const items = navItems(memberships)

  return (
    <aside className="hidden w-[224px] shrink-0 flex-col bg-pine text-[#CFE6DD] md:flex">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-action text-white">▤</div>
        <span className="text-xl font-bold text-white">AidOps</span>
      </div>

      <div className="px-4">
        {orgs.length > 1 ? (
          <label className="block text-xs">
            <span className="mb-1 block uppercase tracking-wide text-[#CFE6DD]/60">Organisation</span>
            <select value={org.id} onChange={(e) => selectOrg(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-white/5 px-2 py-2 text-sm text-white">
              {orgs.map((o) => <option key={o.id} value={o.id} className="text-ink">{o.name}</option>)}
            </select>
          </label>
        ) : (
          <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white">{org.name}</div>
        )}
      </div>

      <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Main">
        {items.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to}
            className={({ isActive }) =>
              `flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                isActive ? 'bg-white/10 text-white shadow-[inset_3px_0_0_#56B08D]' : 'text-[#CFE6DD]/80 hover:bg-white/5 hover:text-white'
              }`}>
            <Icon size={16} aria-hidden="true" /> {label}
          </NavLink>
        ))}
        <NavLink to="/demo" className="mt-4 flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm text-[#CFE6DD]/70 hover:text-white">
          <PlayCircle size={16} aria-hidden="true" /> Public demo
        </NavLink>
      </nav>

      <div className="border-t border-white/10 px-4 py-4 text-xs">
        <p className="text-[#CFE6DD]/60">Changes need a connection. Offline capture is not available yet.</p>
        <p className="mt-3 truncate text-sm text-white" title={user?.email}>{user?.email}</p>
        <p className="mt-0.5 text-[#CFE6DD]/70 capitalize">{roleSummary(memberships, sitesById)}</p>
        <button type="button" onClick={signOut}
          className="mt-3 inline-flex min-h-[36px] items-center gap-2 rounded-lg px-2 text-[#CFE6DD]/80 hover:bg-white/5 hover:text-white">
          <LogOut size={14} aria-hidden="true" /> Sign out
        </button>
      </div>
    </aside>
  )
}
