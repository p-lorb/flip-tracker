import { useState } from 'react'
import { peso, signedPeso, toNumberOrNull } from '../format'
import Modal from './Modal'

// Max buy price = what it can sell for − the profit you want − shipping
export default function BuyCheck({ onClose }) {
  const [sell, setSell] = useState('')
  const [target, setTarget] = useState('300')
  const [shipping, setShipping] = useState('69')

  const sellNum = toNumberOrNull(sell)
  const max = sellNum == null ? null : sellNum - (toNumberOrNull(target) ?? 0) - (toNumberOrNull(shipping) ?? 0)

  return (
    <Modal title="Buy check" onClose={onClose}>
      <div className="form">
        <label>
          Can sell for (₱)
          <input type="number" step="0.01" min="0" inputMode="decimal" value={sell} onChange={(e) => setSell(e.target.value)} autoFocus />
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

        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </Modal>
  )
}
