export const STATUSES = ['bought', 'testing', 'listed', 'reserved', 'sold', 'kept']

export const STATUS_LABEL = {
  bought: 'Bought',
  testing: 'Testing',
  listed: 'Listed',
  reserved: 'Reserved',
  sold: 'Sold',
  kept: 'Kept',
}

// Items that still hold your capital (not sold, not kept for yourself)
export const isInStock = (item) => item.status !== 'sold' && item.status !== 'kept'

export const PRICE_DROP_DAYS = 7

export function peso(n) {
  if (n === null || n === undefined || n === '') return '—'
  return '₱' + Number(n).toLocaleString('en-PH', { maximumFractionDigits: 2 })
}

export function daysSince(ts) {
  if (!ts) return null
  return Math.floor((Date.now() - new Date(ts).getTime()) / 86400000)
}

// A listed item that hasn't sold and hasn't had a price change in 7+ days
export function needsPriceDrop(item) {
  if (item.status !== 'listed') return false
  const d = daysSince(item.price_changed_at || item.listed_at)
  return d !== null && d >= PRICE_DROP_DAYS
}

export function toNumberOrNull(v) {
  if (v === '' || v === null || v === undefined) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

// All dates are shown and entered in Philippine time, whatever the device's timezone is
export const TZ = 'Asia/Manila'
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

// "YYYY-MM-DD" -> timestamp at noon Manila time, so the date never shifts a day in UTC
export function dateToTimestamp(dateStr) {
  if (!dateStr) return null
  return `${dateStr}T12:00:00+08:00`
}

// Date column or timestamp -> "YYYY-MM-DD" in Manila time (for <input type="date">)
export function toDateInput(value) {
  if (!value) return ''
  if (typeof value === 'string' && DATE_ONLY.test(value)) return value
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(value))
  const get = (t) => parts.find((p) => p.type === t).value
  return `${get('year')}-${get('month')}-${get('day')}`
}

// Date column or timestamp -> "Nov 2, 2026" in Manila time
export function fmtDate(value) {
  if (!value) return ''
  const d = typeof value === 'string' && DATE_ONLY.test(value) ? dateToTimestamp(value) : value
  return new Date(d).toLocaleDateString('en-US', {
    timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric',
  })
}

export const todayISO = () => toDateInput(new Date())

// "+₱381" / "−₱50"
export function signedPeso(n) {
  return (n < 0 ? '−' : '+') + peso(Math.abs(n))
}

// Timestamp -> "YYYY-MM" in Manila time
export const monthKey = (value) => toDateInput(value).slice(0, 7)

// "2026-11" -> "Nov" or "Nov 2026"
export function fmtMonth(key, withYear = false) {
  const [y, m] = key.split('-').map(Number)
  const name = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
  return withYear ? `${name} ${y}` : name
}

// Next "YYYY-MM" after the given one
export function nextMonth(key) {
  const [y, m] = key.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

const CONDITION_TEXT = { new: 'Brand new', used: 'Used, good condition', 'for parts': 'For parts' }

// Marketplace post text for an item. Lines with no value are left out.
export function listingText(item) {
  const title = [item.brand, item.name].filter(Boolean).join(' ')
  const head = item.list_price != null ? `${title} – ${peso(item.list_price)}` : title
  const lines = [
    'RFS: need funds',
    item.checks_passed ? 'Tested working' : null,
    CONDITION_TEXT[item.condition] || null,
    item.notes?.trim() || null,
    'Meetup or J&T (shipping on buyer)',
  ].filter(Boolean)
  return [head, '', ...lines].join('\n')
}

// Rows -> CSV text. Text that a spreadsheet would run as a formula gets a leading '.
export function toCSV(rows) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  const cell = (v) => {
    if (v === null || v === undefined) return ''
    let s = typeof v === 'object' ? JSON.stringify(v) : String(v)
    if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n')
}

export const DEFAULT_MONTHLY_GOAL = 1300

// Sales whose sold date falls in the current month, Manila time
export function thisMonthStats(items) {
  const month = todayISO().slice(0, 7)
  const sales = items.filter((i) => i.status === 'sold' && i.sold_at && monthKey(i.sold_at) === month)
  return {
    month,
    count: sales.length,
    profit: sales.reduce((a, i) => a + (Number(i.profit) || 0), 0),
    cash: sales.reduce((a, i) => a + (Number(i.sold_price) || 0) - (Number(i.sell_fees) || 0), 0),
  }
}

// "₱250" for gains, "−₱25" for losses
export const moneyOrLoss = (n) => (n < 0 ? signedPeso(n) : peso(n))
