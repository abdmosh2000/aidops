// Fixed, fictional scenario data, bilingual strings, and error messages for the
// demo. No real inventories, sites, people or shipments. No network, no storage.

export const SCENARIO = {
  reference: 'SHP-0120',
  sku: 'KIT-HYG',
  unit: 'kit',
  lot: 'LOT-24A',
  origin: 'Central store',
  destination: 'Cedar clinic',
  prefill: { accepted: 112, held: 5 },
  firstReceiptId: 'demo-receipt-0120-1',
  occurredAt: '2026-12-19T14:10:00Z',
  acknowledgedAt: '2026-12-19T16:40:00Z',
  dueAt: '2026-12-19T14:30:00Z',
  times: { dispatch: '09:20', firstReceipt: '14:10', decision: '17:20' },
  reasons: {
    en: { release: 'Released after authorised inspection', dispose: 'Disposed after quality review', shortage: 'Approved shortage after waybill check', receive: 'Second delivery arrived' },
    ar: { release: 'أُفرج عنها بعد فحص معتمد', dispose: 'أُتلفت بعد مراجعة الجودة', shortage: 'نقص معتمد بعد مراجعة بيان الشحن', receive: 'وصلت دفعة ثانية' },
  },
  // Illustrative FEFO lots (check H07) and reorder assumptions (check H08).
  fefoLots: [
    { id: 'LOT-24A', quantity: 50, expiryLabel: '2027-02', order: 1 },
    { id: 'LOT-24B', quantity: 30, expiryLabel: '2027-05', order: 2 },
  ],
  fefoRequest: 70,
  reorder: { avgDailyIssues: 8, leadTimeDays: 10, safetyStock: 20, usable: 80 },
}

