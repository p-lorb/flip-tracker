import { useMemo, useState } from 'react'
import { STATUS_LABEL, STATUSES, categoryName, conditionLabel, contactHref, daysFromToday, daysSince, fmtDate, fmtMeetup, isInStock, isMeetupToday, meetupLine, needsPriceDrop, peso, todayISO, upcomingMeetups } from '../format'
import { copyText } from '../clipboard'
import { Copy, MessageCircle, Phone } from 'lucide-react'
import CategoryIcon from './CategoryIcon'
import PhotoLightbox from './PhotoLightbox'
import ProfitPill from './ProfitPill'
import GoalBar from './GoalBar'

const FILTERS = ['active', ...STATUSES, 'all']

// "To do" chips: each one filters the list to the items that need that job done.
// A chip only shows when it has something in it.
export const TODOS = [
  { key: 'untested', label: 'Not tested', test: (i) => isInStock(i) && !i.checks_passed },
  { key: 'unlisted', label: 'Not listed yet', test: (i) => i.status === 'bought' || i.status === 'testing' },
  { key: 'drop', label: 'Price drop due', test: needsPriceDrop },
  { key: 'nodate', label: 'Missing bought date', test: (i) => !i.bought_at },
  { key: 'meetups', label: 'Meetups today', test: isMeetupToday, tone: 'today' },
]

