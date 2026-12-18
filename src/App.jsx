import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, missingEnv } from './supabase'
import Login from './components/Login'
import Inventory from './components/Inventory'
import Dashboard from './components/Dashboard'
import ItemForm from './components/ItemForm'
import BundleForm from './components/BundleForm'
import SellDialog from './components/SellDialog'
import WithdrawalForm from './components/WithdrawalForm'
import BuyCheck from './components/BuyCheck'
import GoalForm from './components/GoalForm'
import ReserveDialog from './components/ReserveDialog'
import { usePhotoUrls } from './photos'
import { BUYER_FIELDS, DEFAULT_MONTHLY_GOAL, STATUS_LABEL, dateToTimestamp, previousValues, fmtDate, peso, signedPeso, thisMonthStats } from './format'

const UNDO_MS = 6000

const EXTRA_COLUMNS = [...BUYER_FIELDS, 'photo_path'].join(',')

export default function App() {
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [items, setItems] = useState([])
  const [withdrawals, setWithdrawals] = useState([])
  const [withdrawalOpen, setWithdrawalOpen] = useState(false)
  const [buyCheckOpen, setBuyCheckOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('inventory')
  const [editing, setEditing] = useState(null) // null = closed, {} = new item, item = edit
  const [bundleOpen, setBundleOpen] = useState(false)
  const [selling, setSelling] = useState(null)
  const [reserving, setReserving] = useState(null)
  // True once the buyer/meetup/photo migration has been run; until then those parts stay hidden
  const [extras, setExtras] = useState(false)
  const [toast, setToast] = useState(null) // { text, undo? }
  const toastTimer = useRef(null)
  const [goal, setGoal] = useState(DEFAULT_MONTHLY_GOAL)
  const [goalOpen, setGoalOpen] = useState(false)
  const [pop, setPop] = useState(null) // { id, text, loss }
  const popTimer = useRef(null)

  const month = useMemo(() => thisMonthStats(items), [items])
  const photoUrls = usePhotoUrls(items, extras)

  // Short "+₱395 profit" pop after a sale; CSS keeps it still for reduced-motion users
  const showPop = useCallback((profit) => {
    clearTimeout(popTimer.current)
    setPop({ id: Date.now(), text: `${signedPeso(profit)} ${profit < 0 ? 'loss' : 'profit'}`, loss: profit < 0 })
    popTimer.current = setTimeout(() => setPop(null), 1800)
  }, [])

  // With an undo function the toast shows an Undo button and stays up a little longer
  const showToast = useCallback((text, undo = null) => {
    clearTimeout(toastTimer.current)
    setToast({ text, undo, show: true })
    // Hide but keep the text, so it fades out instead of going blank
    toastTimer.current = setTimeout(() => setToast((t) => t && { ...t, undo: null, show: false }), undo ? UNDO_MS : 2500)
  }, [])

  useEffect(() => () => {
    clearTimeout(toastTimer.current)
    clearTimeout(popTimer.current)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const [itemsRes, withdrawalsRes, goalRes, extrasRes] = await Promise.all([
      supabase
        .from('flip_item_stats')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('flip_withdrawals')
        .select('*')
        .order('taken_at', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('flip_settings')
        .select('value')
        .eq('key', 'monthly_goal')
        .maybeSingle(),
      // Errors (and stays hidden) until the new columns exist in the view
      supabase.from('flip_item_stats').select(EXTRA_COLUMNS).limit(1),
    ])
    setExtras(!extrasRes.error)
    if (itemsRes.error) setError(itemsRes.error.message)
    else setItems(itemsRes.data || [])
    if (withdrawalsRes.error) setError((e) => e || `Withdrawals: ${withdrawalsRes.error.message}`)
    else setWithdrawals(withdrawalsRes.data || [])
    // Until flip_settings exists (or if it fails to load), the default goal is used quietly
    const savedGoal = Number(goalRes.data?.value)
    if (!goalRes.error && savedGoal > 0) setGoal(savedGoal)
    setLoading(false)
  }, [])

  useEffect(() => {
    if (session) load()
  }, [session, load])

  async function updateItem(id, patch) {
    setError('')
    const { error } = await supabase.from('flip_items').update(patch).eq('id', id)
    if (error) {
      setError(error.message)
      return false
    }
    await load()
    return true
  }

  // Puts back the values saved before a change
  async function undoChange(id, prev) {
    clearTimeout(toastTimer.current)
    setToast((t) => t && { ...t, undo: null, show: false })
    if (await updateItem(id, prev)) showToast('Undone')
  }

  // Saves a change to an item and offers Undo in the toast
  async function changeItem(item, patch, message) {
    const prev = previousValues(item, patch)
    const ok = await updateItem(item.id, patch)
    if (ok) showToast(message, () => undoChange(item.id, prev))
    return ok
  }

  async function quickStatus(item, status, extraPatch = null) {
    if (status === 'sold') {
      setSelling(item)
      return
    }
    // Reserving asks for optional buyer details first
    if (status === 'reserved' && extras && !extraPatch) {
      setReserving(item)
      return
    }
    const patch = { status, ...extraPatch }
    // Buyer details belong to the reservation: clear them when it ends without a sale
    if (extras && status !== 'reserved' && BUYER_FIELDS.some((k) => item[k] != null)) {
      for (const k of BUYER_FIELDS) patch[k] = null
    }
    if (status === 'listed' && !item.listed_at) patch.listed_at = new Date().toISOString()
    // Undoing a sale clears the sale fields so profit stays correct
    if (item.status === 'sold') {
      patch.sold_at = null
      patch.sold_price = null
      patch.sell_fees = 0
      patch.sold_on = null
    }
    await changeItem(item, patch, item.status === 'sold' ? 'Sale undone' : `Marked ${STATUS_LABEL[status].toLowerCase()}`)
  }

  async function relistItem(item, date) {
    const patch = {
      listed_at: dateToTimestamp(date),
      repost_count: (Number(item.repost_count) || 0) + 1,
    }
    return changeItem(item, patch, 'Item relisted')
  }

  async function deleteWithdrawal(w) {
    if (!window.confirm(`Delete the ${peso(w.amount)} withdrawal from ${fmtDate(w.taken_at)}?`)) return
    setError('')
    const { error } = await supabase.from('flip_withdrawals').delete().eq('id', w.id)
    if (error) return setError(error.message)
    await load()
    showToast('Withdrawal deleted')
  }

  if (missingEnv) {
    return (
      <div className="center-screen">
        <div className="card narrow">
          <h1 className="brand"><img src="/favicon.svg" alt="" width="28" height="28" /> Flip Tracker</h1>
          <p>Missing Supabase settings.</p>
          <p className="muted">
            Copy <code>.env.example</code> to <code>.env</code>, add your Supabase URL and anon key,
            then restart <code>npm run dev</code>.
          </p>
        </div>
      </div>
    )
  }

  if (!authReady) return <div className="center-screen muted">Loading…</div>
  if (!session) return <Login />

  return (
    <div className="app">
      <header className="topbar">
        <h1 className="brand"><img src="/favicon.svg" alt="" width="28" height="28" /> Flip Tracker</h1>
        <div className="topbar-actions">
          <button className="btn secondary small" onClick={() => setBuyCheckOpen(true)}>Buy check</button>
          <button className="btn ghost small" onClick={() => supabase.auth.signOut()}>
            Log out
          </button>
        </div>
      </header>

      <nav className="tabs">
        <button className={tab === 'inventory' ? 'tab active' : 'tab'} onClick={() => setTab('inventory')}>
          Inventory
        </button>
        <button className={tab === 'dashboard' ? 'tab active' : 'tab'} onClick={() => setTab('dashboard')}>
          Dashboard
        </button>
      </nav>

      {error && (
        <div className="error-box">
          {error}
          <button className="btn ghost small" onClick={load}>Retry</button>
        </div>
      )}

      <main>
        {tab === 'inventory' ? (
          <Inventory
            items={items}
            loading={loading}
            onEdit={(item) => setEditing(item)}
            onQuickStatus={quickStatus}
            onRelist={relistItem}
            onToast={showToast}
            extras={extras}
            photoUrls={photoUrls}
            month={month}
            goal={goal}
            onEditGoal={() => setGoalOpen(true)}
          />
        ) : (
          <Dashboard
            items={items}
            withdrawals={withdrawals}
            onEdit={(item) => setEditing(item)}
            onAddWithdrawal={() => setWithdrawalOpen(true)}
            onDeleteWithdrawal={deleteWithdrawal}
            month={month}
            goal={goal}
            onEditGoal={() => setGoalOpen(true)}
          />
        )}
      </main>

      <div className="fab-row">
        <button className="btn secondary" onClick={() => setBundleOpen(true)}>+ Bundle buy</button>
        <button className="btn primary" onClick={() => setEditing({})}>+ Item</button>
      </div>

      {editing && (
        <ItemForm
          item={editing}
          items={items}
          extras={extras}
          photoUrls={photoUrls}
          onClose={() => setEditing(null)}
          onSaved={async (action, prev) => {
            const id = editing.id
            setEditing(null)
            await load()
            // A status change made in the form can be undone too (deletes can't)
            if (action === 'deleted') showToast('Deleted')
            else if (prev) showToast('Saved', () => undoChange(id, prev))
            else showToast('Saved')
          }}
        />
      )}

      {bundleOpen && (
        <BundleForm
          items={items}
          onClose={() => setBundleOpen(false)}
          onSaved={async () => {
            setBundleOpen(false)
            await load()
            showToast('Bundle saved')
          }}
        />
      )}

      {selling && (
        <SellDialog
          item={selling}
          onClose={() => setSelling(null)}
          onConfirm={async (patch) => {
            const ok = await changeItem(selling, patch, 'Marked sold')
            if (ok) {
              setSelling(null)
              showPop(patch.sold_price - patch.sell_fees - Number(selling.cost_basis))
            }
          }}
        />
      )}

      {reserving && (
        <ReserveDialog
          item={reserving}
          onClose={() => setReserving(null)}
          onConfirm={async (details) => {
            await quickStatus(reserving, 'reserved', details || {})
            setReserving(null)
          }}
        />
      )}

      {withdrawalOpen && (
        <WithdrawalForm
          onClose={() => setWithdrawalOpen(false)}
          onSaved={async () => {
            setWithdrawalOpen(false)
            await load()
            showToast('Withdrawal added')
          }}
        />
      )}

      {buyCheckOpen && (
        <BuyCheck
          items={items}
          onClose={() => setBuyCheckOpen(false)}
          onBought={(prefill) => {
            setBuyCheckOpen(false)
            setEditing(prefill)
          }}
        />
      )}

      {goalOpen && (
        <GoalForm
          goal={goal}
          onClose={() => setGoalOpen(false)}
          onSaved={(n) => {
            setGoal(n)
            setGoalOpen(false)
            showToast('Goal saved')
          }}
        />
      )}

      {pop && (
        <div key={pop.id} className={pop.loss ? 'profit-pop loss' : 'profit-pop'} role="status">
          {pop.text}
        </div>
      )}

      <div className={['toast', toast?.show && 'show', toast?.undo && 'has-undo'].filter(Boolean).join(' ')} role="status" aria-live="polite">
        {toast?.text}
        {toast?.undo && (
          <button type="button" className="toast-undo" onClick={toast.undo}>Undo</button>
        )}
      </div>
    </div>
  )
}