const STRINGS = {
  appName: { en: 'AidOps', ar: 'AidOps' },
  simulationBadge: { en: 'Simulation · synthetic data', ar: 'محاكاة · بيانات تجريبية' },
  tagline: { en: 'From dispatch to a verified receipt', ar: 'من الإرسال إلى استلام موثّق' },
  language: { en: 'العربية', ar: 'English' },
  reset: { en: 'Reset scenario', ar: 'إعادة ضبط' },
  question: {
    en: 'A truck left with 120 kits. How many can the clinic actually use?',
    ar: 'غادرت شاحنة بـ 120 عدّة. كم عدد العدد التي يمكن للعيادة استخدامها فعلًا؟',
  },

  connection: { en: 'Connection', ar: 'الاتصال' },
  online: { en: 'Online', ar: 'متصل' },
  offline: { en: 'Offline', ar: 'غير متصل' },
  failNext: { en: 'Fail next upload', ar: 'إفشال الرفع القادم' },

  origin: { en: 'Origin', ar: 'المصدر' },
  destination: { en: 'Destination', ar: 'الوجهة' },
  inTransit: { en: 'In transit', ar: 'قيد النقل' },
  dispatch: { en: 'Dispatch 120 kits', ar: 'إرسال 120 عدّة' },

  receiveShipment: { en: 'Receive shipment', ar: 'استلام الشحنة' },
  acceptedForUse: { en: 'Accepted for use', ar: 'صالح للاستخدام' },
  damagedOnHold: { en: 'Damaged · on hold', ar: 'تالف · قيد المراجعة' },
  stillUnconfirmed: { en: 'Still unconfirmed', ar: 'لم يتأكد استلامها بعد' },
  savedOnDevice: { en: 'Saved on this device', ar: 'تم الحفظ على هذا الجهاز' },
  retryUpload: { en: 'Retry upload', ar: 'إعادة محاولة الرفع' },
  stockLedger: { en: 'Stock ledger', ar: 'سجل المخزون' },
  saveOnDevice: { en: 'Save on this device', ar: 'حفظ على الجهاز' },
  sendToServer: { en: 'Send to server', ar: 'إرسال إلى الخادم' },
  replayAck: { en: 'Replay acknowledgement', ar: 'إعادة تأكيد الاستلام' },
  sending: { en: 'Sending…', ar: 'جارٍ الإرسال…' },
  confirmed: { en: 'Confirmed by server', ar: 'مؤكَّد من الخادم' },
  failed: { en: 'Upload failed', ar: 'فشل الرفع' },
  prefillNote: { en: 'Counts are pre-filled for the demo. A real form starts blank.', ar: 'القيم معبّأة مسبقًا للعرض. النموذج الحقيقي يبدأ فارغًا.' },

  decisions: { en: 'Open decisions', ar: 'القرارات المفتوحة' },
  outstandingCase: { en: 'Unconfirmed difference', ar: 'فرق غير مؤكّد' },
  heldCase: { en: 'Damaged on hold', ar: 'تالف قيد الاحتجاز' },
  receiveLater: { en: 'Receive the rest later', ar: 'استلام الباقي لاحقًا' },
  approveShortage: { en: 'Approve as shortage', ar: 'اعتماد كنقص' },
  release: { en: 'Release after inspection', ar: 'الإفراج بعد الفحص' },
  dispose: { en: 'Dispose', ar: 'إتلاف' },
  noOpenDecisions: { en: 'No open decisions — every kit is accounted for.', ar: 'لا قرارات مفتوحة — كل عدّة محسوبة.' },
  reasonRecorded: { en: 'Reason recorded', ar: 'السبب مسجّل' },

  handover: { en: 'Shift handover', ar: 'تسليم الوردية' },
  atFirstCount: { en: 'At first count', ar: 'عند العدّ الأول' },
  currentCustody: { en: 'Current custody', ar: 'العهدة الحالية' },
  whatChanged: { en: 'What changed', ar: 'ما الذي تغيّر' },
  nothingYet: { en: 'Confirm a receipt to begin.', ar: 'أكّد استلامًا للبدء.' },
  released: { en: 'Released', ar: 'مُفرج عنه' },
  disposed: { en: 'Disposed', ar: 'مُتلف' },
  approvedShortage: { en: 'Approved shortage', ar: 'نقص معتمد' },

  kpis: { en: 'Key figures', ar: 'المؤشرات' },
  physicalShare: { en: 'Physical receipt share', ar: 'نسبة الاستلام الفعلي' },
  acceptedShare: { en: 'Accepted at receipt', ar: 'المقبول عند الاستلام' },
  damageShare: { en: 'Damage at intake', ar: 'التلف عند الاستلام' },
  unconfirmedShare: { en: 'Unconfirmed share', ar: 'نسبة غير المؤكّد' },
  usableClinic: { en: 'Usable at clinic', ar: 'الصالح في العيادة' },
  usableAcross: { en: 'Usable across both sites', ar: 'الصالح في الموقعين' },
  openCases: { en: 'Open review cases', ar: 'حالات المراجعة المفتوحة' },
  countTime: { en: 'Counted', ar: 'وقت العدّ' },
  dueTime: { en: 'Due', ar: 'موعد الاستحقاق' },
  confirmTime: { en: 'Confirmed', ar: 'وقت التأكيد' },
  early: { en: 'early', ar: 'مبكرًا' },
  syncDelay: { en: 'Sync delay', ar: 'تأخّر المزامنة' },
  minutes: { en: 'min', ar: 'دقيقة' },
  otif: { en: 'On time and in full', ar: 'في الوقت وبالكامل' },
  yes: { en: 'Yes', ar: 'نعم' },
  no: { en: 'Not at first count', ar: 'ليس عند العدّ الأول' },

  store: { en: 'Store usable', ar: 'المخزن — صالح' },
  clinic: { en: 'Clinic usable', ar: 'العيادة — صالح' },
  heldLabel: { en: 'Held', ar: 'محتجز' },
  accounted: { en: 'Accounted total', ar: 'الإجمالي المحسوب' },

  fefo: { en: 'Expiry-aware picking (FEFO)', ar: 'سحب حسب الأقرب انتهاءً' },
  fefoAsk: { en: 'Pick 70 kits — earliest expiry first', ar: 'سحب 70 عدّة — الأقرب انتهاءً أولًا' },
  holdTen: { en: 'Hold 10 of the first lot', ar: 'احتجاز 10 من الدفعة الأولى' },
  shortageLabel: { en: 'Shortage', ar: 'نقص' },

  reorderTitle: { en: 'Reorder check', ar: 'فحص إعادة الطلب' },
  reorderPoint: { en: 'Reorder point', ar: 'نقطة إعادة الطلب' },
  daysCover: { en: 'Days of cover', ar: 'أيام التغطية' },
  reorderFormula: { en: '8/day × 10-day lead + 20 safety', ar: '٨/يوم × ١٠ أيام مهلة + ٢٠ احتياطي' },

  previewTitle: { en: 'Preview before confirming', ar: 'معاينة قبل التأكيد' },
  quantity: { en: 'Quantity', ar: 'الكمية' },
  reason: { en: 'Reason', ar: 'السبب' },
  before: { en: 'Before', ar: 'قبل' },
  after: { en: 'After', ar: 'بعد' },
  confirmDecision: { en: 'Confirm decision', ar: 'تأكيد القرار' },
  cancel: { en: 'Cancel', ar: 'إلغاء' },
  simApproval: {
    en: 'Simulation: approvals are not tied to a second user here. In the real app a different authorised person must approve shortages and disposals.',
    ar: 'محاكاة: الموافقات هنا غير مرتبطة بمستخدم ثانٍ. في التطبيق الحقيقي يجب أن يعتمد شخص مخوّل آخر النقص والإتلاف.',
  },
  usableByDeadline: { en: 'Usable by the deadline', ar: 'الصالح قبل الموعد' },
  fromTransfer: { en: 'in total from this transfer', ar: 'إجمالي هذه الشحنة' },
  unknown: { en: 'Unknown', ar: 'غير معروف' },

  externalSummaryTitle: { en: 'Delivery summary (approved fields only)', ar: 'ملخص التسليم (الحقول المعتمدة فقط)' },
  externalScope: {
    en: 'Scope: one fictional inter-facility transfer. Aggregate quantities only.',
    ar: 'النطاق: شحنة واحدة افتراضية بين منشأتين. كميات إجمالية فقط.',
  },
  reference: { en: 'Reference', ar: 'المرجع' },
  product: { en: 'Product group', ar: 'فئة المنتج' },
  productGroup: { en: 'Hygiene kits', ar: 'عدد النظافة' },
  kits: { en: 'kits', ar: 'عدّة' },
  denominator: { en: 'Denominator', ar: 'المقام' },
  dispatchedLabel: { en: 'dispatched', ar: 'مُرسلة' },
  status: { en: 'Status', ar: 'الحالة' },
  confirmedLabel: { en: 'Receipt confirmed at the facility', ar: 'تم تأكيد الاستلام في المنشأة' },
  externalCaveat: {
    en: 'Facility receipt establishes custody at the facility only. It does not show delivery to households or people reached.',
    ar: 'يُثبت الاستلام في المنشأة العهدة فيها فقط، ولا يدل على التوزيع على الأسر أو عدد المستفيدين.',
  },

  report: { en: 'Report', ar: 'التقرير' },
  operationalView: { en: 'Operational', ar: 'تشغيلي' },
  externalView: { en: 'For donors', ar: 'للمانحين' },
  deliveredUsable: { en: 'Delivered (usable)', ar: 'المُسلَّم (صالح)' },
  notAcknowledged: { en: 'No acknowledged receipt yet', ar: 'لا يوجد استلام مؤكَّد بعد' },
  externalExcludes: {
    en: 'The external view excludes held, unconfirmed, routes and internal detail.',
    ar: 'لا يتضمّن العرض الخارجي المحتجز أو غير المؤكّد أو المسارات أو التفاصيل الداخلية.',
  },
  printReport: { en: 'Print report', ar: 'طباعة التقرير' },
  timeline: { en: 'Event history', ar: 'سجل الأحداث' },
}

