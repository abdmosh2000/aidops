import { Link } from 'react-router-dom'
import {
  ArrowRight, Boxes, CheckCircle2, Clock, FileCheck2, GitBranch, Languages, Layers, LockKeyhole,
  RefreshCcw, ShieldCheck, Timer, Truck, UserCheck, WifiOff,
} from 'lucide-react'

// Public landing page. Loaded as its own chunk; never imports Supabase.
const GITHUB = 'https://github.com/abdmosh2000/aidops'

function Nav() {
  return (
    <header className="bg-pine text-[#CFE6DD]">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
        <Link to="/" className="flex items-center gap-2.5 text-lg font-bold text-white">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-action" aria-hidden="true">
            <Layers size={16} className="text-white" />
          </span>
          AidOps
        </Link>
        <nav className="flex items-center gap-1 text-sm sm:gap-2" aria-label="Main">
          <a href="#how" className="hidden rounded-lg px-3 py-2 hover:text-white md:inline">How it works</a>
          <a href="#evidence" className="hidden rounded-lg px-3 py-2 hover:text-white md:inline">Evidence</a>
          <a href={GITHUB} className="hidden rounded-lg px-3 py-2 hover:text-white sm:inline">Code</a>
          <Link to="/login" className="rounded-lg px-3 py-2 hover:text-white">Sign in</Link>
          <Link to="/demo" className="inline-flex min-h-[40px] items-center rounded-xl bg-white px-4 font-semibold text-pine hover:bg-[#E8F5EC]">
            Try the demo
          </Link>
        </nav>
      </div>
    </header>
  )
}

