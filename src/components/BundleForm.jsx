import { useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { peso, todayISO, toNumberOrNull } from '../format'
import Modal from './Modal'

const emptyRow = () => ({ name: '', brand: '', category: '', expected: '' })

// Splits the total cost across items based on each item's expected selling price.
// The last item takes the rounding remainder so the split always adds up exactly.
export function splitCost(total, expectedPrices) {
  const sum = expectedPrices.reduce((a, b) => a + b, 0)
  if (!sum || !total) return expectedPrices.map(() => 0)
  let used = 0
  return expectedPrices.map((p, i) => {
    if (i === expectedPrices.length - 1) return Math.round((total - used) * 100) / 100
    const share = Math.round(((total * p) / sum) * 100) / 100
    used += share
    return share
  })
}

export default function BundleForm({ items, onClose, onSaved }) {
  const [lot, setLot] = useState({
    seller: '', platform: 'marketplace', bought_at: todayISO(),
    item_cost: '', shipping_fee: '', other_fees: '', notes: '',
  })
  const [rows, setRows] = useState([emptyRow(), emptyRow()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const categories = useMemo(
    () => [...new Set(items.map((i) => i.category).filter(Boolean))].sort(),
    [items]
  )

  const total =
    (toNumberOrNull(lot.item_cost) ?? 0) +
    (toNumberOrNull(lot.shipping_fee) ?? 0) +
    (toNumberOrNull(lot.other_fees) ?? 0)

  const filledRows = rows.filter((r) => r.name.trim())
  const shares = splitCost(total, filledRows.map((r) => toNumberOrNull(r.expected) ?? 0))

  const setLotField = (k) => (e) => setLot((l) => ({ ...l, [k]: e.target.value }))
  const setRow = (i, k) => (e) =>
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, [k]: e.target.value } : r)))

  async function save(e) {
    e.preventDefault()
    setError('')
    if (filledRows.length === 0) return setError('Add at least one item.')
    if (filledRows.some((r) => !toNumberOrNull(r.expected))) {
      return setError('Every item needs an expected selling price so the cost can be split.')
    }
    setBusy(true)

    const { data: lotRow, error: lotErr } = await supabase
      .from('flip_lots')
      .insert({
        seller: lot.seller.trim() || null,
        platform: lot.platform,
        bought_at: lot.bought_at,
        item_cost: toNumberOrNull(lot.item_cost) ?? 0,
        shipping_fee: toNumberOrNull(lot.shipping_fee) ?? 0,
        other_fees: toNumberOrNull(lot.other_fees) ?? 0,
        notes: lot.notes.trim() || null,
      })
      .select('id')
      .single()

    if (lotErr) {
      setBusy(false)
      return setError(lotErr.message)
    }

    const { error: itemErr } = await supabase.from('flip_items').insert(
      filledRows.map((r, i) => ({
        lot_id: lotRow.id,
        name: r.name.trim(),
        brand: r.brand.trim() || null,
        category: r.category.trim().toLowerCase() || null,
        condition: 'used',
        cost_basis: shares[i],
        list_price: toNumberOrNull(r.expected),
        status: 'bought',
        bought_at: lot.bought_at,
      }))
    )

    setBusy(false)
    if (itemErr) {
      // Remove the empty lot so a retry doesn't leave a duplicate behind
      await supabase.from('flip_lots').delete().eq('id', lotRow.id)
      return setError(itemErr.message)
    }
    onSaved()
  }

  return (
    <Modal title="Bundle buy" onClose={onClose}>
      <form className="form" onSubmit={save}>
        <p className="muted small">
          For buys with more than one item, like a G102 + M185 pair. The total cost gets split by expected selling price.
        </p>
        <div className="row">
          <label>
            Seller
            <input value={lot.seller} onChange={setLotField('seller')} placeholder="optional" />
          </label>
          <label>
            Date
            <input type="date" value={lot.bought_at} onChange={setLotField('bought_at')} required />
          </label>
        </div>
        <div className="row three">
          <label>
            Items price
            <input type="number" step="0.01" min="0" inputMode="decimal" value={lot.item_cost} onChange={setLotField('item_cost')} required />
          </label>
          <label>
            Shipping
            <input type="number" step="0.01" min="0" inputMode="decimal" value={lot.shipping_fee} onChange={setLotField('shipping_fee')} />
          </label>
          <label>
            Other fees
            <input type="number" step="0.01" min="0" inputMode="decimal" value={lot.other_fees} onChange={setLotField('other_fees')} />
          </label>
        </div>
        <p className="total-line">Total cost: <strong>{peso(total)}</strong></p>

        <h3 className="subhead">Items in this bundle</h3>
        <datalist id="bundle-cat-list">
          {categories.map((c) => <option key={c} value={c} />)}
        </datalist>
        {rows.map((r, i) => {
          const shareIdx = filledRows.indexOf(r)
          return (
            <div className="bundle-row" key={i}>
              <div className="row">
                <label>
                  Name
                  <input value={r.name} onChange={setRow(i, 'name')} placeholder={i === 0 ? 'G102' : 'M185'} />
                </label>
                <label>
                  Expected price
                  <input type="number" step="0.01" min="0" inputMode="decimal" value={r.expected} onChange={setRow(i, 'expected')} />
                </label>
              </div>
              <div className="row">
                <label>
                  Brand
                  <input value={r.brand} onChange={setRow(i, 'brand')} />
                </label>
                <label>
                  Category
                  <input value={r.category} onChange={setRow(i, 'category')} list="bundle-cat-list" />
                </label>
              </div>
              <p className="muted small">
                Cost share: <strong>{shareIdx >= 0 ? peso(shares[shareIdx]) : '—'}</strong>
                {rows.length > 1 && (
                  <button type="button" className="link" onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))}>
                    remove
                  </button>
                )}
              </p>
            </div>
          )
        })}
        <button type="button" className="btn ghost small" onClick={() => setRows((rs) => [...rs, emptyRow()])}>
          + Add another item
        </button>

        <label>
          Notes
          <input value={lot.notes} onChange={setLotField('notes')} placeholder="e.g. J&T pickup" />
        </label>

        {error && <p className="error-text">{error}</p>}

        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save bundle'}</button>
        </div>
      </form>
    </Modal>
  )
}
