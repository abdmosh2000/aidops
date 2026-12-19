import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { lazy, Suspense } from 'react'

// Both halves are code-split. The demo chunk imports only the pure domain model
// and its own view, so /demo runs with no Supabase client and no credentials.
// The authenticated app (and the Supabase client it pulls in) loads only when a
// non-demo route is visited.
const DemoPage = lazy(() => import('./demo/DemoPage.jsx'))
const AuthenticatedApp = lazy(() => import('./AuthenticatedApp.jsx'))

function Loading() {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0b231b' }}>
      <div style={{
        width: 24, height: 24, border: '2px solid #34936e', borderTopColor: 'transparent',
        borderRadius: '50%', animation: 'aidops-spin 0.8s linear infinite',
      }} />
      <style>{'@keyframes aidops-spin{to{transform:rotate(360deg)}}'}</style>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/demo" element={<DemoPage />} />
          <Route path="/*" element={<AuthenticatedApp />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