function LedgerCard() {
  const rows = [
    ['Accepted for use', 112, 'text-ack', 'bg-ack'],
    ['Damaged · on hold', 5, 'text-hold', 'bg-hold'],
    ['Still unconfirmed', 3, 'text-disc', 'bg-disc'],
  ]
  return (
    <figure className="rounded-2xl bg-white p-5 text-ink shadow-[0_20px_60px_-20px_rgba(0,0,0,0.45)] sm:p-6" aria-label="Example shipment ledger">
      <div className="flex items-center justify-between">
        <span className="font-mono text-sm font-semibold">SHP-0120</span>
        <span className="rounded-full bg-disc-bg px-2.5 py-0.5 text-xs font-semibold text-disc">2 open decisions</span>
      </div>
      <p className="mt-1 text-sm text-muted">Central store → Cedar clinic · hygiene kits</p>

      <div className="mt-5 flex items-baseline justify-between border-b border-line pb-3">
        <span className="text-sm text-muted">Dispatched</span>
        <span className="text-2xl font-bold tabular-nums">120</span>
      </div>

      <div className="mt-4 flex h-3 overflow-hidden rounded-full" role="img" aria-label="112 usable, 5 on hold, 3 unconfirmed out of 120">
        {rows.map(([label, n, , bar]) => <div key={label} className={bar} style={{ width: `${(n / 120) * 100}%` }} />)}
      </div>

      <dl className="mt-4 space-y-2">
        {rows.map(([label, n, text]) => (
          <div key={label} className="flex items-baseline justify-between">
            <dt className="text-sm">{label}</dt>
            <dd className={`text-lg font-bold tabular-nums ${text}`}>{n}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 flex items-center gap-2 rounded-xl bg-canvas px-3 py-2.5 text-sm">
        <CheckCircle2 size={16} className="shrink-0 text-ack" aria-hidden="true" />
        <span>Every kit accounted for: 112 + 5 + 3 = 120</span>
      </div>
      <figcaption className="mt-4 text-sm text-muted">
        The clinic can issue <strong className="text-ink">152 kits</strong> (40 already there + 112). The other 8 wait for a decision by
        someone other than the person who counted them.
      </figcaption>
    </figure>
  )
}

function Hero() {
  return (
    <section className="bg-pine pb-16 pt-10 text-white sm:pb-24 sm:pt-16">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-8 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-[#8ACDB0]">Humanitarian supply chain · working prototype</p>
          <h1 className="mt-4 text-4xl font-bold leading-tight sm:text-5xl">
            A truck left with 120 kits. How many can the clinic actually use?
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#CFE6DD]">
            Small aid organisations often can't answer that without three spreadsheets and a phone call. AidOps tracks every unit from
            dispatch to a verified receipt, so usable, damaged and missing stock never blur together.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to="/demo" className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-white px-5 font-semibold text-pine hover:bg-[#E8F5EC]">
              Try the 2-minute demo <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <a href="#how" className="inline-flex min-h-[48px] items-center rounded-xl border border-white/25 px-5 font-semibold text-white hover:bg-white/10">
              See how it works
            </a>
          </div>
          <p className="mt-3 text-sm text-[#CFE6DD]/70">No account needed · fictional data · English and Arabic</p>
        </div>
        <LedgerCard />
      </div>
    </section>
  )
}

const PROBLEMS = [
  [Layers, 'Numbers that don\'t match', 'Headquarters, the warehouse and the field each keep their own sheet. None agree, so nobody fully trusts the stock figures.'],
  [Truck, 'The last mile goes dark', 'Goods leave the warehouse and the next update is a phone call. Delays, damage and shortfalls get mixed up or lost.'],
  [FileCheck2, '"Where did every box go?"', 'Donors ask for the chain of custody. Rebuilding it by hand takes days and still leaves gaps.'],
]

function Problem() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
      <h2 className="text-3xl font-bold">Where aid supply chains lose track</h2>
      <p className="mt-3 max-w-2xl text-muted">
        These failures come up again and again in humanitarian logistics research and in conversations with practitioners. AidOps is built around them.
      </p>
      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {PROBLEMS.map(([Icon, title, body]) => (
          <div key={title} className="rounded-2xl border border-line bg-white p-6">
            <Icon size={22} className="text-disc" aria-hidden="true" />
            <h3 className="mt-4 text-lg font-bold">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

const STEPS = [
  ['Dispatch', 'Stock leaves usable inventory at the origin exactly once. A second dispatch of the same shipment is refused.'],
  ['Count', 'The receiving team records what physically arrived: usable, damaged, or not yet seen. When it was counted is kept separate from when the server heard about it.'],
  ['Decide', 'A different person approves a shortage, or releases or disposes damaged stock, always with a reason. Nobody approves gaps in their own count.'],
  ['Report', 'Staff see every open case and who owns it. The donor view shows only confirmed, approved figures, never unconfirmed stock.'],
]

function HowItWorks() {
  return (
    <section id="how" className="border-y border-line bg-white">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
        <h2 className="text-3xl font-bold">How it works</h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-4">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="relative">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-pine text-sm font-bold text-white">{i + 1}</span>
              <h3 className="mt-4 text-lg font-bold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

const DECISIONS = [
  [Boxes, 'Every unit is always somewhere', 'Stock sits in one custody state at a time: usable, in transit, unconfirmed, on hold, short or disposed. The database checks on every write that the total never changes.'],
  [UserCheck, 'Separation of duties, enforced by the database', 'Whoever counted a delivery cannot approve its shortage or disposal. The rule lives in the database, so no screen can bypass it.'],
  [RefreshCcw, 'Safe on unreliable connections', 'Every action is all-or-nothing. A retried upload can never count twice, and a screen that went stale gets a conflict instead of overwriting newer work.'],
  [Timer, 'Honest delivery metrics', '"On time and in full" means usable by the deadline, judged by when goods were counted, not when the upload arrived. Facility receipts are never reported as "people reached".'],
  [Clock, 'Expiry-first picking and reorder points', 'Picking suggests the earliest-expiring eligible lots and never borrows from held stock. Reorder points come from daily issues × lead time + safety stock, with no invented forecasts.'],
  [Languages, 'Built for field teams', 'Arabic and English with right-to-left layout in the demo, Arabic-Indic digits accepted in counts, and phone-first screens with large touch targets.'],
]

function Decisions() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
      <h2 className="text-3xl font-bold">Design decisions a logistics team would ask about</h2>
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {DECISIONS.map(([Icon, title, body]) => (
          <div key={title} className="rounded-2xl border border-line bg-white p-6">
            <Icon size={22} className="text-action" aria-hidden="true" />
            <h3 className="mt-4 font-bold">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

const STATS = [
  ['7,380', 'count combinations checked for exact stock conservation'],
  ['22', 'database tests, incl. simultaneous dispatches and duplicate uploads'],
  ['21-step', 'browser test of the full workflow, run on every change'],
  ['12 / 12', 'tables protected by row-level security'],
]

function Evidence() {
  return (
    <section id="evidence" className="bg-pine text-white">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
        <h2 className="text-3xl font-bold">Built to be checked, not just shown</h2>
        <p className="mt-3 max-w-2xl text-[#CFE6DD]">
          The stock rules are tested at three levels: pure logic, the real database, and a browser driving the whole workflow as different users.
        </p>
        <dl className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STATS.map(([n, label]) => (
            <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <dt className="text-3xl font-bold tabular-nums text-white">{n}</dt>
              <dd className="mt-2 text-sm text-[#CFE6DD]">{label}</dd>
            </div>
          ))}
        </dl>
        <a href={GITHUB} className="mt-8 inline-flex items-center gap-2 font-semibold text-[#8ACDB0] hover:text-white">
          <GitBranch size={16} aria-hidden="true" /> Read the code, tests and implementation report on GitHub
        </a>
      </div>
    </section>
  )
}

function Status() {
  const built = [
    [LockKeyhole, 'Secured database with role- and site-based access'],
    [ShieldCheck, 'Signed-in workflow: setup, shipments, receipts, decisions, open cases'],
    [Languages, 'Public bilingual demo with a simulated connection'],
  ]
  const next = [
    [WifiOff, 'Offline capture that survives closing the app, for counting without signal'],
    [Languages, 'Arabic across the signed-in app'],
    [UserCheck, 'Testing with receiving officers and warehouse staff'],
  ]
  const list = (items, tone) => (
    <ul className="mt-4 space-y-3">
      {items.map(([Icon, text]) => (
        <li key={text} className="flex items-start gap-3 text-sm">
          <Icon size={18} className={`mt-0.5 shrink-0 ${tone}`} aria-hidden="true" /> {text}
        </li>
      ))}
    </ul>
  )
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
      <h2 className="text-3xl font-bold">Where it stands</h2>
      <p className="mt-3 max-w-2xl text-muted">
        AidOps is a working prototype. It hasn't been used with real operational data, and it won't be until offline capture and field testing are done.
      </p>
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-line bg-white p-6"><h3 className="font-bold">Built and tested</h3>{list(built, 'text-ack')}</div>
        <div className="rounded-2xl border border-line bg-white p-6"><h3 className="font-bold">Next</h3>{list(next, 'text-hold')}</div>
      </div>
    </section>
  )
}

function About() {
  return (
    <section className="border-t border-line bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-8 sm:py-20 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <h2 className="text-3xl font-bold">Who built it</h2>
          <p className="mt-4 max-w-2xl leading-relaxed text-muted">
            <strong className="text-ink">Abdallah Shalat</strong>, MSc Global Supply Chains and Logistics Management at the University of Sussex,
            with a degree in Computer Science and several years of web development. AidOps draws on his research into last-mile food
            distribution under extreme access constraints, and on conversations with humanitarian logistics staff about where their
            tools break down.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/demo" className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-action px-5 font-semibold text-white hover:bg-action-hover">
            Try the demo <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <a href={GITHUB} className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-line px-5 font-semibold text-ink hover:border-muted/40">
            <GitBranch size={16} aria-hidden="true" /> GitHub
          </a>
        </div>
      </div>
    </section>
  )
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <Nav />
      <main>
        <Hero />
        <Problem />
        <HowItWorks />
        <Decisions />
        <Evidence />
        <Status />
        <About />
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted sm:px-8">
          <span>AidOps · working prototype · the demo uses fictional data only</span>
          <span className="flex gap-4">
            <Link to="/demo" className="hover:text-ink">Demo</Link>
            <Link to="/login" className="hover:text-ink">Sign in</Link>
            <a href={GITHUB} className="hover:text-ink">GitHub</a>
          </span>
        </div>
      </footer>
    </div>
  )
}
