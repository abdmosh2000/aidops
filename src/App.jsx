import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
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

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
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
      </BrowserRouter>
    </AuthProvider>
  )
}
