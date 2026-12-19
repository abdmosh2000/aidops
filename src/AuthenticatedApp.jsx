import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { OrgDataProvider } from './context/OrgDataContext'
import AppLayout from './components/layout/AppLayout'
import { Loading, Page, Unavailable } from './components/ui'
import Login from './pages/Login'
import OnboardingPage from './pages/OnboardingPage'
import DashboardPage from './pages/DashboardPage'
import ShipmentsPage from './pages/ShipmentsPage'
import NewShipmentPage from './pages/NewShipmentPage'
import ShipmentDetailPage from './pages/ShipmentDetailPage'
import InventoryPage from './pages/InventoryPage'
import CasesPage from './pages/CasesPage'
import SetupPage from './pages/SetupPage'
import TeamPage from './pages/TeamPage'

// The signed-in application. Loaded lazily by App.jsx, so the public /demo
// never initialises Supabase. Every screen reads and writes the operations
// tables through row-level security and the transactional database functions.
function Gate() {
  const { status, membershipError, refreshMemberships } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <Page title="AidOps"><Loading /></Page>
  if (status === 'signedOut') return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (status === 'unavailable') {
    return <Page title="AidOps"><Unavailable what="Your organisation access" code={membershipError} onRetry={refreshMemberships} /></Page>
  }
  if (status === 'noMembership') return <OnboardingPage />

  return (
    <OrgDataProvider>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/shipments" element={<ShipmentsPage />} />
          <Route path="/shipments/new" element={<NewShipmentPage />} />
          <Route path="/shipments/:id" element={<ShipmentDetailPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/cases" element={<CasesPage />} />
          <Route path="/setup" element={<SetupPage />} />
          <Route path="/team" element={<TeamPage />} />
          {/* Retired prototype screens */}
          <Route path="/locations" element={<Navigate to="/setup" replace />} />
          <Route path="/routes" element={<Navigate to="/dashboard" replace />} />
          <Route path="/reports" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </OrgDataProvider>
  )
}

export default function AuthenticatedApp() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/*" element={<Gate />} />
      </Routes>
    </AuthProvider>
  )
}
