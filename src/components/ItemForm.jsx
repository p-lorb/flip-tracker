import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera } from 'lucide-react'
import { supabase } from '../supabase'
import { BUYER_FIELDS, STATUSES, STATUS_LABEL, previousValues, dateToTimestamp, fmtDate, toDateInput, todayISO, toNumberOrNull } from '../format'
import Modal from './Modal'
import PhotoLightbox from './PhotoLightbox'
import { compressImage, deletePhoto, uploadPhoto } from '../photos'
import BuyerFields, { buyerForm, buyerPayload } from './BuyerFields'

const EDITABLE = [
  'name', 'brand', 'category', 'condition', 'cost_basis', 'status',
  'list_price', 'floor_price', 'checks_passed', 'test_notes', 'notes', 'listing_text',
]

export default function ItemForm({ item, items, extras, photoUrls = {}, onClose, onSaved }) {
  const isNew = !item.id
  const wasSold = item.status === 'sold'
  const [form, setForm] = useState(() => {
    const base = {
      name: '', brand: '', category: '', condition: 'used', cost_basis: '',
      status: 'bought', list_price: '', floor_price: '', checks_passed: false,
      test_notes: '', notes: '', listing_text: '',
      // New items default to today; old items with an unknown date stay empty
      bought_at: isNew ? todayISO() : toDateInput(item.bought_at),
      sold_price: item.sold_price ?? '',
      sell_fees: item.sell_fees ?? '0',
      sold_on: item.sold_on || '',
      sold_at: toDateInput(item.sold_at),
    }
    for (const k of EDITABLE) if (item[k] !== undefined && item[k] !== null) base[k] = item[k]
    return base
  })
  const showSale = wasSold && form.status === 'sold'
  const [buyer, setBuyer] = useState(() => buyerForm(item))
  const showBuyer = extras && form.status === 'reserved'
  const [busy, setBusy] = useState(false)

  // Photo: a new one waiting to upload ({ blob, url }), or the saved one unless removed
  const [newPhoto, setNewPhoto] = useState(null)
  const [photoRemoved, setPhotoRemoved] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const [bigPhoto, setBigPhoto] = useState(false)
  const fileInput = useRef(null)
  const savedPhoto = !photoRemoved && item.photo_path ? item.photo_path : null
  const hasPhoto = Boolean(newPhoto || savedPhoto)
  const photoSrc = newPhoto?.url || (savedPhoto && photoUrls[savedPhoto]?.url) || null
  useEffect(() => () => newPhoto && URL.revokeObjectURL(newPhoto.url), [newPhoto])

  async function pickPhoto(e) {
    const file = e.target.files?.[0]
    e.target.value = '' // picking the same file again still fires onChange
    if (!file) return
    setPreparing(true)
    setError('')
    try {
      const blob = await compressImage(file)
      setNewPhoto({ blob, url: URL.createObjectURL(blob) })
    } catch (err) {
      setError(err.message)
    }
    setPreparing(false)
  }

  function removePhoto() {
    setNewPhoto(null)
    setPhotoRemoved(true)
  }
  const [error, setError] = useState('')

  const categories = useMemo(
    () => [...new Set(items.map((i) => i.category).filter(Boolean))].sort(),
    [items]
  )

  const set = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setError('')

    const payload = {
      name: form.name.trim(),
      brand: form.brand.trim() || null,
      category: form.category.trim().toLowerCase() || null,
      condition: form.condition.trim() || null,
      cost_basis: toNumberOrNull(form.cost_basis) ?? 0,
      status: form.status,
      list_price: toNumberOrNull(form.list_price),
      floor_price: toNumberOrNull(form.floor_price),
      checks_passed: form.checks_passed,
      test_notes: form.test_notes.trim() || null,
      notes: form.notes.trim() || null,
      bought_at: form.bought_at || null,
    }

    // Listing text is kept exactly as pasted (line breaks and all); blank means none.
    // Only sent when it changed, so saving still works before the listing_text column exists.
    const listing = form.listing_text.trim() ? form.listing_text : null
    if (listing !== (item.listing_text?.trim() ? item.listing_text : null)) payload.listing_text = listing

    // Buyer details live with the reservation: kept when sold, cleared when it goes back
    if (showBuyer) Object.assign(payload, buyerPayload(buyer))
    else if (extras && form.status !== 'sold' && BUYER_FIELDS.some((k) => item[k] != null)) {
      for (const k of BUYER_FIELDS) payload[k] = null
    }

    if (showSale) {
      payload.sold_price = toNumberOrNull(form.sold_price)
      payload.sell_fees = toNumberOrNull(form.sell_fees) ?? 0
      payload.sold_on = form.sold_on || null
      payload.sold_at = dateToTimestamp(form.sold_at)
    } else if (wasSold) {
      // Moving a sold item to another status clears the sale, same as "Undo sale"
      payload.sold_price = null
      payload.sell_fees = 0
      payload.sold_on = null
      payload.sold_at = null
    }

    const now = new Date().toISOString()
    if (['listed', 'reserved'].includes(payload.status) && !item.listed_at) payload.listed_at = now
    // A price change on an existing listing resets the "drop price?" timer
    if (!isNew && item.list_price != null && Number(item.list_price) !== payload.list_price) {
      payload.price_changed_at = now
    }
    if (payload.status === 'sold' && !wasSold) {
      setError('Use the "Sold" button on the item card so the sale price and fees get recorded.')
      setBusy(false)
      return
    }

    // Status changes on an existing item can be undone from the toast (the photo is left as it is)
    const prev = !isNew && payload.status !== item.status
      ? previousValues(item, payload)
      : null

    // Upload a new photo first; the old file is only deleted once the item has saved
    let uploaded = null
    if (extras && newPhoto) {
      try {
        uploaded = await uploadPhoto(newPhoto.blob)
      } catch (err) {
        setError(err.message)
        setBusy(false)
        return
      }
      payload.photo_path = uploaded
    } else if (extras && photoRemoved && item.photo_path) {
      payload.photo_path = null
    }

    const query = isNew
      ? supabase.from('flip_items').insert(payload)
      : supabase.from('flip_items').update(payload).eq('id', item.id)
    const { error } = await query
    setBusy(false)
    if (error) await deletePhoto(uploaded)
    else if ('photo_path' in payload && item.photo_path) await deletePhoto(item.photo_path)
    if (error) {
      setError(/listing_text/.test(error.message)
        ? 'Listing text can\'t be saved until the listing_text SQL has been run in Supabase. Clear the Listing box to save the rest.'
        : error.message)
    } else onSaved('saved', prev)
  }

  async function remove() {
    if (!window.confirm(`Delete "${item.name}"? This can't be undone.`)) return
    setBusy(true)
    const { error } = await supabase.from('flip_items').delete().eq('id', item.id)
    if (!error) await deletePhoto(item.photo_path)
    setBusy(false)
    if (error) setError(error.message)
    else onSaved('deleted')
  }

  return (
    <Modal title={isNew ? 'New item' : 'Edit item'} onClose={onClose}>
      <form onSubmit={save} className="form">
        {extras && (
          <div className="photo-field">
            {hasPhoto && (
              photoSrc
                ? (
                  <button type="button" className="photo-preview" onClick={() => setBigPhoto(true)} aria-label="Open photo larger">
                    <img src={photoSrc} alt="" />
                  </button>
                )
                : <span className="photo-preview loading" aria-label="Loading photo" />
            )}
            <div className="photo-actions">
              <button type="button" className="btn secondary small" onClick={() => fileInput.current?.click()} disabled={preparing}>
                <Camera size={15} aria-hidden="true" /> {preparing ? 'Preparing…' : hasPhoto ? 'Change photo' : 'Add photo'}
              </button>
              {hasPhoto && <button type="button" className="btn ghost small" onClick={removePhoto}>Remove</button>}
            </div>
            <input ref={fileInput} type="file" accept="image/*" className="visually-hidden" tabIndex={-1} onChange={pickPhoto} />
          </div>
        )}
        <label>
          Name
          <input value={form.name} onChange={set('name')} required placeholder="e.g. G102" />
        </label>
        <div className="row">
          <label>
            Brand
            <input value={form.brand} onChange={set('brand')} placeholder="Logitech" />
          </label>
          <label>
            Category
            <input value={form.category} onChange={set('category')} list="cat-list" placeholder="mouse" />
            <datalist id="cat-list">
              {categories.map((c) => <option key={c} value={c} />)}
            </datalist>
          </label>
        </div>
        <div className="row">
          <label>
            Condition
            <select value={form.condition} onChange={set('condition')}>
              <option value="used">Used</option>
              <option value="new">New</option>
              <option value="for parts">For parts</option>
            </select>
          </label>
          <label>
            Status
            <select value={form.status} onChange={set('status')}>
              {STATUSES.map((s) => (
                <option key={s} value={s} disabled={s === 'sold' && item.status !== 'sold'}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="row three">
          <label>
            Cost (all-in)
            <input type="number" step="0.01" min="0" inputMode="decimal" value={form.cost_basis} onChange={set('cost_basis')} required />
          </label>
          <label>
            List price
            <input type="number" step="0.01" min="0" inputMode="decimal" value={form.list_price} onChange={set('list_price')} />
          </label>
          <label>
            Floor
            <input type="number" step="0.01" min="0" inputMode="decimal" value={form.floor_price} onChange={set('floor_price')} />
          </label>
        </div>
        {showBuyer && (
          <div className="form-section">
            <span className="label">Buyer · only you can see this</span>
            <BuyerFields value={buyer} onChange={setBuyer} />
          </div>
        )}
        <label>
          Bought on
          <input type="date" value={form.bought_at} onChange={set('bought_at')} />
          <DateInWords value={form.bought_at} />
        </label>
        {showSale && (
          <>
            <div className="row">
              <label>
                Sold price
                <input type="number" step="0.01" min="0" inputMode="decimal" value={form.sold_price} onChange={set('sold_price')} required />
              </label>
              <label>
                Fees
                <input type="number" step="0.01" min="0" inputMode="decimal" value={form.sell_fees} onChange={set('sell_fees')} />
              </label>
            </div>
            <div className="row">
              <label>
                Sold on
                <select value={form.sold_on} onChange={set('sold_on')}>
                  <option value="">—</option>
                  <option value="marketplace">FB Marketplace</option>
                  <option value="carousell">Carousell</option>
                  <option value="direct">Direct / friend</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label>
                Sold date
                <input type="date" value={form.sold_at} onChange={set('sold_at')} />
                <DateInWords value={form.sold_at} />
              </label>
            </div>
          </>
        )}
        <label className="check">
          <input type="checkbox" checked={form.checks_passed} onChange={set('checks_passed')} />
          Tested and working
        </label>
        <label>
          Test notes
          <textarea rows="2" value={form.test_notes} onChange={set('test_notes')} placeholder="G Hub detected, no double click…" />
        </label>
        <label>
          Notes
          <textarea rows="2" value={form.notes} onChange={set('notes')} />
        </label>
        <label>
          Listing
          <textarea
            rows="6"
            className="listing-input"
            value={form.listing_text}
            onChange={set('listing_text')}
            placeholder="Paste the full post from Marketplace or Carousell. Copy listing copies it exactly."
          />
        </label>

        {error && <p className="error-text">{error}</p>}

        <div className="form-actions">
          {!isNew && (
            <button type="button" className="btn danger" onClick={remove} disabled={busy}>Delete</button>
          )}
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy || preparing}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
      {bigPhoto && photoSrc && <PhotoLightbox src={photoSrc} alt={form.name || 'Item photo'} onClose={() => setBigPhoto(false)} />}
    </Modal>
  )
}

// The date box follows the device's day/month order, so spell the date out: "Nov 2, 2026"
function DateInWords({ value }) {
  if (!value) return null
  return <span className="muted small date-words">{fmtDate(value)}</span>
}
