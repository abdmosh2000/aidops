import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useNavigate, Link } from 'react-router-dom'
import { Package, AlertCircle } from 'lucide-react'

export default function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleLogin(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const { error } = await signIn(email, password)
    if (error) { setError(error.message); setLoading(false) }
    else navigate('/dashboard')
  }

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden">
      {/* Background grid */}
      <div className="absolute inset-0 opacity-5"
        style={{ backgroundImage: 'linear-gradient(#34936e 1px, transparent 1px), linear-gradient(90deg, #34936e 1px, transparent 1px)', backgroundSize: '40px 40px' }} />

      {/* Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-aid-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-md px-6">
        {/* Logo */}
        <div className="flex items-center gap-3 mb-10 justify-center">
          <div className="w-10 h-10 bg-aid-500 rounded-xl flex items-center justify-center">
            <Package size={20} className="text-white" />
          </div>
          <span className="font-display text-2xl font-800 tracking-tight text-aid-100">AidOps</span>
        </div>

        <div className="glass rounded-2xl p-8">
          <h1 className="font-display text-2xl font-bold text-aid-50 mb-1">Welcome back</h1>
          <p className="text-aid-400 text-sm mb-8">Sign in to your operations dashboard</p>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-aid-300 text-xs font-medium mb-2 tracking-wider uppercase">Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full bg-aid-950/60 border border-aid-700/50 rounded-xl px-4 py-3 text-aid-100 placeholder-aid-600 focus:outline-none focus:border-aid-500 transition-colors"
                placeholder="you@ngo.org"
                required
              />
            </div>
            <div>
              <label className="block text-aid-300 text-xs font-medium mb-2 tracking-wider uppercase">Password</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full bg-aid-950/60 border border-aid-700/50 rounded-xl px-4 py-3 text-aid-100 placeholder-aid-600 focus:outline-none focus:border-aid-500 transition-colors"
                placeholder="••••••••"
                required
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                <AlertCircle size={14} />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-aid-500 hover:bg-aid-400 disabled:opacity-50 text-white font-display font-semibold py-3 rounded-xl transition-colors"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>

        <div className="text-center mt-6">
          <Link to="/demo" className="inline-block text-aid-300 hover:text-aid-200 text-sm border border-aid-700/50 rounded-xl px-4 py-2 transition-colors">
            Try the interactive demo →
          </Link>
          <p className="text-aid-600 text-xs mt-2">No account needed · synthetic data</p>
        </div>

        <p className="text-center text-aid-600 text-xs mt-6">
          AidOps — Humanitarian Supply Chain Management
        </p>
      </div>
    </div>
  )
}
