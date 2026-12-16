import { useState } from 'react'
import Modal from './Modal'
import BuyerFields, { buyerForm, buyerPayload } from './BuyerFields'

// Marking an item Reserved: buyer details are optional, so "Skip" reserves without them
export default function ReserveDialog({ item, onClose, onConfirm }) {
  const [form, setForm] = useState(() => buyerForm(item))
  const [busy, setBusy] = useState(false)

  async function submit(details) {
    setBusy(true)
    await onConfirm(details)
    setBusy(false)
  }

  return (
    <Modal title={`Reserved: ${item.name}`} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); submit(buyerPayload(form)) }}>
        <p className="muted small reserve-hint">Optional. Only you can see these, and they're cleared if the item goes back to listed.</p>
        <BuyerFields value={form} onChange={setForm} />
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={() => submit(null)} disabled={busy}>Skip</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Reserve'}</button>
        </div>
      </form>
    </Modal>
  )
}
