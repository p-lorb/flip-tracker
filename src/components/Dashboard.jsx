import { useMemo, useState } from 'react'
import { ChevronDown, Download, Trash2 } from 'lucide-react'
import { BUYER_FIELDS, categoryName, fastestFlips, fmtDate, fmtDays, fmtMonth, isInStock, missingDateText, monthKey, moneyOrLoss, needsPriceDrop, nextMonth, peso, sellSpeedByCategory, signedPeso, soldMissingDates, toCSV, todayISO } from '../format'
import { downloadFile } from '../clipboard'
import CategoryIcon from './CategoryIcon'
import ProfitPill from './ProfitPill'
import GoalBar from './GoalBar'

const MAX_MONTHS = 12
const PRIVATE_COLUMNS = new Set([...BUYER_FIELDS, 'photo_path'])

// Losses read "−₱25", like the profit pills; gains stay "₱250"
const monthPeso = (n) => (n < 0 ? signedPeso(n) : peso(n))

export default function Dashboard({ items, withdrawals, onEdit, onAddWithdrawal, onDeleteWithdrawal, month, goal, onEditGoal }) {
  const stats = useMemo(() => {
    const inStock = items.filter(isInStock)
    const sold = items.filter((i) => i.status === 'sold')
    const sum = (arr, fn) => arr.reduce((a, i) => a + (Number(fn(i)) || 0), 0)

    const soldWithDays = sold.filter((i) => i.days_held != null)
    const avgDays = soldWithDays.length ? sum(soldWithDays, (i) => i.days_held) / soldWithDays.length : null

    const byCat = {}
    for (const i of items) {
      const c = i.category || 'uncategorized'
      byCat[c] ??= { category: c, inStock: 0, tied: 0, sold: 0, profit: 0, days: [] }
      if (isInStock(i)) {
        byCat[c].inStock += 1
        byCat[c].tied += Number(i.cost_basis) || 0
      }
      if (i.status === 'sold') {
        byCat[c].sold += 1
        byCat[c].profit += Number(i.profit) || 0
        if (i.days_held != null) byCat[c].days.push(i.days_held)
      }
    }
    const categories = Object.values(byCat)
      .map((c) => ({ ...c, avgDays: c.days.length ? c.days.reduce((a, b) => a + b, 0) / c.days.length : null }))
      .sort((a, b) => b.tied - a.tied)

    // Profit per month by sold date (Manila time). Sales with no date are counted separately.
    const byMonth = {}
    let undated = 0
    for (const i of sold) {
      if (!i.sold_at) {
        undated += 1
        continue
      }
      const k = monthKey(i.sold_at)
      byMonth[k] ??= { key: k, profit: 0, count: 0 }
      byMonth[k].profit += Number(i.profit) || 0
      byMonth[k].count += 1
    }
    // Fill in months with no sales so the time axis has no gaps
    const keys = Object.keys(byMonth).sort()
    const months = []
    if (keys.length) {
      for (let k = keys[0]; k <= keys[keys.length - 1]; k = nextMonth(k)) {
        months.push(byMonth[k] || { key: k, profit: 0, count: 0 })
      }
    }

    const bestFlips = sold
      .filter((i) => i.profit != null)
      .sort((a, b) => Number(b.profit) - Number(a.profit))
      .slice(0, 3)

    return {
      capitalTied: sum(inStock, (i) => i.cost_basis),
      cashRecovered: sum(sold, (i) => i.sold_price - i.sell_fees),
      totalProfit: sum(sold, (i) => i.profit),
      potentialProfit: sum(inStock.filter((i) => i.list_price != null), (i) => i.list_price - i.cost_basis),
      avgDays,
      soldCount: sold.length,
      inStockCount: inStock.length,
      stale: items.filter(needsPriceDrop),
      untested: inStock.filter((i) => !i.checks_passed),
      categories,
      months: months.slice(-MAX_MONTHS),
      olderMonths: Math.max(0, months.length - MAX_MONTHS),
      undated,
      bestFlips,
      speed: sellSpeedByCategory(items),
      fastest: fastestFlips(items, 5),
      missingDates: soldMissingDates(items),
    }
  }, [items])

  const withdrawn = withdrawals.reduce((a, w) => a + (Number(w.amount) || 0), 0)
  const profitKept = stats.totalProfit - withdrawn

  function exportCSV() {
    // Buyer details and photo paths stay private: they're left out of the export
    const rows = items.map((i) => Object.fromEntries(Object.entries(i).filter(([k]) => !PRIVATE_COLUMNS.has(k))))
    downloadFile(`flip-tracker-${todayISO()}.csv`, '\uFEFF' + toCSV(rows), 'text/csv;charset=utf-8')
  }

  return (
    <section className="dash">
      <GoalBar month={month.month} profit={month.profit} goal={goal} onEdit={onEditGoal} />

      <div className="tiles">
        <Tile
          label="Cash in this month"
          value={peso(month.cash)}
          tone="money"
          hint={`${month.count} ${month.count === 1 ? 'sale' : 'sales'} in ${fmtMonth(month.month)}`}
        />
        <Tile label="Capital tied up" value={peso(stats.capitalTied)} hint={`${stats.inStockCount} items in stock`} />
        <Tile label="Cash recovered" value={peso(stats.cashRecovered)} hint={`${stats.soldCount} sold`} />
        <Tile label="Total profit" value={peso(stats.totalProfit)} tone={stats.totalProfit < 0 ? 'neg' : 'pos'} />
        <Tile
          label="Avg days held"
          value={stats.avgDays == null ? '—' : stats.avgDays.toFixed(1)}
          hint="from purchase to sale"
        />
        <Tile
          label="Profit kept"
          value={profitKept < 0 ? signedPeso(profitKept) : peso(profitKept)}
          tone={profitKept < 0 ? 'neg' : 'pos'}
          hint={`${peso(withdrawn)} withdrawn`}
        />
      </div>

      <SellsFast categories={stats.speed} fastest={stats.fastest} missingDates={stats.missingDates} onEdit={onEdit} />

      <ProfitByMonth months={stats.months} olderMonths={stats.olderMonths} undated={stats.undated} />

      <div className="dash-pair">
        <div className="card">
          <h3 className="subhead">Best flips</h3>
          {stats.bestFlips.length === 0 && <p className="muted small">No sales yet.</p>}
          {stats.bestFlips.map((i, idx) => (
            <button key={i.id} className="line-item" onClick={() => onEdit(i)}>
              <span className="flip-name">
                <span className="rank">{idx + 1}</span>
                <CategoryIcon category={i.category} size={16} />
                <span>{i.name}</span>
              </span>
              <ProfitPill profit={i.profit} cost={i.cost_basis} />
            </button>
          ))}
        </div>

        <CapitalByCategory categories={stats.categories} />
      </div>

      <Withdrawals withdrawals={withdrawals} onAdd={onAddWithdrawal} onDelete={onDeleteWithdrawal} />

      <div className="card">
        <p className="label">If everything in stock sells at list price</p>
        <p className={stats.potentialProfit < 0 ? 'big neg' : 'big pos'}>{peso(stats.potentialProfit)} profit</p>
      </div>

      {stats.stale.length > 0 && (
        <div className="card">
          <h3 className="subhead warn">Needs a price drop ({stats.stale.length})</h3>
          {stats.stale.map((i) => (
            <button key={i.id} className="line-item" onClick={() => onEdit(i)}>
              <span>{i.name}</span>
              <span className="muted">{peso(i.list_price)} → floor {peso(i.floor_price)}</span>
            </button>
          ))}
        </div>
      )}

      {stats.untested.length > 0 && (
        <div className="card">
          <h3 className="subhead">Not tested yet ({stats.untested.length})</h3>
          {stats.untested.map((i) => (
            <button key={i.id} className="line-item" onClick={() => onEdit(i)}>
              <span>{i.name}</span>
              <span className="muted">{i.status}</span>
            </button>
          ))}
        </div>
      )}

      <div className="card">
        <h3 className="subhead">By category</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th>Stock</th>
                <th>Tied up</th>
                <th>Sold</th>
                <th>Profit</th>
                <th>Avg days</th>
              </tr>
            </thead>
            <tbody>
              {stats.categories.map((c) => (
                <tr key={c.category}>
                  <td>{categoryName(c.category)}</td>
                  <td>{c.inStock}</td>
                  <td>{peso(c.tied)}</td>
                  <td>{c.sold}</td>
                  <td className={c.profit < 0 ? 'neg' : c.sold ? 'pos' : ''}>{c.sold ? peso(c.profit) : '—'}</td>
                  <td>{c.avgDays == null ? '—' : c.avgDays.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="export-row">
        <button className="btn secondary" onClick={exportCSV} disabled={items.length === 0}>
          <Download size={16} aria-hidden="true" /> Export CSV
        </button>
      </div>
    </section>
  )
}

const SHOW_WITHDRAWALS = 5

function Withdrawals({ withdrawals, onAdd, onDelete }) {
  const [showAll, setShowAll] = useState(false)
  const shown = showAll ? withdrawals : withdrawals.slice(0, SHOW_WITHDRAWALS)
  return (
    <div className="card">
      <div className="card-head">
        <h3 className="subhead">Withdrawals</h3>
        <button className="btn secondary small" onClick={onAdd}>+ Add withdrawal</button>
      </div>
      {withdrawals.length === 0 && <p className="muted small">No withdrawals yet.</p>}
      {shown.map((w) => (
        <div className="withdrawal" key={w.id}>
          <span className="muted w-date">{fmtDate(w.taken_at)}</span>
          <span className="w-note">{w.note || <span className="muted">—</span>}</span>
          <span className="w-amount">{peso(w.amount)}</span>
          <button
            className="icon-btn"
            aria-label={`Delete withdrawal of ${peso(w.amount)} on ${fmtDate(w.taken_at)}`}
            onClick={() => onDelete(w)}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
      {withdrawals.length > SHOW_WITHDRAWALS && (
        <button className="link show-all" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show fewer' : `Show all (${withdrawals.length})`}
        </button>
      )}
    </div>
  )
}

function ProfitByMonth({ months, olderMonths, undated }) {
  const [picked, setPicked] = useState(null)
  const active = months.find((m) => m.key === picked) || months[months.length - 1]

  // Positive bars grow up from the zero line, losses grow down from it
  const maxPos = Math.max(0, ...months.map((m) => m.profit))
  const maxNeg = Math.max(0, ...months.map((m) => -m.profit))
  const range = maxPos + maxNeg || 1
  const zero = (maxPos / range) * 100

  return (
    <div className="card">
      <h3 className="subhead">Profit per month</h3>
      {months.length === 0 ? (
        <p className="muted small">No dated sales yet.</p>
      ) : (
        <>
          <p className="readout">
            <span className="muted">{fmtMonth(active.key, true)}</span>
            <strong className={active.profit < 0 ? 'neg' : ''}>{monthPeso(active.profit)}</strong>
            <span className="muted">· {active.count} sold</span>
          </p>
          <div className="mchart">
            <div className="mchart-plot">
              <div className="mchart-zero" style={{ top: `${zero}%` }} />
              {months.map((m) => {
                const h = (Math.abs(m.profit) / range) * 100
                const style = m.profit >= 0
                  ? { bottom: `${100 - zero}%`, height: `${h}%` }
                  : { top: `${zero}%`, height: `${h}%` }
                return (
                  <button
                    key={m.key}
                    type="button"
                    className={m.key === active.key ? 'mcol active' : 'mcol'}
                    onMouseEnter={() => setPicked(m.key)}
                    onFocus={() => setPicked(m.key)}
                    onClick={() => setPicked(m.key)}
                    aria-label={`${fmtMonth(m.key, true)}: ${monthPeso(m.profit)} profit, ${m.count} sold`}
                  >
                    <span className={m.profit < 0 ? 'mbar neg' : 'mbar'} style={style} />
                  </button>
                )
              })}
            </div>
            <div className="mchart-x" aria-hidden="true">
              {months.map((m, idx) => (
                <span key={m.key}>
                  {fmtMonth(m.key)}
                  {(idx === 0 || m.key.endsWith('-01')) && <small>{m.key.slice(0, 4)}</small>}
                </span>
              ))}
            </div>
          </div>
          <details className="chart-table">
            <summary>Show as table</summary>
            <table>
              <thead>
                <tr><th>Month</th><th>Sold</th><th>Profit</th></tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.key}>
                    <td>{fmtMonth(m.key, true)}</td>
                    <td>{m.count}</td>
                    <td className={m.profit < 0 ? 'neg' : ''}>{monthPeso(m.profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
      {olderMonths > 0 && <p className="muted small">Showing the last {MAX_MONTHS} months.</p>}
      {undated > 0 && (
        <p className="muted small">
          {undated} {undated === 1 ? 'sale has' : 'sales have'} no sold date and {undated === 1 ? 'is' : 'are'} not shown.
        </p>
      )}
    </div>
  )
}

const FEW_SALES = 3
const pct = (n) => (n == null ? '—' : `${n < 0 ? '−' : ''}${Math.abs(n)}%`)

function SellsFast({ categories, fastest, missingDates, onEdit }) {
  const [open, setOpen] = useState(null)
  const fastestCat = categories[0]?.avgDays != null ? categories[0].category : null
  return (
    <div className="card">
      <h3 className="subhead">What sells fast</h3>
      {categories.length === 0 ? (
        <p className="muted small">No sales yet.</p>
      ) : (
        <ul className="speed-list">
          {categories.map((c) => {
            const top = c.category === fastestCat
            const isOpen = open === c.category
            const panelId = `speed-panel-${c.category.replace(/\W+/g, '-')}`
            return (
              <li key={c.category} className={['speed-row', top && 'top', isOpen && 'open'].filter(Boolean).join(' ')}>
                <button
                  type="button"
                  className="speed-toggle"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpen(isOpen ? null : c.category)}
                >
                  <span className="speed-head">
                    <span className="speed-name">
                      <CategoryIcon category={c.category} size={16} />
                      <span>{categoryName(c.category)}</span>
                      {top && <span className="mchip fresh">Fastest</span>}
                      {c.sold < FEW_SALES && <span className="mchip">few sales</span>}
                    </span>
                    <span className="speed-right">
                      <span className="speed-days">
                        {fmtDays(c.avgDays)}
                        <small className="muted">avg to sell</small>
                      </span>
                      <ChevronDown className="speed-chevron" size={18} aria-hidden="true" />
                    </span>
                  </span>
                  <span className="speed-stats">
                    <Stat label="Sold">{c.sold}</Stat>
                    {c.avgListedDays != null && <Stat label="Listed → sold">{fmtDays(c.avgListedDays)}</Stat>}
                    <Stat label="Avg profit" tone={c.avgProfit < 0 ? 'neg' : 'pos'}>{moneyOrLoss(Math.round(c.avgProfit))}</Stat>
                    <Stat label="ROI" tone={c.roi < 0 ? 'neg' : ''}>{pct(c.roi)}</Stat>
                    <Stat label="Profit / day" tone={c.profitPerDay < 0 ? 'neg' : ''}>
                      {c.profitPerDay == null ? '—' : moneyOrLoss(Math.round(c.profitPerDay))}
                    </Stat>
                  </span>
                </button>
                {isOpen && <SoldList id={panelId} items={c.items} onEdit={onEdit} />}
              </li>
            )
          })}
        </ul>
      )}
      {categories.length > 0 && <p className="muted small speed-note">Days are from bought to sold. ROI is total profit ÷ total cost. Tap a category to see its sales.</p>}

      {missingDates.length > 0 && (
        <div className="small missing-dates">
          <p className="warn">
            {missingDates.length} sold {missingDates.length === 1 ? 'item is' : 'items are'} missing a date, so{' '}
            {missingDates.length === 1 ? "it's" : "they're"} left out of the day counts. Tap one to add it:
          </p>
          <ul>
            {missingDates.map((i) => (
              <li key={i.id}>
                <button type="button" className="inline-link" onClick={() => onEdit(i)}>{i.name}</button>
                <span className="muted"> · {missingDateText(i)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <h3 className="subhead fastest-head">Fastest flips</h3>
      {fastest.length === 0 && <p className="muted small">No sales with a bought date yet.</p>}
      {fastest.map((i, idx) => (
        <button key={i.id} className="line-item" onClick={() => onEdit(i)}>
          <span className="flip-name">
            <span className="rank">{idx + 1}</span>
            <CategoryIcon category={i.category} size={16} />
            <span>{i.name}</span>
          </span>
          <span className="fast-meta">
            <span className="mchip">{fmtDays(Number(i.days_held))}</span>
            <ProfitPill profit={i.profit} cost={i.cost_basis} />
          </span>
        </button>
      ))}
    </div>
  )
}

function Stat({ label, tone, children }) {
  return (
    <span className="stat">
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${tone || ''}`}>{children}</span>
    </span>
  )
}

const PAGE = 10
const SORTS = [
  { key: 'fast', label: 'Fastest' },
  { key: 'profit', label: 'Most profit' },
  { key: 'roi', label: 'Best ROI' },
]
const numOrNull = (v) => (v === null || v === undefined || v === '' ? null : Number(v))
const itemRoi = (i) => (Number(i.cost_basis) > 0 && i.profit != null ? Number(i.profit) / Number(i.cost_basis) : null)
// Missing values always go last, whichever way the list is sorted
const SORT_VALUE = {
  fast: (i) => numOrNull(i.days_held),
  profit: (i) => (i.profit == null ? null : -Number(i.profit)),
  roi: (i) => { const r = itemRoi(i); return r == null ? null : -r },
}

// Every sold item in one category, sortable, 10 at a time
function SoldList({ id, items, onEdit }) {
  const [sort, setSort] = useState('fast')
  const [shown, setShown] = useState(PAGE)

  const sorted = useMemo(() => {
    const val = SORT_VALUE[sort]
    return [...items].sort((a, b) => {
      const va = val(a)
      const vb = val(b)
      if (va == null || vb == null) return (va == null) - (vb == null)
      return va - vb || (Number(b.profit) || 0) - (Number(a.profit) || 0)
    })
  }, [items, sort])

  // The 3 quickest sales in this category get a green day chip, whatever the sort
  const fastestIds = useMemo(() => new Set(
    items
      .filter((i) => i.days_held != null)
      .sort((a, b) => Number(a.days_held) - Number(b.days_held))
      .slice(0, 3)
      .map((i) => i.id)
  ), [items])

  return (
    <div className="sold-list" id={id}>
      <div className="sort-toggle" role="group" aria-label="Sort sales">
        {SORTS.map((s) => (
          <button
            key={s.key}
            type="button"
            className={sort === s.key ? 'tab active' : 'tab'}
            aria-pressed={sort === s.key}
            onClick={() => { setSort(s.key); setShown(PAGE) }}
          >
            {s.label}
          </button>
        ))}
      </div>
      {sorted.slice(0, shown).map((i) => (
        <button key={i.id} type="button" className="sold-item" onClick={() => onEdit(i)}>
          <span className="sold-top">
            <span className="sold-name">{i.name}</span>
            <ProfitPill profit={i.profit} cost={i.cost_basis} />
          </span>
          <span className="sold-meta">
            {i.days_held == null
              ? <span className="mchip aging">{missingDateText(i)}</span>
              : <span className={fastestIds.has(i.id) ? 'mchip fresh' : 'mchip'}>{fmtDays(Number(i.days_held))}</span>}
            <span className="sold-prices">{peso(i.cost_basis)} → {peso(i.sold_price)}</span>
            {i.sold_at && <span className="sold-date muted">Sold {fmtDate(i.sold_at)}</span>}
          </span>
        </button>
      ))}
      {sorted.length > shown && (
        <button type="button" className="btn secondary small show-more" onClick={() => setShown((n) => n + PAGE)}>
          Show more ({sorted.length - shown} left)
        </button>
      )}
    </div>
  )
}

function CapitalByCategory({ categories }) {
  const rows = categories.filter((c) => c.tied > 0)
  const max = rows.length ? Math.max(...rows.map((c) => c.tied)) : 0
  return (
    <div className="card">
      <h3 className="subhead">Capital in stock by category</h3>
      {rows.length === 0 && <p className="muted small">Nothing in stock.</p>}
      <div className="hbars">
        {rows.map((c) => (
          <div className="hbar-row" key={c.category}>
            <span className="hbar-label">
              <CategoryIcon category={c.category} size={14} />
              {categoryName(c.category)}
            </span>
            <span className="hbar-track">
              <span className="hbar-fill" style={{ width: `${(c.tied / max) * 100}%` }} />
            </span>
            <span className="hbar-value">
              {peso(c.tied)} <span className="muted">· {c.inStock}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Tile({ label, value, hint, tone }) {
  return (
    <div className="tile">
      <span className="label">{label}</span>
      <span className={`tile-value ${tone || ''}`}>{value}</span>
      {hint && <span className="muted small">{hint}</span>}
    </div>
  )
}
