import { LayoutDashboard, Truck, Boxes, ClipboardList, Settings2, Users } from 'lucide-react'
import { can, CAN_SETUP } from '../../domain/ops'

export function navItems(memberships) {
  const items = [
    { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/shipments', icon: Truck, label: 'Shipments' },
    { to: '/inventory', icon: Boxes, label: 'Inventory' },
    { to: '/cases', icon: ClipboardList, label: 'Open cases' },
  ]
  if (can(memberships, CAN_SETUP)) items.push({ to: '/setup', icon: Settings2, label: 'Setup' })
  items.push({ to: '/team', icon: Users, label: 'Team' })
  return items
}