const CODE_MESSAGES = {
  INVALID_QUANTITY: { en: 'Enter whole kits (zero or more), and not an empty count.', ar: 'أدخل عددًا صحيحًا من العدد (صفر أو أكثر)، وليس حقلًا فارغًا.' },
  OVER_RECEIPT: { en: 'Accepted plus damaged cannot exceed what is still awaiting a count.', ar: 'المقبول مع التالف لا يمكن أن يتجاوز ما ينتظر العدّ.' },
  EXCEEDS_HOLD: { en: 'Cannot act on more than the held quantity.', ar: 'لا يمكن التصرّف بأكثر من الكمية المحتجزة.' },
  EXCEEDS_OUTSTANDING: { en: 'Cannot resolve more than the unconfirmed quantity.', ar: 'لا يمكن تسوية أكثر من الكمية غير المؤكّدة.' },
  REASON_REQUIRED: { en: 'A reason is required for this decision.', ar: 'يلزم سبب لهذا القرار.' },
  VERSION_CONFLICT: { en: 'The record changed. Reload before acting.', ar: 'تغيّر السجل. أعد التحميل قبل التصرّف.' },
  NO_OPEN_LINE: { en: 'There is no open line to receive against.', ar: 'لا يوجد خط مفتوح للاستلام.' },
  ALREADY_DISPATCHED: { en: 'This shipment was already dispatched.', ar: 'تم إرسال هذه الشحنة بالفعل.' },
  OPERATION_MISMATCH: { en: 'That operation id was used with different values.', ar: 'استُخدم معرّف العملية بقيم مختلفة.' },
  DEFAULT: { en: 'That action was not accepted.', ar: 'لم يُقبل هذا الإجراء.' },
}

export function translator(lang) {
  return function t(key) {
    const entry = STRINGS[key]
    return entry ? entry[lang] ?? entry.en : key
  }
}

export function codeMessage(code, lang) {
  const e = CODE_MESSAGES[code] || CODE_MESSAGES.DEFAULT
  return e[lang] ?? e.en
}

export function formatTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  return `${hh}:${mm} UTC`
}
