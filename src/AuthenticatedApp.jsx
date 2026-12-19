import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import AppLayout from './components/layout/AppLayout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Inventory from './pages/Inventory'
import Locations from './pages/Locations'
import Shipments from './pages/Shipments'
import RouteStatus from './pages/Routes'
import Reports from './pages/Reports'

// The authenticated application. This module (and everything it imports,
// including the Supabase client) is loaded lazily by App.jsx, so the public
// /demo route never initialises Supabase or requires credentials.
export default function AuthenticatedApp() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }>
          <Route path="/dashboard"  element={<Dashboard />} />
          <Route path="/inventory"  element={<Inventory />} />
          <Route path="/locations"  element={<Locations />} />
          <Route path="/shipments"  element={<Shipments />} />
          <Route path="/routes"     element={<RouteStatus />} />
          <Route path="/reports"    element={<Reports />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
