import { useState, useMemo } from 'react'
import './demo.css'
import Logo from '../components/Logo'
import { SCENARIO, translator, codeMessage, formatTime } from './scenario.js'
import { metrics, tryPost } from '../domain/transfer.js'
import { createDemoAdapter } from '../data/demoAdapter.js'
import {
  kpis, timing, onTimeInFull, handover, operationalReport, externalReport,
  usableByDeadline, usableFromTransfer,
} from '../domain/metrics.js'
import { pickFEFO } from '../domain/picking.js'
import { reorderPlan } from '../domain/replenishment.js'
import { parseCount } from '../domain/quantity.js'

function Bidi({ children }) { return <bdi dir="ltr">{children}</bdi> }

export default function DemoPage() {
  const [lang, setLang] = useState('en')
  const [adapter] = useState(() => createDemoAdapter())
  const [state, setState] = useState(() => adapter.snapshot())
  const [firstCount, setFirstCount] = useState(null)
  const [online, setOnline] = useState(true)
  const [failNext, setFailNext] = useState(false)
  const [form, setForm] = useState({ accepted: String(SCENARIO.prefill.accepted), held: String(SCENARIO.prefill.held) })
  const [uploadState, setUploadState] = useState('none') // none|queued|sending|failed|confirmed
  const [errors, setErrors] = useState([])
  const [live, setLive] = useState('')
  const [reportView, setReportView] = useState('operational')
  const [holdTen, setHoldTen] = useState(false)
  // A decision being previewed before confirmation: { kind, accepted, held, quantity }
  const [pending, setPending] = useState(null)

  const t = useMemo(() => translator(lang), [lang])
  const dir = lang === 'ar' ? 'rtl' : 'ltr'
  const reasons = SCENARIO.reasons[lang]

  const m = metrics(state)
  const k = kpis(state)
  const time = timing(SCENARIO)
  const otif = onTimeInFull(state, time)
  const opReport = operationalReport(state)
  const extReport = externalReport(state)

  function announce(msg) { setLive(msg) }
  function submit(cmd) {
    const r = adapter.submit(cmd)
    if (r.ok) { setState(r.state); setErrors([]) } else { setErrors([codeMessage(r.code, lang)]) }
    return r
  }

  const firstReceiptCmd = () => ({
    id: SCENARIO.firstReceiptId, version: 1, type: 'receive', at: SCENARIO.times.firstReceipt,
    accepted: parseCount(form.accepted), held: parseCount(form.held),
  })

  function onDispatch() {
    submit({ id: 'dispatch-1', version: 0, type: 'dispatch', at: SCENARIO.times.dispatch })
  }
  function onSave() {
    const probe = tryPost(state, firstReceiptCmd())
    if (!probe.ok) { setErrors([codeMessage(probe.code, lang)]); return }
    setErrors([]); setUploadState('queued'); announce(t('savedOnDevice'))
  }
  function onSend() {
    if (!online) { announce(t('offline')); return }
    setUploadState('sending'); announce(t('sending'))
    setTimeout(() => {
      if (failNext) { setFailNext(false); setUploadState('failed'); announce(t('failed')); return }
      const r = submit(firstReceiptCmd())
      if (r.ok) { setFirstCount(r.state); setUploadState('confirmed'); announce(t('confirmed')) }
      else setUploadState('failed')
    }, 150)
  }
  function onReplay() {
    const r = submit(firstReceiptCmd()) // idempotent by id — no second credit
    if (r.ok) announce(t('confirmed'))
  }
  // Open a decision for preview. Later receipts take explicit accepted/held
  // counts; quantity decisions default to the full open amount but are editable.
  function onDecision(kind) {
    setErrors([])
    if (kind === 'receiveLater') setPending({ kind, accepted: String(state.outstanding), held: '0' })
    else if (kind === 'shortage') setPending({ kind, quantity: String(state.outstanding) })
    else setPending({ kind, quantity: String(state.held) })
  }
  function decisionCommand(p) {
    const v = state.version
    const n = state.events.length
    if (p.kind === 'receiveLater') {
      return { id: `receive-${n}`, version: v, type: 'receive', at: '17:00', accepted: parseCount(p.accepted), held: parseCount(p.held) }
    }
    const type = p.kind === 'shortage' ? 'shortage' : p.kind
    return { id: `${type}-${n}`, version: v, type, at: p.kind === 'shortage' ? SCENARIO.times.decision : '17:30', quantity: parseCount(p.quantity), reason: reasons[type] }
  }
  function onConfirmDecision() {
    const r = submit(decisionCommand(pending))
    if (r.ok) { setPending(null); announce(t('reasonRecorded')) }
  }
  const preview = pending ? tryPost(state, decisionCommand(pending)) : null

  function onReset() {
    adapter.reset(); setState(adapter.snapshot()); setFirstCount(null); setPending(null)
    setForm({ accepted: String(SCENARIO.prefill.accepted), held: String(SCENARIO.prefill.held) })
    setUploadState('none'); setErrors([]); setLive(''); setFailNext(false); setOnline(true)
  }

  const dispatched = state.version > 0
  const received = state.receipts > 0
  const hv = handover(firstCount, state)

  // FEFO illustration (H07)
  const fefo = pickFEFO(SCENARIO.fefoRequest, [
    { id: 'LOT-24A', quantity: 50, held: holdTen ? 10 : 0, expiry: 1, receivedAt: 1 },
    { id: 'LOT-24B', quantity: 30, held: 0, expiry: 2, receivedAt: 2 },
  ], { asOf: 0, requireExpiry: false })

  // Reorder illustration (H08)
  const rp = reorderPlan(SCENARIO.reorder)

  const ledgerRows = [
    { label: t('store'), val: state.store },
    { label: t('inTransit'), val: state.transit, cls: state.transit ? 'transit' : '' },
    { label: t('clinic'), val: state.clinic },
    { label: t('heldLabel'), val: state.held, cls: state.held ? 'hold' : '' },
    { label: t('stillUnconfirmed'), val: state.outstanding, cls: state.outstanding ? 'disc' : '' },
    { label: t('approvedShortage'), val: state.shortage, cls: state.shortage ? 'disc' : '' },
    { label: t('disposed'), val: state.disposed, cls: state.disposed ? 'disc' : '' },
  ]

  return (
    <div className="aidops-demo" dir={dir} lang={lang}>
      <div className="shell">
        <aside className="rail">
          <a href="/" className="brand" aria-label="AidOps home"><Logo tone="light" className="brand-logo" /></a>
          <span className="badge">{t('simulationBadge')}</span>
          <p className="rail-note">{t('tagline')}</p>
        </aside>

        <main className="main">
          <div className="topbar">
            <div>
              <h1>{t('receiveShipment')} · <span className="mono"><Bidi>{SCENARIO.reference}</Bidi></span></h1>
              <p className="q">{t('question')}</p>
              <span className="chip device mobile-badge">{t('simulationBadge')}</span>
            </div>
            <div className="controls no-print">
              <button className="pill" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}>{t('language')}</button>
              <button className="pill ghost" onClick={onReset}>{t('reset')}</button>
            </div>
          </div>

          <div className="stack">
            {/* Transfer strip */}
            <div className="card">
              <div className="strip">
                <div className="node">
                  <div className="label">{t('origin')}</div>
                  <div className="name">{SCENARIO.origin}</div>
                  <div className="qty num">{state.store}</div>
                </div>
                <div className="arrow" aria-hidden="true">→</div>
                <div className="node">
                  <div className="label">{t('inTransit')}</div>
                  <div className="name mono"><Bidi>{SCENARIO.sku}</Bidi></div>
                  <div className="qty num">{state.transit}</div>
                </div>
                <div className="arrow" aria-hidden="true">→</div>
                <div className="node">
                  <div className="label">{t('destination')}</div>
                  <div className="name">{SCENARIO.destination}</div>
                  <div className="qty num">{state.clinic}</div>
                </div>
              </div>
              {!dispatched && (
                <div className="actions" style={{ marginTop: 14 }}>
                  <button className="primary" onClick={onDispatch}>{t('dispatch')}</button>
                </div>
              )}
            </div>

            <div className="grid">
              {/* Left: receive / decisions + connection */}
              <div className="stack">
                {dispatched && (
                  <div className="card receipt-card no-print">
                    <h2>{t('receiveShipment')}</h2>
                    {errors.length > 0 && <div className="errors" role="alert">{errors.map((e, i) => <div key={i}>{e}</div>)}</div>}

                    {!received && uploadState === 'none' && (
                      <>
                        <p className="hint muted" style={{ marginTop: 0 }}>{t('prefillNote')}</p>
                        <div className="row2">
                          <div className="field">
                            <label htmlFor="accepted">{t('acceptedForUse')}</label>
                            <input id="accepted" className="num" inputMode="numeric" value={form.accepted}
                              onChange={(e) => setForm({ ...form, accepted: e.target.value })} />
                          </div>
                          <div className="field">
                            <label htmlFor="held">{t('damagedOnHold')}</label>
                            <input id="held" className="num" inputMode="numeric" value={form.held}
                              onChange={(e) => setForm({ ...form, held: e.target.value })} />
                          </div>
                        </div>
                        <div className="actions"><button className="primary" onClick={onSave}>{t('saveOnDevice')}</button></div>
                      </>
                    )}

                    {!received && uploadState !== 'none' && (
                      <div className="stack">
                        <div className="qitem">
                          {uploadState === 'queued' && <span className="chip device">{t('savedOnDevice')}</span>}
                          {uploadState === 'sending' && <span className="chip transit">{t('sending')}</span>}
                          {uploadState === 'failed' && <span className="chip disc">{t('failed')}</span>}
                          <span className="muted num">{t('acceptedForUse')} {form.accepted} · {t('damagedOnHold')} {form.held}</span>
                        </div>
                        <div className="actions">
                          {uploadState === 'queued' && <button className="primary" onClick={onSend} disabled={!online}>{t('sendToServer')}</button>}
                          {uploadState === 'failed' && <button className="primary" onClick={onSend}>{t('retryUpload')}</button>}
                        </div>
                        {!online && <p className="hint muted">{t('savedOnDevice')} — {t('offline')}</p>}
                      </div>
                    )}

                    {received && (
                      <div className="stack">
                        <div className="qitem"><span className="chip ack">{t('confirmed')}</span>
                          <span className="muted num">{t('acceptedForUse')} {state.accepted} · {t('damagedOnHold')} {state.damaged}</span></div>
                        <div className="actions"><button className="ghost" onClick={onReplay}>{t('replayAck')}</button></div>
                      </div>
                    )}
                  </div>
                )}

                {/* Open decisions */}
                {received && (
                  <div className="card">
                    <h2>{t('decisions')}</h2>
                    {m.openCases === 0 && <p className="muted">{t('noOpenDecisions')}</p>}
                    {state.outstanding > 0 && (
                      <div className="decision">
                        <div className="decision-head"><span className="chip disc">{t('outstandingCase')}</span><span className="num">{state.outstanding}</span></div>
                        <div className="actions">
                          <button onClick={() => onDecision('receiveLater')}>{t('receiveLater')}</button>
                          <button onClick={() => onDecision('shortage')}>{t('approveShortage')}</button>
                        </div>
                      </div>
                    )}
                    {state.held > 0 && (
                      <div className="decision">
                        <div className="decision-head"><span className="chip hold">{t('heldCase')}</span><span className="num">{state.held}</span></div>
                        <div className="actions">
                          <button onClick={() => onDecision('release')}>{t('release')}</button>
                          <button onClick={() => onDecision('dispose')}>{t('dispose')}</button>
                        </div>
                      </div>
                    )}
                    {pending && (
                      <div className="preview" role="region" aria-label={t('previewTitle')}>
                        <div className="panel-h">{t('previewTitle')} · {t(pending.kind === 'receiveLater' ? 'receiveLater' : pending.kind === 'shortage' ? 'approveShortage' : pending.kind)}</div>
                        {pending.kind === 'receiveLater' ? (
                          <div className="row2">
                            <div className="field">
                              <label htmlFor="later-accepted">{t('acceptedForUse')}</label>
                              <input id="later-accepted" className="num" inputMode="numeric" value={pending.accepted}
                                onChange={(e) => setPending({ ...pending, accepted: e.target.value })} />
                            </div>
                            <div className="field">
                              <label htmlFor="later-held">{t('damagedOnHold')}</label>
                              <input id="later-held" className="num" inputMode="numeric" value={pending.held}
                                onChange={(e) => setPending({ ...pending, held: e.target.value })} />
                            </div>
                          </div>
                        ) : (
                          <div className="field">
                            <label htmlFor="decision-qty">{t('quantity')}</label>
                            <input id="decision-qty" className="num" inputMode="numeric" value={pending.quantity}
                              onChange={(e) => setPending({ ...pending, quantity: e.target.value })} />
                            <span className="hint">{t('reason')}: {reasons[pending.kind === 'shortage' ? 'shortage' : pending.kind]}</span>
                          </div>
                        )}
                        {preview && preview.ok ? (
                          <table className="ledger">
                            <thead><tr><th></th><th className="n">{t('before')}</th><th className="n">{t('after')}</th></tr></thead>
                            <tbody>
                              {[['clinic', 'clinic'], ['heldLabel', 'held'], ['stillUnconfirmed', 'outstanding'], ['approvedShortage', 'shortage'], ['disposed', 'disposed']].map(([label, key]) => (
                                <tr key={key} className={state[key] !== preview.state[key] ? 'changed' : ''}>
                                  <td>{t(label)}</td><td className="n num">{state[key]}</td><td className="n num">{preview.state[key]}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                          <div className="errors" role="alert">{codeMessage(preview?.code, lang)}</div>
                        )}
                        <div className="actions">
                          <button className="primary" onClick={onConfirmDecision} disabled={!preview?.ok}>{t('confirmDecision')}</button>
                          <button className="ghost" onClick={() => setPending(null)}>{t('cancel')}</button>
                        </div>
                      </div>
                    )}
                    {(state.shortage > 0 || state.disposed > 0 || state.released > 0) && (
                      <p className="hint muted">{t('reasonRecorded')}: {state.released > 0 && `${t('released')} ${state.released} `}{state.disposed > 0 && `· ${t('disposed')} ${state.disposed} `}{state.shortage > 0 && `· ${t('approvedShortage')} ${state.shortage}`}</p>
                    )}
                    <p className="hint muted">{t('simApproval')}</p>
                  </div>
                )}

                <div className="card connection-card no-print">
                  <h2>{t('connection')}</h2>
                  <div className="controls">
                    <button className="pill" aria-pressed={online} onClick={() => setOnline(true)}>{t('online')}</button>
                    <button className="pill" aria-pressed={!online} onClick={() => setOnline(false)}>{t('offline')}</button>
                    <button className="pill" aria-pressed={failNext} onClick={() => setFailNext(!failNext)}>{t('failNext')}</button>
                  </div>
                </div>
              </div>

              {/* Right: ledger + KPIs */}
              <div className="stack">
                <div className="card">
                  <h2>{t('stockLedger')}</h2>
                  <table className="ledger">
                    <tbody>
                      {ledgerRows.map((r, i) => (
                        <tr key={i}><td>{r.label}{r.cls && <> <span className={`chip ${r.cls}`} aria-hidden="true">●</span></>}</td><td className="n num">{r.val}</td></tr>
                      ))}
                      <tr className="total"><td>{t('accounted')}</td><td className="n num">{m.accounted}</td></tr>
                    </tbody>
                  </table>
                </div>

                <div className="card">
                  <h2>{t('kpis')}</h2>
                  {!received ? <p className="muted">{t('nothingYet')}</p> : (
                    <>
                      <Kpi label={t('acceptedShare')} v={k.acceptedShare} />
                      <Kpi label={t('physicalShare')} v={k.physicalShare} />
                      <Kpi label={t('damageShare')} v={k.damageShare} />
                      <Kpi label={t('unconfirmedShare')} v={k.unconfirmedShare} />
                      <div className="kv"><span className="muted">{t('usableClinic')}</span><span className="num">{k.usableAtClinic}</span></div>
                      <div className="kv"><span className="muted">{t('usableAcross')}</span><span className="num">{k.usableAcrossSites}</span></div>
                      <div className="kv"><span className="muted">{t('openCases')}</span><span className="num">{k.openCases}</span></div>
                      <div className="kv"><span className="muted">{t('countTime')} / {t('dueTime')}</span><span className="mono"><Bidi>{formatTime(SCENARIO.occurredAt)} / {formatTime(SCENARIO.dueAt)}</Bidi></span></div>
                      <div className="kv"><span className="muted">{time.earlyMinutes} {t('minutes')} {t('early')} · {t('syncDelay')}</span><span className="num">{time.syncDelayMinutes} {t('minutes')}</span></div>
                      <div className="kv"><span className="muted">{t('usableByDeadline')}</span><span className="num"><Bidi>{usableByDeadline(state, SCENARIO.dueAt)}/120</Bidi> · {t('fromTransfer')} {usableFromTransfer(state)}</span></div>
                      <div className="kv"><span className="muted">{t('otif')}</span><span className={`chip ${otif === true ? 'ack' : otif === false ? 'disc' : 'device'}`}>{otif === true ? t('yes') : otif === false ? t('no') : t('unknown')}</span></div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Shift handover */}
            <div className="card">
              <h2>{t('handover')}</h2>
              {!firstCount ? <p className="muted">{t('nothingYet')}</p> : (
                <div className="grid3">
                  <div className="panel">
                    <div className="panel-h">{t('atFirstCount')}</div>
                    <div className="kv"><span className="muted">{t('acceptedForUse')}</span><span className="num">{hv.atFirstCount.accepted}</span></div>
                    <div className="kv"><span className="muted">{t('heldLabel')}</span><span className="num">{hv.atFirstCount.held}</span></div>
                    <div className="kv"><span className="muted">{t('stillUnconfirmed')}</span><span className="num">{hv.atFirstCount.outstanding}</span></div>
                  </div>
                  <div className="panel">
                    <div className="panel-h">{t('currentCustody')}</div>
                    <div className="kv"><span className="muted">{t('clinic')}</span><span className="num">{hv.currentCustody.clinicUsable}</span></div>
                    <div className="kv"><span className="muted">{t('heldLabel')}</span><span className="num">{hv.currentCustody.held}</span></div>
                    <div className="kv"><span className="muted">{t('stillUnconfirmed')}</span><span className="num">{hv.currentCustody.outstanding}</span></div>
                    <div className="kv"><span className="muted">{t('approvedShortage')} / {t('disposed')}</span><span className="num">{hv.currentCustody.shortage} / {hv.currentCustody.disposed}</span></div>
                  </div>
                  <div className="panel">
                    <div className="panel-h">{t('whatChanged')}</div>
                    <div className="kv"><span className="muted">{t('clinic')}</span><span className="num"><Bidi>{hv.whatChanged.clinicUsable[0]} → {hv.whatChanged.clinicUsable[1]}</Bidi></span></div>
                    <div className="kv"><span className="muted">{t('heldLabel')}</span><span className="num"><Bidi>{hv.whatChanged.held[0]} → {hv.whatChanged.held[1]}</Bidi></span></div>
                    <div className="kv"><span className="muted">{t('stillUnconfirmed')}</span><span className="num"><Bidi>{hv.whatChanged.outstanding[0]} → {hv.whatChanged.outstanding[1]}</Bidi></span></div>
                  </div>
                </div>
              )}
            </div>

            {/* FEFO + reorder */}
            <div className="grid">
              <div className="card">
                <h2>{t('fefo')}</h2>
                <p className="muted" style={{ marginTop: 0 }}>{t('fefoAsk')}</p>
                <div className="controls no-print"><button className="pill" aria-pressed={holdTen} onClick={() => setHoldTen(!holdTen)}>{t('holdTen')}</button></div>
                <table className="ledger" style={{ marginTop: 12 }}>
                  <tbody>
                    {SCENARIO.fefoLots.map((lot) => {
                      const pick = fefo.picks.find((p) => p.lotId === lot.id)
                      return (
                        <tr key={lot.id}>
                          <td><span className="mono"><Bidi>{lot.id}</Bidi></span> <span className="muted">· {lot.expiryLabel}</span></td>
                          <td className="n num">{pick ? pick.quantity : 0}</td>
                        </tr>
                      )
                    })}
                    {fefo.shortage > 0 && <tr><td className="disc">{t('shortageLabel')}</td><td className="n num">{fefo.shortage}</td></tr>}
                  </tbody>
                </table>
              </div>

              <div className="card">
                <h2>{t('reorderTitle')}</h2>
                <div className="kv"><span className="muted">{t('reorderPoint')}</span><span className="num">{rp.reorderPoint}</span></div>
                <div className="kv"><span className="muted">{t('daysCover')}</span><span className="num">{rp.daysOfCover}</span></div>
                <p className="hint muted">{t('reorderFormula')}</p>
              </div>
            </div>

            {/* Report */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0 }}>{t('report')}</h2>
                <div className="controls no-print">
                  <div className="seg" role="group" aria-label={t('report')}>
                    <button aria-pressed={reportView === 'operational'} onClick={() => setReportView('operational')}>{t('operationalView')}</button>
                    <button aria-pressed={reportView === 'external'} onClick={() => setReportView('external')}>{t('externalView')}</button>
                  </div>
                  <button className="pill ghost" onClick={() => window.print()} disabled={!received}
                    title={received ? undefined : t('notAcknowledged')}>{t('printReport')}</button>
                </div>
              </div>
              <div style={{ marginTop: 14 }}>
                {reportView === 'operational' ? (
                  <>
                    <div className="kv"><span className="muted">{t('acceptedForUse')}</span><span className="num">{opReport.accepted ?? '—'}</span></div>
                    <div className="kv"><span className="muted">{t('heldLabel')} / {t('released')} / {t('disposed')}</span><span className="num">{opReport.held} / {opReport.released} / {opReport.disposed}</span></div>
                    <div className="kv"><span className="muted">{t('stillUnconfirmed')} / {t('approvedShortage')}</span><span className="num">{opReport.outstanding} / {opReport.shortage}</span></div>
                    <div className="kv"><span className="muted">{t('usableClinic')}</span><span className="num">{opReport.clinicUsable}</span></div>
                  </>
                ) : (
                  <>
                    <div className="kv"><span className="muted">{t('deliveredUsable')}</span><span className="num">{extReport.deliveredUsable ?? t('notAcknowledged')}</span></div>
                    <p className="hint muted" style={{ marginTop: 8 }}>{t('externalExcludes')}</p>
                  </>
                )}
              </div>
            </div>

            {/* Timeline */}
            <div className="card">
              <h2>{t('timeline')}</h2>
              <ul className="events">
                {state.events.map((e, i) => (
                  <li key={i}><span className="when mono"><Bidi>{e.at}</Bidi></span><span>{describeEvent(e, lang)}</span></li>
                ))}
                {state.events.length === 0 && <li className="muted">{t('nothingYet')}</li>}
              </ul>
            </div>
          </div>

          {/* Approved donor summary. This is the ONLY element that prints, and it
              exists only after a confirmed receipt. It is built from the external
              projection, so restricted fields are never rendered into it. */}
          {received && (
            <section className="print-report" aria-hidden="true">
              <h1>{t('externalSummaryTitle')}</h1>
              <p className="print-scope">{t('externalScope')}</p>
              <table>
                <tbody>
                  <tr><th>{t('reference')}</th><td><Bidi>{extReport.reference}</Bidi></td></tr>
                  <tr><th>{t('product')}</th><td>{t('productGroup')}</td></tr>
                  <tr><th>{t('deliveredUsable')}</th><td><Bidi>{extReport.deliveredUsable} {t('kits')}</Bidi></td></tr>
                  <tr><th>{t('denominator')}</th><td><Bidi>120 {t('kits')}</Bidi> {t('dispatchedLabel')}</td></tr>
                  <tr><th>{t('status')}</th><td>{t('confirmedLabel')}</td></tr>
                </tbody>
              </table>
              <p className="print-caveat">{t('externalCaveat')}</p>
              <p className="print-caveat">{t('simulationBadge')}</p>
            </section>
          )}

          <p aria-live="polite" style={{ position: 'absolute', left: '-9999px' }}>{live}</p>
        </main>
      </div>
    </div>
  )
}

function Kpi({ label, v }) {
  if (!v) return null
  return (
    <div className="kv"><span className="muted">{label}</span>
      <span className="num"><bdi dir="ltr">{v.num}/{v.den}</bdi> · {v.percent}%</span></div>
  )
}

function describeEvent(e, lang) {
  const ar = lang === 'ar'
  switch (e.type) {
    case 'dispatch': return ar ? 'أُرسلت 120 عدّة' : 'Dispatched 120 kits'
    case 'receive': return ar ? `استلام: ${e.accepted} صالح، ${e.held} تالف` : `Receipt: ${e.accepted} usable, ${e.held} damaged`
    case 'shortage': return ar ? `اعتماد نقص ${e.quantity}` : `Shortage approved: ${e.quantity}`
    case 'release': return ar ? `إفراج ${e.quantity}` : `Released ${e.quantity}`
    case 'dispose': return ar ? `إتلاف ${e.quantity}` : `Disposed ${e.quantity}`
    default: return e.type
  }
}
