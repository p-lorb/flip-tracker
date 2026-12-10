import { signedPeso } from '../format'

// "+₱381 · 119%" where margin = profit / cost. Green if positive, red if negative.
export default function ProfitPill({ profit, cost, label }) {
  if (profit === null || profit === undefined || !Number.isFinite(Number(profit))) return null
  const p = Number(profit)
  const c = Number(cost)
  const pct = c > 0 ? Math.round((p / c) * 100) : null
  const margin = pct === null ? null : `${pct < 0 ? '−' : ''}${Math.abs(pct)}%`
  return (
    <span className="profit-wrap">
      {label && <span className="pill-label">{label}</span>}
      <span className={p < 0 ? 'pill neg' : 'pill pos'}>{[signedPeso(p), margin].filter(Boolean).join(' · ')}</span>
    </span>
  )
}
