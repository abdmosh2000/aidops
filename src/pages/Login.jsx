import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Button, Field, Notice, inputCls } from '../components/ui'

export default function Login() {
  const { status, signIn, signUp } = useAuth()
  const [mode, setMode] = useState('signin')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  if (status !== 'signedOut' && status !== 'loading') return <Navigate to="/dashboard" replace />

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError(''); setInfo('')
    if (mode === 'signin') {
      const { error: err } = await signIn(form.email, form.password)
      if (err) setError(err.message)
    } else {
      const { error: err, needsConfirmation } = await signUp(form.email, form.password, form.name)
      if (err) setError(err.message)
      else if (needsConfirmation) setInfo('Check your email to confirm your account, then sign in.')
    }
    setBusy(false)
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  return (
    <div className="grid min-h-screen place-items-center bg-canvas px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-pine text-white">▤</div>
          <span className="text-2xl font-bold text-ink">AidOps</span>
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-line bg-white p-6 sm:p-8">
          <div>
            <h1 className="text-xl font-bold text-ink">{mode === 'signin' ? 'Sign in' : 'Create an account'}</h1>
            <p className="mt-1 text-sm text-muted">
              {mode === 'signin' ? 'Use your AidOps account.' : 'Your organisation admin gives you a role after you sign up.'}
            </p>
          </div>

          {mode === 'signup' && (
            <Field label="Full name" htmlFor="name">
              <input id="name" className={inputCls} value={form.name} onChange={set('name')} autoComplete="name" />
            </Field>
          )}
          <Field label="Email" htmlFor="email">
            <input id="email" type="email" required className={inputCls} value={form.email} onChange={set('email')} autoComplete="email" />
          </Field>
          <Field label="Password" htmlFor="password" hint={mode === 'signup' ? 'At least 8 characters.' : undefined}>
            <input id="password" type="password" required minLength={mode === 'signup' ? 8 : undefined} className={inputCls}
              value={form.password} onChange={set('password')} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} />
          </Field>

          {error && <Notice kind="error">{error}</Notice>}
          {info && <Notice kind="success">{info}</Notice>}

          <Button type="submit" variant="primary" busy={busy} className="w-full">
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </Button>
          <button type="button" className="w-full text-sm text-muted hover:text-ink"
            onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setInfo('') }}>
            {mode === 'signin' ? 'New here? Create an account' : 'Already have an account? Sign in'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link to="/demo" className="inline-flex min-h-[44px] items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink hover:border-muted/40">
            Try the interactive demo →
          </Link>
          <p className="mt-2 text-xs text-muted">No account needed · synthetic data</p>
        </div>
      </div>
    </div>
  )
}