export default function Inventory({ items, loading, onEdit, onQuickStatus, onRelist, onToast, month, goal, onEditGoal, extras, photoUrls = {} }) {
  const [filter, setFilter] = useState('active')
  const [search, setSearch] = useState('')
  const [todo, setTodo] = useState(null)

  const todos = useMemo(
    () => TODOS.map((t) => ({ ...t, count: items.filter(t.test).length })).filter((t) => t.count > 0),
    [items]
  )
  // If the last item of a chip gets done, the chip goes away and the list goes back to normal
  const activeTodo = todos.find((t) => t.key === todo) || null
  const meetups = useMemo(() => (extras ? upcomingMeetups(items) : []), [items, extras])

  const counts = useMemo(() => {
    const c = { all: items.length, active: items.filter(isInStock).length }
    for (const s of STATUSES) c[s] = items.filter((i) => i.status === s).length
    return c
  }, [items])

  const summary = useMemo(() => {
    const stock = items.filter(isInStock)
    return {
      capital: stock.reduce((a, i) => a + (Number(i.cost_basis) || 0), 0),
      count: stock.length,
      potential: stock
        .filter((i) => i.list_price != null)
        .reduce((a, i) => a + (Number(i.list_price) - Number(i.cost_basis)), 0),
    }
  }, [items])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items
      .filter((i) =>
        activeTodo ? activeTodo.test(i)
          : filter === 'all' ? true : filter === 'active' ? isInStock(i) : i.status === filter
      )
      .filter((i) =>
        !q ? true : [i.name, i.brand, i.category, i.category && categoryName(i.category)].filter(Boolean).some((v) => v.toLowerCase().includes(q))
      )
      // Items that need a price drop float to the top
      .sort((a, b) => Number(needsPriceDrop(b)) - Number(needsPriceDrop(a)))
  }, [items, filter, search, activeTodo])

  return (
    <section>
      {todos.length > 0 && (
        <div className="todo" role="group" aria-label="To do">
          <span className="todo-label">To do</span>
          <div className="todo-chips">
            {todos.map((t) => {
              const on = activeTodo?.key === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  className={['todo-chip', t.tone, on && 'active'].filter(Boolean).join(' ')}
                  aria-pressed={on}
                  onClick={() => setTodo(on ? null : t.key)}
                >
                  {t.label} <span>({t.count})</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {meetups.length > 0 && <Meetups meetups={meetups} onEdit={onEdit} />}

      <GoalBar month={month.month} profit={month.profit} goal={goal} onEdit={onEditGoal} />

      <div className="summary">
        <div>
          <span className="label">Capital in stock</span>
          <span className="summary-value">{peso(summary.capital)}</span>
        </div>
        <div>
          <span className="label">In stock</span>
          <span className="summary-value">{summary.count} {summary.count === 1 ? 'item' : 'items'}</span>
        </div>
        <div>
          <span className="label">Potential profit</span>
          <span className={summary.potential < 0 ? 'summary-value neg' : 'summary-value pos'}>{peso(summary.potential)}</span>
        </div>
      </div>

      <input
        className="search"
        placeholder="Search name, brand, category"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="chips">
        {FILTERS.map((f) => (
          <button
            key={f}
            className={!activeTodo && filter === f ? 'chip active' : 'chip'}
            onClick={() => { setFilter(f); setTodo(null) }}
          >
            {f === 'active' ? 'In stock' : f === 'all' ? 'All' : STATUS_LABEL[f]} <span>{counts[f]}</span>
          </button>
        ))}
      </div>

      {loading && items.length === 0 && <p className="muted">Loading items…</p>}
      {activeTodo && (
        <p className="todo-showing muted small">
          Showing {activeTodo.label.toLowerCase()} ({shown.length})
          <button type="button" className="link" onClick={() => setTodo(null)}>Clear</button>
        </p>
      )}
      {!loading && shown.length === 0 && <p className="muted">Nothing here yet.</p>}

      <div className="list">
        {shown.map((item) => (
          <ItemCard key={item.id} item={item} photoUrl={photoUrls[item.photo_path]?.url} onEdit={onEdit} onQuickStatus={onQuickStatus} onRelist={onRelist} onToast={onToast} />
        ))}
      </div>
    </section>
  )
}

// Upcoming meetups, soonest first; today's stand out
function Meetups({ meetups, onEdit }) {
  return (
    <div className="card meetups">
      <h3 className="subhead">Meetups</h3>
      <ul>
        {meetups.map((i) => {
          const today = daysFromToday(i.meetup_at) === 0
          const href = contactHref(i.buyer_contact)
          return (
            <li key={i.id} className={today ? 'meetup today' : 'meetup'}>
              <button type="button" className="meetup-main" onClick={() => onEdit(i)}>
                <span className="meetup-when">{fmtMeetup(i.meetup_at)}</span>
                <span className="meetup-what">
                  <span className="meetup-name">{i.name}</span>
                  <span className="muted">{[i.buyer_name, i.meetup_place].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
              {href && (
                <a className="icon-btn meetup-contact" href={href} target="_blank" rel="noreferrer"
                  aria-label={`${href.startsWith('tel:') ? 'Call' : 'Message'} ${i.buyer_name || 'the buyer'} about ${i.name}`}>
                  {href.startsWith('tel:') ? <Phone size={18} aria-hidden="true" /> : <MessageCircle size={18} aria-hidden="true" />}
                </a>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// Days-in-stock chip colour: green under 14 days, amber 14 to 30, red over 30
function ageTone(days) {
  if (days < 14) return 'fresh'
  if (days <= 30) return 'aging'
  return 'stale'
}

function ItemCard({ item, photoUrl, onEdit, onQuickStatus, onRelist, onToast }) {
  const [photoOpen, setPhotoOpen] = useState(false)
  const [relisting, setRelisting] = useState(false)
  const [relistDate, setRelistDate] = useState('')
  const [savingRelist, setSavingRelist] = useState(false)
  const repostCount = Number(item.repost_count) || 0
  const listedDays = item.days_listed ?? daysSince(item.listed_at)
  const drop = repostCount > 0
    ? item.status === 'listed' && listedDays !== null && listedDays >= 7
    : needsPriceDrop(item)
  const sinceChange = repostCount > 0 ? listedDays : daysSince(item.price_changed_at || item.listed_at)
  const sold = item.status === 'sold'
  const price = sold ? item.sold_price : item.list_price
  const noPrice = !sold && item.list_price == null

  async function saveRelist(event) {
    event.preventDefault()
    if (!relistDate || savingRelist) return
    setSavingRelist(true)
    try {
      if (await onRelist(item, relistDate)) setRelisting(false)
    } finally {
      setSavingRelist(false)
    }
  }

  // An item can't be listed without a price, so send the user to the form to add one
  function markListed() {
    if (item.list_price == null) {
      onToast('Add a list price first')
      onEdit(item)
    } else {
      onQuickStatus(item, 'listed')
    }
  }

  // Copies the saved post exactly as written (never notes or test notes)
  const hasListing = Boolean(item.listing_text?.trim())
  async function copyListing() {
    const ok = await copyText(item.listing_text)
    onToast(ok ? 'Listing copied' : "Couldn't copy the listing")
  }
  const profit = sold
    ? item.profit
    : item.list_price != null ? Number(item.list_price) - Number(item.cost_basis) : null

  const meetLine = meetupLine(item)
  const chips = []
  if (item.bought_at) chips.push({ key: 'bought', text: `Bought ${fmtDate(item.bought_at)}` })
  if (sold && item.sold_at) chips.push({ key: 'sold', text: `Sold ${fmtDate(item.sold_at)}` })
  if (sold && item.days_held != null) chips.push({ key: 'held', text: `Held ${item.days_held}d` })
  if (isInStock(item) && item.days_held != null) {
    chips.push({ key: 'stock', text: `In stock ${item.days_held}d`, tone: ageTone(item.days_held) })
  }
  if (repostCount > 0) {
    chips.push({ key: 'listed', text: `Listed ${fmtDate(item.listed_at)} · reposted ${repostCount}×` })
  } else if (item.days_listed != null) {
    chips.push({ key: 'listed', text: `Listed ${item.days_listed}d ago` })
  }

  return (
    <article className={drop ? 'item-card flagged' : 'item-card'}>
      {/* The name is the edit button; its ::after stretches over the card so a tap anywhere edits.
          The photo button sits above that layer and opens the photo instead. */}
      <div className="item-main">
        <div className="item-head">
          {photoUrl ? (
            <button type="button" className="item-photo" onClick={() => setPhotoOpen(true)} aria-label={`View photo of ${item.name}`}>
              <img src={photoUrl} alt="" loading="lazy" width="80" height="80" />
            </button>
          ) : (
            <span className="item-photo empty" aria-hidden="true">
              <CategoryIcon category={item.category} size={28} />
            </span>
          )}
          <div className="item-info">
            <div className="item-top">
              <h3>
                <button type="button" className="item-open" onClick={() => onEdit(item)}>{item.name}</button>
              </h3>
              <span className={`status s-${item.status}`}>{STATUS_LABEL[item.status]}</span>
            </div>
            <p className="muted small">
              {[item.brand, item.category && categoryName(item.category), conditionLabel(item.condition)].filter(Boolean).join(' · ')}
            </p>

            <div className="price-row">
              <div className="price-block">
                <span className="label">{sold ? 'Sold for' : 'List price'}</span>
                {noPrice
                  ? <span className="muted no-price">No price yet</span>
                  : <span className="price">{peso(price)}</span>}
                <span className="muted cost">Cost {peso(item.cost_basis)}</span>
              </div>
              {!noPrice && <ProfitPill profit={profit} cost={item.cost_basis} label={sold ? 'Profit' : 'If sold'} />}
            </div>
          </div>
        </div>

        {meetLine && (
          <p className={isMeetupToday(item) ? 'meet-line today' : 'meet-line'}>{meetLine}</p>
        )}
        {chips.length > 0 && (
          <div className="meta-chips">
            {chips.map((c) => (
              <span key={c.key} className={c.tone ? `mchip ${c.tone}` : 'mchip'}>{c.text}</span>
            ))}
          </div>
        )}
        {!item.checks_passed && item.status !== 'sold' && item.status !== 'kept' && (
          <p className="warn small">Not tested yet</p>
        )}
        {drop && (
          <p className="warn small">
            No sale or price change in {sinceChange}d.{' '}
            {item.floor_price != null ? `Consider dropping toward ${peso(item.floor_price)}.` : 'Consider a price drop.'}
          </p>
        )}
      </div>

      {photoOpen && photoUrl && (
        <PhotoLightbox src={photoUrl} alt={`Photo of ${item.name}`} onClose={() => setPhotoOpen(false)} />
      )}

      <div className="actions">
        {isInStock(item) && hasListing && (
          <button className="btn ghost small copy-btn" onClick={copyListing}>
            <Copy size={14} aria-hidden="true" /> Copy listing
          </button>
        )}
        {(item.status === 'bought' || item.status === 'testing') && (
          <>
            {item.status === 'bought' && (
              <button className="btn ghost small" onClick={() => onQuickStatus(item, 'testing')}>Testing</button>
            )}
            <button className="btn secondary small" onClick={markListed}>Mark listed</button>
          </>
        )}
        {item.status === 'listed' && (
          <>
            <button
              type="button"
              className="btn ghost small"
              onClick={() => { setRelistDate(todayISO()); setRelisting(true) }}
            >
              Relist
            </button>
            <button className="btn ghost small" onClick={() => onQuickStatus(item, 'reserved')}>Reserved</button>
            <button className="btn primary small" onClick={() => onQuickStatus(item, 'sold')}>Sold</button>
            {relisting && (
              <form className="form-actions" style={{ flex: '1 0 100%', alignItems: 'end' }} onSubmit={saveRelist}>
                <label style={{ width: '180px' }}>
                  Repost date
                  <input
                    type="date"
                    required
                    value={relistDate}
                    onChange={(event) => setRelistDate(event.target.value)}
                  />
                </label>
                <button className="btn secondary small" type="submit" disabled={!relistDate || savingRelist}>
                  {savingRelist ? 'Saving…' : 'Save'}
                </button>
                <button className="btn ghost small" type="button" onClick={() => setRelisting(false)} disabled={savingRelist}>
                  Cancel
                </button>
              </form>
            )}
          </>
        )}
        {item.status === 'reserved' && (
          <>
            <button className="btn ghost small" onClick={() => onQuickStatus(item, 'listed')}>Back to listed</button>
            <button className="btn primary small" onClick={() => onQuickStatus(item, 'sold')}>Sold</button>
          </>
        )}
        {item.status === 'sold' && (
          <button
            className="btn ghost small"
            onClick={() => {
              if (window.confirm('Undo this sale and move it back to listed?')) onQuickStatus(item, 'listed')
            }}
          >
            Undo sale
          </button>
        )}
      </div>
    </article>
  )
}
