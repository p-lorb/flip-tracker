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

// ---- Sell speed and past prices (sold items, from flip_item_stats) --------
// days_held on a sold item = bought → sold; days_to_sell = listed → sold.

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v))
const avgOf = (vals) => (vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null)

// Profit ÷ cost as a whole percent, or null when there is no cost to divide by
export const roiPct = (profit, cost) => (cost > 0 ? Math.round((profit / cost) * 100) : null)

// Per category: how fast sold items went and what they earned.
// Fastest first; categories with no bought dates go last.
export function sellSpeedByCategory(items) {
  const byCat = {}
  for (const i of items) {
    if (i.status !== 'sold') continue
    const c = i.category || 'uncategorized'
    byCat[c] ??= { category: c, sold: 0, profit: 0, cost: 0, held: [], listed: [], items: [] }
    const g = byCat[c]
    g.sold += 1
    g.items.push(i)
    g.profit += num(i.profit) ?? 0
    g.cost += num(i.cost_basis) ?? 0
    if (num(i.days_held) != null) g.held.push({ days: num(i.days_held), profit: num(i.profit) ?? 0 })
    if (num(i.days_to_sell) != null) g.listed.push(num(i.days_to_sell))
  }
  return Object.values(byCat)
    .map((g) => {
      // Profit per day only counts items with a bought date; a same-day flip counts as 1 day
      const dayTotal = g.held.reduce((a, h) => a + Math.max(1, h.days), 0)
      const dayProfit = g.held.reduce((a, h) => a + h.profit, 0)
      return {
        category: g.category,
        sold: g.sold,
        avgDays: avgOf(g.held.map((h) => h.days)),
        avgListedDays: avgOf(g.listed),
        avgProfit: g.profit / g.sold,
        roi: roiPct(g.profit, g.cost),
        profitPerDay: dayTotal ? dayProfit / dayTotal : null,
        items: g.items,
      }
    })
    .sort((a, b) => (a.avgDays ?? Infinity) - (b.avgDays ?? Infinity) || b.sold - a.sold)
}

// Quickest sold items (bought → sold); ties go to the bigger profit
export function fastestFlips(items, n = 5) {
  return items
    .filter((i) => i.status === 'sold' && num(i.days_held) != null)
    .sort((a, b) => num(a.days_held) - num(b.days_held) || (num(b.profit) ?? 0) - (num(a.profit) ?? 0))
    .slice(0, n)
}

// Past items whose brand + name contains the query (case-insensitive). Null when nothing matches.
export function pastPrices(items, query) {
  const q = query.trim().toLowerCase()
  if (q.length < 2) return null
  const found = items.filter((i) => [i.brand, i.name].filter(Boolean).join(' ').toLowerCase().includes(q))
  if (!found.length) return null
  const sold = found.filter((i) => i.status === 'sold')
  const range = (vals) => (vals.length ? [Math.min(...vals), Math.max(...vals)] : null)
  const present = (vals) => vals.filter((v) => v != null && Number.isFinite(v))
  return {
    count: found.length,
    soldCount: sold.length,
    names: [...new Set(found.map((i) => i.name))],
    bought: range(present(found.map((i) => num(i.cost_basis)))),
    soldFor: range(present(sold.map((i) => num(i.sold_price)))),
    avgDays: avgOf(present(sold.map((i) => num(i.days_held)))),
    avgProfit: avgOf(present(sold.map((i) => num(i.profit)))),
  }
}

// 0 → "same day", 1 → "1 day", 2.5 → "2.5 days"
export function fmtDays(d) {
  if (d == null) return '—'
  const r = Math.round(d * 10) / 10
  if (r === 0) return 'same day'
  return `${r} ${r === 1 ? 'day' : 'days'}`
}

// ---- Category display names (stored values stay lowercase and raw) -------
export const CATEGORY_NAMES = {
  mouse: 'Mouse',
  keyboard: 'Keyboard',
  psu: 'Power Supply (PSU)',
  headset: 'Headset',
  switches: 'Switches',
  keycaps: 'Keycaps',
  uncategorized: 'Uncategorized',
}

// "psu" → "Power Supply (PSU)"; anything not in the map gets each word capitalized
export function categoryName(category) {
  const key = (category || 'uncategorized').trim().toLowerCase()
  return CATEGORY_NAMES[key] || key.replace(/(^|[\s\-/])(\p{L})/gu, (m, sep, ch) => sep + ch.toUpperCase())
}

// Sold items with no bought date (left out of the day counts)
export const soldWithoutBoughtDate = (items) => items.filter((i) => i.status === 'sold' && !i.bought_at)
