import { useState } from 'react'
import { supabase } from '../supabase'
import { toNumberOrNull } from '../format'
import Modal from './Modal'

export default function GoalForm({ goal, onClose, onSaved }) {
  const [amount, setAmount] = useState(String(goal))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(e) {
    e.preventDefault()
    const n = toNumberOrNull(amount)
    if (!n || n <= 0) return setError('Goal must be more than 0.')
    setBusy(true)
    setError('')
    const { error } = await supabase
      .from('flip_settings')
      .upsert({ key: 'monthly_goal', value: n, updated_at: new Date().toISOString() })
    setBusy(false)
    if (error) setError(error.message)
    else onSaved(n)
  }

  return (
    <Modal title="Monthly profit goal" onClose={onClose}>
      <form className="form" onSubmit={save}>
        <label>
          Goal per month (₱)
          <input type="number" step="1" min="1" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
        </label>
        <p className="muted small">Saved to your account, so it's the same on your phone and PC.</p>
        {error && <p className="error-text">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save goal'}</button>
        </div>
      </form>
    </Modal>
  )
}
