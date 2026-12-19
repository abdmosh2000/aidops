import { useState, useMemo, useRef } from 'react'
import './demo.css'
import { SCENARIO, translator, formatTime } from './scenario.js'
import {
  createTransfer, dispatch, queueReceipt, acknowledge, reject, reset as resetTransfer,
  validateReceipt, accountedTotal,
} from '../domain/transfer.js'
import {
  shares, timeliness, usableAcrossFacilities,
  operationalReport, externalReport,
} from '../domain/metrics.js'

// Parse a count input: blank or non-numeric -> NaN so validation rejects it.
function parseCount(raw) {
  const s = String(raw).trim()
  if (s === '') return NaN
  return Number(s)
}

function Bidi({ children }) { return <bdi dir="ltr">{children}</bdi> }

export default function DemoPage() {
  const [lang, setLang] = useState('en')
  const [state, setState] = useState(() => dispatch(createTransfer(), SCENARIO.fixture.dispatchedAt))
  const [online, setOnline] = useState(true)
  const [failNext, setFailNext] = useState(false)
  const [form, setForm] = useState({ accepted: String(SCENARIO.prefill.accepted), held: String(SCENARIO.prefill.held) })
  const [uploadState, setUploadState] = useState('none') // none | queued | sending | failed | confirmed
  const [errors, setErrors] = useState([])
  const [live, setLive] = useState('')

  const t = useMemo(() => translator(lang), [lang])
  const dir = lang === 'ar' ? 'rtl' : 'ltr'
  const opId = SCENARIO.receiptOperationId

  const sh = shares(state)
  const time = timeliness(state)
  const opReport = operationalReport(state)
  const extReport = externalReport(state)

  function announce(key) { setLive(t(key)) }

  function onSave() {
    const accepted = parseCount(form.accepted)
    const held = parseCount(form.held)
    const problems = validateReceipt(state, { accepted, held })
    if (problems.length) { setErrors(problems); return }
    setErrors([])
    setState((s) => queueReceipt(s, { accepted, held, id: opId, occurredAt: SCENARIO.occurredAt }))
    setUploadState('queued')
    announce('savedOnDevice')
  }

  function onSend() {
    if (uploadState !== 'queued' && uploadState !== 'failed') return
    if (!online) { announce('offline'); return }
    setUploadState('sending')
    announce('sending')
    // Simulate a round-trip. Kept short; honours reduced motion by being trivial.
    setTimeout(() => {
      if (failNext) {
        setFailNext(false)
        setUploadState('failed')
        announce('failed')
        return
      }
      setState((s) => acknowledge(s, opId, SCENARIO.acknowledgedAt))
      setUploadState('confirmed')
      announce('confirmed')
    }, 150)
  }

  function onReplay() {
    // Acknowledging the same operation again must not double-credit.
    setState((s) => acknowledge(s, opId, SCENARIO.acknowledgedAt))
    announce('confirmed')
  }

  function onDiscard() {
    setState((s) => reject(s, opId, 'operator discarded'))
    setUploadState('none')
  }

  function onReset() {
    setState(dispatch(resetTransfer(), SCENARIO.fixture.dispatchedAt))
    setForm({ accepted: String(SCENARIO.prefill.accepted), held: String(SCENARIO.prefill.held) })
    setUploadState('none')
    setErrors([])
    setLive('')
  }

  const [reportView, setReportView] = useState('operational')
  const printRef = useRef(null)

  const b = state.balances
  const ledgerRows = [
    { key: 'storeUsable', val: b.store, cls: '' },
    { key: 'inTransit', val: b.inTransit, cls: b.inTransit ? 'transit' : '' },
    { key: 'clinicUsable', val: b.clinic, cls: '' },
    { key: 'held', val: b.held, cls: b.held ? 'hold' : '' },
    { key: 'stillUnconfirmed', val: b.unconfirmed, cls: b.unconfirmed ? 'disc' : '' },
  ]
  if (b.loss) ledgerRows.push({ key: 'held', val: b.loss, cls: 'disc', labelOverride: lang === 'ar' ? 'خسارة موثّقة' : 'Documented loss' })

  return (
    <div className="aidops-demo" dir={dir} lang={lang}>
      <div className="shell">
        <aside className="rail">
          <div className="brand"><span className="dot">▤</span> {t('appName')}</div>
          <span className="badge">{t('simulationBadge')}</span>
          <p className="rail-note">{t('tagline')}</p>
        </aside>

        <main className="main">
          <div className="topbar">
            <div>
              <h1>{t('receiveShipment')} · <span className="mono"><Bidi>{state.reference}</Bidi></span></h1>
              <p className="q">{t('question')}</p>
              <span className="chip device mobile-badge">{t('simulationBadge')}</span>
            </div>
            <div className="controls no-print">
              <button className="pill" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} aria-label={t('language')}>{t('language')}</button>
              <button className="pill ghost" onClick={onReset}>{t('reset')}</button>
            </div>
          </div>

          <div className="stack">
            {/* Transfer strip */}
            <div className="card">
              <div className="strip">
                <div className="node">
                  <div className="label">{t('origin')}</div>
                  <div className="name">{state.origin}</div>
                  <div className="qty num">{b.store}</div>
                </div>
                <div className="arrow" aria-hidden="true">→</div>
                <div className="node">
                  <div className="label">{t('inTransit')}</div>
                  <div className="name"><span className="mono"><Bidi>{state.sku}</Bidi></span></div>
                  <div className="qty num">{b.inTransit}</div>
                </div>
                <div className="arrow" aria-hidden="true">→</div>
                <div className="node">
                  <div className="label">{t('destination')}</div>
                  <div className="name">{state.destination}</div>
                  <div className="qty num">{b.clinic}</div>
                </div>
              </div>
            </div>

            <div className="grid">
              {/* Left column: receipt + queue */}
              <div className="stack">
                <div className="card receipt-card no-print">
                  <h2>{t('receiveShipment')}</h2>
                  {uploadState === 'none' && (
                    <>
                      <p className="hint muted" style={{ marginTop: 0 }}>{t('prefillNote')}</p>
                      {errors.length > 0 && (
                        <div className="errors" role="alert">
                          {errors.map((e, i) => <div key={i}>{e}</div>)}
                        </div>
                      )}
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
                      <div className="actions">
                        <button className="primary" onClick={onSave}>{t('saveOnDevice')}</button>
                      </div>
                    </>
                  )}

                  {uploadState !== 'none' && (
                    <div className="stack">
                      <div className="qitem">
                        <span>
                          {uploadState === 'queued' && <span className="chip device">{t('savedOnDevice')}</span>}
                          {uploadState === 'sending' && <span className="chip transit">{t('sending')}</span>}
                          {uploadState === 'failed' && <span className="chip disc">{t('failed')}</span>}
                          {uploadState === 'confirmed' && <span className="chip ack">{t('confirmed')}</span>}
                        </span>
                        <span className="muted num">
                          {t('acceptedForUse')} {form.accepted} · {t('damagedOnHold')} {form.held}
                        </span>
                      </div>
                      <div className="actions">
                        {(uploadState === 'queued') && <button className="primary" onClick={onSend} disabled={!online}>{t('sendToServer')}</button>}
                        {uploadState === 'failed' && <button className="primary" onClick={onSend}>{t('retryUpload')}</button>}
                        {uploadState === 'confirmed' && <button className="ghost" onClick={onReplay}>{t('replayAck')}</button>}
                        {(uploadState === 'queued' || uploadState === 'failed') && <button className="ghost" onClick={onDiscard}>{t('reviewDifference')}</button>}
                      </div>
                      {!online && uploadState === 'queued' && (
                        <p className="hint muted">{t('savedOnDevice')} — {t('offline')}</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Connection simulator */}
                <div className="card connection-card no-print">
                  <h2>{t('connection')}</h2>
                  <div className="controls">
                    <button className="pill" aria-pressed={online} onClick={() => setOnline(true)}>{t('online')}</button>
                    <button className="pill" aria-pressed={!online} onClick={() => setOnline(false)}>{t('offline')}</button>
                    <button className="pill" aria-pressed={failNext} onClick={() => setFailNext(!failNext)}>{t('failNext')}</button>
                  </div>
                </div>
              </div>

              {/* Right column: ledger + timeline */}
              <div className="stack">
                <div className="card" ref={printRef}>
                  <h2>{t('stockLedger')}</h2>
                  <table className="ledger">
                    <tbody>
                      {ledgerRows.map((r, i) => (
                        <tr key={i}>
                          <td>
                            {r.labelOverride || t(r.key)}
                            {r.cls && <> <span className={`chip ${r.cls}`} aria-hidden="true">●</span></>}
                          </td>
                          <td className="n num">{r.val}</td>
                        </tr>
                      ))}
                      <tr className="total">
                        <td>{t('accountedTotal')}</td>
                        <td className="n num">{accountedTotal(state)}</td>
                      </tr>
                    </tbody>
                  </table>
                  <div className="kv" style={{ marginTop: 10 }}>
                    <span className="muted">{t('usableAcross')}</span>
                    <span className="num">{usableAcrossFacilities(state)}</span>
                  </div>
                  {sh && (
                    <>
                      <div className="kv"><span className="muted">{t('usableShare')}</span>
                        <span className="num"><Bidi>{sh.usable.numerator}/{sh.usable.denominator}</Bidi> · {sh.usable.percent}%</span></div>
                      <div className="kv"><span className="muted">{t('physicalShare')}</span>
                        <span className="num"><Bidi>{sh.physical.numerator}/{sh.physical.denominator}</Bidi> · {sh.physical.percent}%</span></div>
                    </>
                  )}
                  {time && (
                    <>
                      <div className="kv"><span className="muted">{t('countTime')}</span><span className="mono"><Bidi>{formatTime(SCENARIO.occurredAt)}</Bidi></span></div>
                      <div className="kv"><span className="muted">{t('serverTime')}</span><span className="mono"><Bidi>{formatTime(SCENARIO.acknowledgedAt)}</Bidi></span></div>
                      <div className="kv"><span className="muted">{t('uploadDelay')}</span><span className="num">{time.ackDelayMinutes} {t('minutes')}</span></div>
                      <div className="kv"><span className="muted">{time.label}</span><span className={`chip ${time.complete ? 'ack' : 'disc'}`}>{time.complete ? '✓' : '!'}</span></div>
                    </>
                  )}
                </div>

                <div className="card">
                  <h2>{t('timeline')}</h2>
                  <ul className="events">
                    {state.timeline.map((e, i) => (
                      <li key={i}>
                        <span className="when mono"><Bidi>{formatTime(e.at)}</Bidi></span>
                        <span>{describeEvent(e, lang)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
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
                  <button className="pill ghost" onClick={() => window.print()}>{t('printReport')}</button>
                </div>
              </div>

              <div style={{ marginTop: 14 }}>
                {reportView === 'operational' ? (
                  <>
                    <div className="kv"><span className="muted">{t('acceptedForUse')}</span><span className="num">{opReport.accepted ?? '—'}</span></div>
                    <div className="kv"><span className="muted">{t('damagedOnHold')}</span><span className="num">{opReport.held ?? '—'}</span></div>
                    <div className="kv"><span className="muted">{t('stillUnconfirmed')}</span><span className="num">{opReport.unconfirmed}</span></div>
                    <div className="kv"><span className="muted">{t('clinicUsable')}</span><span className="num">{opReport.usableAtDestination}</span></div>
                  </>
                ) : (
                  <>
                    <div className="kv"><span className="muted">{t('deliveredUsable')}</span>
                      <span className="num">{extReport.deliveredUsable ?? t('notAcknowledged')}</span></div>
                    <div className="kv"><span className="muted">{t('serverTime')}</span>
                      <span className="mono"><Bidi>{formatTime(extReport.confirmedAt)}</Bidi></span></div>
                    <p className="hint muted" style={{ marginTop: 8 }}>
                      {lang === 'ar'
                        ? 'لا يتضمّن التقرير الخارجي الكميات المحتجزة أو غير المؤكّدة أو التفاصيل الداخلية.'
                        : 'The external view excludes held, unconfirmed and internal details.'}
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>

          <p aria-live="polite" className="muted" style={{ position: 'absolute', left: '-9999px' }}>{live}</p>
        </main>
      </div>
    </div>
  )
}

function describeEvent(e, lang) {
  const ar = lang === 'ar'
  switch (e.type) {
    case 'created': return ar ? 'أُنشئت الشحنة' : 'Transfer created'
    case 'dispatched': return ar ? `أُرسلت ${e.quantity} عدّة` : `Dispatched ${e.quantity} kits`
    case 'receipt-queued': return ar ? 'حُفظ الاستلام على الجهاز' : 'Receipt saved on device'
    case 'receipt-acknowledged': return ar
      ? `تأكيد: ${e.accepted} صالح، ${e.held} تالف، ${e.unconfirmed} غير مؤكّد`
      : `Acknowledged: ${e.accepted} usable, ${e.held} held, ${e.unconfirmed} unconfirmed`
    case 'receipt-rejected': return ar ? 'أُلغي الاستلام' : 'Receipt discarded'
    case 'resolved': return ar ? `سُوّي الفرق (${e.quantity})` : `Difference resolved (${e.quantity})`
    default: return e.type
  }
}
