import { useMemo, useState } from 'react'
import { fmtDays, moneyOrLoss, pastPrices, peso, signedPeso, toNumberOrNull } from '../format'
import Modal from './Modal'

// Max buy price = what it can sell for − the profit you want − shipping
export default function BuyCheck({ items = [], onClose, onBought }) {
  const [name, setName] = useState('')
  const [paid, setPaid] = useState(null) // null = use the "pay at most" amount
  const [sell, setSell] = useState('')
  const [target, setTarget] = useState('300')
  const [shipping, setShipping] = useState('69')

  const past = useMemo(() => pastPrices(items, name), [items, name])
  const sellNum = toNumberOrNull(sell)
  const max = sellNum == null ? null : sellNum - (toNumberOrNull(target) ?? 0) - (toNumberOrNull(shipping) ?? 0)
  const paidValue = paid ?? (max > 0 ? String(Math.round(max * 100) / 100) : '')

  // Opens the new item form with what you know so far: name, cost, today, status "bought"
  function bought() {
    onBought({ name: name.trim(), cost_basis: toNumberOrNull(paidValue) ?? '', status: 'bought' })
  }

  return (
    <Modal title="Buy check" onClose={onClose}>
      <div className="form">
        <label>
          Item name
          <input type="search" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. g102" autoComplete="off" autoFocus />
        </label>
        {past && <PastPrices past={past} />}
        <label>
          Can sell for (₱)
          <input type="number" step="0.01" min="0" inputMode="decimal" value={sell} onChange={(e) => setSell(e.target.value)} />
        </label>
        <div className="row">
          <label>
            Target profit (₱)
            <input type="number" step="0.01" min="0" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
          </label>
          <label>
            Shipping (₱)
            <input type="number" step="0.01" min="0" inputMode="decimal" value={shipping} onChange={(e) => setShipping(e.target.value)} />
          </label>
        </div>

        <div className="buy-result">
          {max == null ? (
            <span className="muted">Enter what it can sell for.</span>
          ) : (
            <>
              <span>Pay at most <strong className={max > 0 ? 'pos' : 'neg'}>{max < 0 ? signedPeso(max) : peso(max)}</strong> for the item</span>
              {max <= 0 && <span className="muted small">Not enough room for your target profit and shipping.</span>}
            </>
          )}
        </div>

        {max != null && onBought && (
          <div className="bought-row">
            <label>
              Price I paid (₱)
              <input type="number" step="0.01" min="0" inputMode="decimal" value={paidValue} onChange={(e) => setPaid(e.target.value)} />
            </label>
            <button type="button" className="btn primary" onClick={bought}>Bought it</button>
          </div>
        )}

        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </Modal>
  )
}

const range = (r) => (r == null ? '—' : r[0] === r[1] ? peso(r[0]) : `${peso(r[0])} – ${peso(r[1])}`)
const SHOW_NAMES = 3

// What you paid and got for items with a similar name before
function PastPrices({ past }) {
  const extra = past.names.length - SHOW_NAMES
  return (
    <div className="past" aria-live="polite">
      <p className="past-head">
        <strong>{past.count} past {past.count === 1 ? 'item' : 'items'}</strong>
        <span className="muted"> · {past.soldCount} sold</span>
      </p>
      <p className="muted small past-names">
        {past.names.slice(0, SHOW_NAMES).join(', ')}
        {extra > 0 && ` and ${extra} more`}
      </p>
      <dl className="past-grid">
        <div><dt>Bought for</dt><dd>{range(past.bought)}</dd></div>
        <div><dt>Sold for</dt><dd>{range(past.soldFor)}</dd></div>
        <div><dt>Avg days to sell</dt><dd>{fmtDays(past.avgDays)}</dd></div>
        <div>
          <dt>Avg profit</dt>
          <dd className={past.avgProfit == null ? '' : past.avgProfit < 0 ? 'neg' : 'pos'}>
            {past.avgProfit == null ? '—' : moneyOrLoss(Math.round(past.avgProfit))}
          </dd>
        </div>
      </dl>
    </div>
  )
}
