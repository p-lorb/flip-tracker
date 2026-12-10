import { useState } from 'react'
import { dateToTimestamp, peso, todayISO, toNumberOrNull } from '../format'
import Modal from './Modal'

export default function SellDialog({ item, onClose, onConfirm }) {
  const [price, setPrice] = useState(item.list_price ?? '')
  const [fees, setFees] = useState('0')
  const [soldOn, setSoldOn] = useState('marketplace')
  const [date, setDate] = useState(todayISO())
  const [busy, setBusy] = useState(false)

  const priceNum = toNumberOrNull(price)
  const feesNum = toNumberOrNull(fees) ?? 0
  const profit = priceNum == null ? null : priceNum - feesNum - Number(item.cost_basis)

  async function submit(e) {
    e.preventDefault()
    if (priceNum == null) return
    setBusy(true)
    // Noon Manila time avoids the date shifting a day when stored in UTC
    const soldAt = dateToTimestamp(date)
    await onConfirm({
      status: 'sold',
      sold_price: priceNum,
      sell_fees: feesNum,
      sold_on: soldOn,
      sold_at: soldAt,
      listed_at: item.listed_at || soldAt,
    })
    setBusy(false)
  }

  return (
    <Modal title={`Sold: ${item.name}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="row">
          <label>
            Final price
            <input type="number" step="0.01" min="0" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required />
          </label>
          <label>
            Fees you paid
            <input type="number" step="0.01" min="0" inputMode="decimal" value={fees} onChange={(e) => setFees(e.target.value)} />
          </label>
        </div>
        <p className="muted small">Fees = anything you shouldered to close the sale, like shipping you paid or a meetup fare.</p>
        <div className="row">
          <label>
            Sold on
            <select value={soldOn} onChange={(e) => setSoldOn(e.target.value)}>
              <option value="marketplace">FB Marketplace</option>
              <option value="carousell">Carousell</option>
              <option value="direct">Direct / friend</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
        </div>

        <div className="profit-preview">
          <span>Cost {peso(item.cost_basis)}</span>
          <strong className={profit < 0 ? 'neg' : 'pos'}>Profit {peso(profit)}</strong>
        </div>

        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy || priceNum == null}>{busy ? 'Saving…' : 'Confirm sale'}</button>
        </div>
      </form>
    </Modal>
  )
}
