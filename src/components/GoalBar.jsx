import { Pencil } from 'lucide-react'
import { fmtMonth, moneyOrLoss, peso } from '../format'

// This month's profit against the monthly goal
export default function GoalBar({ month, profit, goal, onEdit }) {
  const reached = Math.max(profit, 0)
  const pct = goal > 0 ? Math.round((reached / goal) * 100) : 0
  const left = goal - reached

  return (
    <div className="goal">
      <div className="goal-head">
        <span className="label">{fmtMonth(month)} goal</span>
        <button type="button" className="text-btn" onClick={onEdit} aria-label="Edit monthly goal">
          <Pencil size={14} aria-hidden="true" /> Edit
        </button>
      </div>
      <p className="goal-text">
        <strong className={profit < 0 ? 'neg' : ''}>{moneyOrLoss(profit)}</strong>
        <span className="muted"> of {peso(goal)} · {pct}%</span>
      </p>
      <div
        className="goal-track"
        role="progressbar"
        aria-label="Profit this month toward the goal"
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-valuenow={Math.min(reached, goal)}
        aria-valuetext={`${moneyOrLoss(profit)} of ${peso(goal)}, ${pct}%`}
      >
        <span style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <p className="muted small">{left > 0 ? `${peso(left)} to go` : 'Goal reached'}</p>
    </div>
  )
}
