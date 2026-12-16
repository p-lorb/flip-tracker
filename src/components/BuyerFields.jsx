import { SHIPPING_PLACE, contactHref, dateTimeToTimestamp, fmtDate, fmtMeetup, toDateTimeInput } from '../format'

// Blank buyer form, or the item's saved details
export const buyerForm = (item = {}) => ({
  buyer_name: item.buyer_name || '',
  buyer_contact: item.buyer_contact || '',
  meetup_at: item.meetup_at ? toDateTimeInput(item.meetup_at) : '',
  meetup_place: item.meetup_place || '',
})

// Form values -> columns (empty boxes become null)
export const buyerPayload = (f) => ({
  buyer_name: f.buyer_name.trim() || null,
  buyer_contact: f.buyer_contact.trim() || null,
  meetup_at: dateTimeToTimestamp(f.meetup_at),
  meetup_place: f.meetup_place.trim() || null,
})

// Buyer name, contact, meetup time and place. Used by the Reserve dialog and the item form.
export default function BuyerFields({ value, onChange }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value })
  const shipping = value.meetup_place === SHIPPING_PLACE
  const href = contactHref(value.buyer_contact)
  const when = dateTimeToTimestamp(value.meetup_at)
  return (
    <div className="buyer-fields">
      <div className="row">
        <label>
          Buyer
          <input value={value.buyer_name} onChange={set('buyer_name')} placeholder="Name" autoComplete="off" />
        </label>
        <label>
          Contact
          <input value={value.buyer_contact} onChange={set('buyer_contact')} placeholder="m.me/… or 09…" autoComplete="off" />
          {href && (
            <a className="date-words contact-link" href={href} target="_blank" rel="noreferrer">
              {href.startsWith('tel:') ? 'Call or text' : 'Open chat'}
            </a>
          )}
        </label>
      </div>
      <label>
        {shipping ? 'Ship on' : 'Meetup'}
        <input type="datetime-local" value={value.meetup_at} onChange={set('meetup_at')} />
        {when && <span className="muted small date-words">{fmtMeetup(when)} · {fmtDate(when)}</span>}
      </label>
      <label>
        Place
        <input
          value={value.meetup_place}
          onChange={set('meetup_place')}
          placeholder="e.g. SM Bacoor"
          autoComplete="off"
        />
      </label>
      <div className="place-quick">
        <button
          type="button"
          className={shipping ? 'chip active' : 'chip'}
          aria-pressed={shipping}
          onClick={() => onChange({ ...value, meetup_place: shipping ? '' : SHIPPING_PLACE })}
        >
          {SHIPPING_PLACE}
        </button>
      </div>
    </div>
  )
}
