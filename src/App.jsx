import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { lazy, Suspense } from 'react'

// Every part is code-split. The landing page and the demo never import the
// Supabase client, so they load fast and run with no credentials. The signed-in
// app (and the Supabase client it pulls in) loads only for its own routes.
const LandingPage = lazy(() => import('./landing/LandingPage.jsx'))
const DemoPage = lazy(() => import('./demo/DemoPage.jsx'))
const AuthenticatedApp = lazy(() => import('./AuthenticatedApp.jsx'))

function Loading() {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#F4F6F3' }}>
      <div style={{
        width: 24, height: 24, border: '2px solid #116753', borderTopColor: 'transparent',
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
          <Route path="/" element={<LandingPage />} />
          <Route path="/demo" element={<DemoPage />} />
          <Route path="/*" element={<AuthenticatedApp />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
