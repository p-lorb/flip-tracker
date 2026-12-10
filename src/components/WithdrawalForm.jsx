import { useState } from 'react'
import { supabase } from '../supabase'
import { todayISO, toNumberOrNull } from '../format'
import Modal from './Modal'

export default function WithdrawalForm({ onClose, onSaved }) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(todayISO())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(e) {
    e.preventDefault()
    const n = toNumberOrNull(amount)
    if (!n || n <= 0) return setError('Amount must be more than 0.')
    setBusy(true)
    setError('')
    const { error } = await supabase.from('flip_withdrawals').insert({
      amount: n,
      note: note.trim() || null,
      taken_at: date,
    })
    setBusy(false)
    if (error) setError(error.message)
    else onSaved()
  }

  return (
    <Modal title="Add withdrawal" onClose={onClose}>
      <form className="form" onSubmit={save}>
        <p className="muted small">Money you took out of the business for yourself.</p>
        <div className="row">
          <label>
            Amount
            <input type="number" step="0.01" min="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
          </label>
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
        </div>
        <label>
          Note
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="optional" />
        </label>

        {error && <p className="error-text">{error}</p>}

        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  )
}
