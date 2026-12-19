// Fixed, fictional scenario data and bilingual strings for the demo.
// No real inventories, sites, people or shipments. No network, no storage.

import { DEFAULT_FIXTURE } from '../domain/transfer.js'

export const SCENARIO = {
  fixture: DEFAULT_FIXTURE,
  // The demo pre-fills these counts for speed. A real receiving form starts blank.
  prefill: { accepted: 112, held: 5 },
  receiptOperationId: 'demo-receipt-0120-1',
  occurredAt: '2026-12-19T14:10:00Z',
  acknowledgedAt: '2026-12-19T16:40:00Z',
}

// Minimal i18n. Each key has English and Arabic. The eight phrases from the
// build plan's table are reproduced exactly.
const STRINGS = {
  appName: { en: 'AidOps', ar: 'AidOps' },
  simulationBadge: { en: 'Simulation · synthetic data', ar: 'محاكاة · بيانات تجريبية' },
  tagline: {
    en: 'From dispatch to a verified receipt',
    ar: 'من الإرسال إلى استلام موثّق',
  },
  language: { en: 'العربية', ar: 'English' },
  connection: { en: 'Connection', ar: 'الاتصال' },
  online: { en: 'Online', ar: 'متصل' },
  offline: { en: 'Offline', ar: 'غير متصل' },
  failNext: { en: 'Fail next upload', ar: 'إفشال الرفع القادم' },
  reset: { en: 'Reset scenario', ar: 'إعادة ضبط' },

  origin: { en: 'Origin', ar: 'المصدر' },
  destination: { en: 'Destination', ar: 'الوجهة' },
  inTransit: { en: 'In transit', ar: 'قيد النقل' },
  dispatch: { en: 'Dispatch 120 kits', ar: 'إرسال 120 عدّة' },
  dispatched: { en: 'Dispatched', ar: 'تم الإرسال' },
  awaitingReceipt: { en: 'Awaiting receipt', ar: 'بانتظار الاستلام' },

  receiveShipment: { en: 'Receive shipment', ar: 'استلام الشحنة' },
  acceptedForUse: { en: 'Accepted for use', ar: 'صالح للاستخدام' },
  damagedOnHold: { en: 'Damaged · on hold', ar: 'تالف · قيد المراجعة' },
  stillUnconfirmed: { en: 'Still unconfirmed', ar: 'لم يتأكد استلامها بعد' },
  savedOnDevice: { en: 'Saved on this device', ar: 'تم الحفظ على هذا الجهاز' },
  retryUpload: { en: 'Retry upload', ar: 'إعادة محاولة الرفع' },
  stockLedger: { en: 'Stock ledger', ar: 'سجل المخزون' },
  reviewDifference: { en: 'Review difference', ar: 'مراجعة الفرق' },

  saveOnDevice: { en: 'Save on this device', ar: 'حفظ على الجهاز' },
  sendToServer: { en: 'Send to server', ar: 'إرسال إلى الخادم' },
  replayAck: { en: 'Replay acknowledgement', ar: 'إعادة تأكيد الاستلام' },
  sending: { en: 'Sending…', ar: 'جارٍ الإرسال…' },
  confirmed: { en: 'Confirmed by server', ar: 'مؤكَّد من الخادم' },
  failed: { en: 'Upload failed', ar: 'فشل الرفع' },

  queueTitle: { en: 'Upload queue', ar: 'قائمة الرفع' },
  queueEmpty: { en: 'Nothing waiting to upload', ar: 'لا شيء بانتظار الرفع' },
  timeline: { en: 'Event history', ar: 'سجل الأحداث' },

  storeUsable: { en: 'Store usable', ar: 'المخزن — صالح' },
  clinicUsable: { en: 'Clinic usable', ar: 'العيادة — صالح' },
  held: { en: 'Held', ar: 'محتجز' },
  accountedTotal: { en: 'Accounted total', ar: 'الإجمالي المحسوب' },
  usableAcross: { en: 'Usable across both sites', ar: 'الصالح في الموقعين' },

  countTime: { en: 'Counted at', ar: 'وقت العدّ' },
  serverTime: { en: 'Confirmed at', ar: 'وقت التأكيد' },
  uploadDelay: { en: 'Upload delay', ar: 'تأخّر الرفع' },
  minutes: { en: 'min', ar: 'دقيقة' },

  report: { en: 'Report', ar: 'التقرير' },
  operationalView: { en: 'Operational', ar: 'تشغيلي' },
  externalView: { en: 'For donors', ar: 'للمانحين' },
  deliveredUsable: { en: 'Delivered (usable)', ar: 'المُسلَّم (صالح)' },
  notAcknowledged: { en: 'No acknowledged receipt yet', ar: 'لا يوجد استلام مؤكَّد بعد' },
  printReport: { en: 'Print report', ar: 'طباعة التقرير' },

  usableShare: { en: 'Usable share of dispatched', ar: 'نسبة الصالح من المُرسَل' },
  physicalShare: { en: 'Physical receipt share', ar: 'نسبة الاستلام الفعلي' },

  // Walkthrough prompt
  question: {
    en: 'A truck left with 120 kits. How many can the clinic actually use?',
    ar: 'غادرت شاحنة بـ 120 عدّة. كم عدد العدد التي يمكن للعيادة استخدامها فعلًا؟',
  },
  prefillNote: {
    en: 'Counts are pre-filled for the demo. A real form starts blank.',
    ar: 'القيم معبّأة مسبقًا للعرض. النموذج الحقيقي يبدأ فارغًا.',
  },
}

export function translator(lang) {
  return function t(key) {
    const entry = STRINGS[key]
    if (!entry) return key
    return entry[lang] ?? entry.en
  }
}

export function formatTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  // Keep a stable, unambiguous HH:mm UTC label; wrap in bdi at the call site.
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  return `${hh}:${mm} UTC`
}
