import { NavLink, Outlet } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import Sidebar from './Sidebar'
import { navItems } from './nav'
import Logo from '../Logo'
import { useAuth } from '../../context/AuthContext'
import { useOrgData } from '../../context/OrgDataContext'

// Desktop: pine rail on the left. Phone: compact top bar with a scrollable nav.
export default function AppLayout() {
  const { org, memberships, signOut } = useAuth()
  const { sitesById } = useOrgData()

  return (
    <div className="flex min-h-screen flex-col bg-canvas md:flex-row">
      <Sidebar sitesById={sitesById} />

      <header className="sticky top-0 z-10 bg-pine text-white md:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <span className="flex min-w-0 items-center gap-2">
            <Logo tone="light" className="h-5 w-auto shrink-0" />
            <span className="truncate text-sm text-[#CFE6DD]">· {org.name}</span>
          </span>
          <button type="button" onClick={signOut} aria-label="Sign out" className="grid min-h-[44px] min-w-[44px] place-items-center">
            <LogOut size={18} />
          </button>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2" aria-label="Main">
          {navItems(memberships).map(({ to, label }) => (
            <NavLink key={to} to={to}
              className={({ isActive }) => `whitespace-nowrap rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-white/15 text-white' : 'text-[#CFE6DD]/80'}`}>
              {label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  )
}
