import { AlertTriangle, CheckCircle2, Info, Loader2, RotateCw } from 'lucide-react'
import { messageFor } from '../domain/messages'

// Small shared UI kit for the signed-in app (light work surfaces, pine rail).

export const inputCls =
  'w-full min-h-[44px] rounded-xl border border-line bg-white px-3 text-ink placeholder:text-muted/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-transit disabled:bg-canvas disabled:text-muted'

export function Page({ title, subtitle, actions, children }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="space-y-5">{children}</div>
    </div>
  )
}

export function Card({ title, actions, children, className = '' }) {
  return (
    <section className={`rounded-2xl border border-line bg-white p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-base font-bold text-ink">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

const VARIANTS = {
  primary: 'bg-action text-white hover:bg-action-hover border-action',
  secondary: 'bg-white text-ink border-line hover:border-muted/40',
  danger: 'bg-white text-disc border-disc/40 hover:bg-disc-bg',
  ghost: 'bg-transparent text-muted border-transparent hover:text-ink',
}

export function Button({ variant = 'secondary', busy = false, className = '', children, disabled, ...rest }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-transit disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    >
      {busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

export function Field({ label, htmlFor, hint, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-ink">{label}</label>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  )
}

const NOTICE = {
  error: ['border-disc/30 bg-disc-bg text-disc', AlertTriangle],
  info: ['border-transit/20 bg-transit-bg text-transit', Info],
  success: ['border-ack/30 bg-ack-bg text-ack', CheckCircle2],
  warn: ['border-hold/30 bg-hold-bg text-hold', AlertTriangle],
}

export function Notice({ kind = 'info', children, action }) {
  const [cls, Icon] = NOTICE[kind]
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${cls}`}>
      <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="flex-1">{children}</div>
      {action}
    </div>
  )
}

// Shown when a read failed. Deliberately different from an empty result.
export function Unavailable({ code, onRetry, what = 'This information' }) {
  return (
    <Notice kind="error" action={onRetry && <Button variant="ghost" className="min-h-0 px-2 py-1" onClick={onRetry}><RotateCw size={14} /> Retry</Button>}>
      {what} is unavailable right now. {messageFor(code)}
    </Notice>
  )
}

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="flex items-center gap-2 py-6 text-sm text-muted" role="status">
      <Loader2 size={16} className="animate-spin" aria-hidden="true" /> {label}
    </div>
  )
}

export function Empty({ children }) {
  return <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{children}</div>
}

const STATUS = {
  pending: ['Awaiting dispatch', 'bg-hold-bg text-hold'],
  dispatched: ['In transit', 'bg-transit-bg text-transit'],
  receiving: ['Receiving · open items', 'bg-disc-bg text-disc'],
  closed: ['Closed', 'bg-ack-bg text-ack'],
  cancelled: ['Cancelled', 'bg-canvas text-muted'],
}

export function StatusChip({ status }) {
  const [label, cls] = STATUS[status] || [status, 'bg-canvas text-muted']
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>
}

export function Chip({ tone = 'neutral', children }) {
  const tones = {
    neutral: 'bg-canvas text-muted', transit: 'bg-transit-bg text-transit', hold: 'bg-hold-bg text-hold',
    disc: 'bg-disc-bg text-disc', ack: 'bg-ack-bg text-ack',
  }
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>
}
