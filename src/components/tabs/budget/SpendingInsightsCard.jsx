import { useMemo } from 'react'
import Card from '../../shared/Card'
import { formatCurrency } from '../../../utils/helpers'
import { CHART_COLORS } from './BudgetHealthCard'

// ── Spending Insights Card ─────────────────────────────────────────────────────
// Total / per-person / per-day metrics plus a category breakdown, all derived
// from the actual spending log (not budget limits).
export default function SpendingInsightsCard({ spendingLog, travelerCount, currency, tripDays }) {
  const insights = useMemo(() => {
    const total = spendingLog.reduce((s, e) => s + (Number(e.amount) || 0), 0)

    const byCategory = {}
    spendingLog.forEach(e => {
      const key = e.category || 'Uncategorized'
      byCategory[key] = (byCategory[key] || 0) + (Number(e.amount) || 0)
    })
    const categories = Object.entries(byCategory)
      .map(([name, amount]) => ({ name, amount, pct: total > 0 ? (amount / total) * 100 : 0 }))
      .sort((a, b) => b.amount - a.amount)

    return { total, categories }
  }, [spendingLog])

  if (insights.total <= 0) return null

  const perPerson = insights.total / (travelerCount || 1)
  const perDay = tripDays > 0 ? insights.total / tripDays : 0

  const metric = (label, value, sub) => (
    <div className="bg-bg-secondary/50 rounded-[var(--radius-md)] p-3">
      <div className="text-[10px] uppercase tracking-wider text-text-muted font-bold mb-1">{label}</div>
      <div className="text-lg font-heading font-semibold text-text-primary tabular-nums leading-tight">{value}</div>
      {sub && <div className="text-[11px] text-text-muted mt-0.5">{sub}</div>}
    </div>
  )

  return (
    <Card className="border-border bg-bg-card p-4">
      <h3 className="font-heading font-semibold text-sm text-text-primary text-balance mb-3">Spending Insights</h3>

      <div className="grid grid-cols-3 gap-2 mb-4">
        {metric('Total', formatCurrency(Math.round(insights.total), currency))}
        {metric('Per person', formatCurrency(Math.round(perPerson), currency), travelerCount > 1 ? `${travelerCount} travelers` : null)}
        {metric('Per day', perDay > 0 ? formatCurrency(Math.round(perDay), currency) : '—', tripDays > 0 ? `${tripDays} days` : 'Set dates')}
      </div>

      <div className="space-y-3">
        {insights.categories.map((cat, i) => {
          const color = CHART_COLORS[i % CHART_COLORS.length]
          return (
            <div key={cat.name}>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-text-secondary truncate pr-2">{cat.name}</span>
                <span className="text-text-muted tabular-nums shrink-0">
                  {formatCurrency(Math.round(cat.amount), currency)} · {Math.round(cat.pct)}%
                </span>
              </div>
              <div className="h-1.5 bg-bg-secondary rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${cat.pct}%`, backgroundColor: color }} />
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
