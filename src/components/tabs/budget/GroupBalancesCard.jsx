import { useState, useMemo } from 'react'
import Card from '../../shared/Card'
import { formatCurrency } from '../../../utils/helpers'
import AvatarCircle from '../../shared/AvatarCircle'
import { calculateBalances, simplifyDebts } from '../../../utils/splitwise'

const SMALL_SETTLE_COPY = [
  (from, to) => `${from} can just buy ${to} a coffee`,
  (from, to) => `Next drink is on ${from}`,
  (from, to) => `${from} can treat ${to} to dinner`,
  (from, to) => `${from} owes ${to} a snack run`,
  (from, to) => `${to} gets the next round from ${from}`,
]

function getSmallSettleCopy(from, to, tx) {
  const seed = `${tx.from}-${tx.to}-${Math.round(tx.amount * 100)}`
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return SMALL_SETTLE_COPY[hash % SMALL_SETTLE_COPY.length](from, to)
}

// ── Group Spend Card ──────────────────────────────────────────────────────────
export default function GroupBalancesCard({ spendingLog, travelers, currency }) {
  const balances = useMemo(() => calculateBalances(spendingLog, travelers), [spendingLog, travelers])
  const transactions = useMemo(() => simplifyDebts(balances), [balances])
  const [showSettle, setShowSettle] = useState(false)
  const coffeeThreshold = 250

  // Effective share per traveler — uses the splits map when available so
  // a group expense (e.g. 1 person pays for all) shows each person's real cost.
  // Falls back to attributing the full amount to the payer for single-person entries.
  const spent = useMemo(() => {
    const t = {}
    travelers.forEach(tr => { t[tr.id] = 0 })
    spendingLog.forEach(e => {
      const amount = e.amount || 0
      if (!amount) return
      if (e.splits && Object.keys(e.splits).length > 0) {
        // Use the explicit splits map — what each person actually owes for this expense
        Object.entries(e.splits).forEach(([id, share]) => {
          if (t[id] !== undefined) t[id] += Number(share) || 0
        })
      } else if (e.paidBy && t[e.paidBy] !== undefined) {
        // No splits map — single-person entry, attribute full amount to payer
        t[e.paidBy] += amount
      }
    })
    return t
  }, [spendingLog, travelers])

  const totalSpend = useMemo(() =>
    Object.values(spent).reduce((s, v) => s + v, 0)
  , [spent])

  const hasData = spendingLog.some(e => e.paidBy) && travelers.length > 0
  if (!hasData) return null

  return (
    <Card className="border-border bg-bg-card p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-heading font-semibold text-sm text-text-primary text-balance">Group Spend</h3>

        {transactions.length > 0 && (
          <button
            onClick={() => setShowSettle(p => !p)}
            className="text-[10px] font-bold uppercase tracking-wider text-accent hover:text-accent-hover transition-colors"
          >
            {showSettle ? 'Hide' : 'Settle up'}
          </button>
        )}
      </div>

      {/* Per-traveler spend with progress bar */}
      <div className="space-y-3 mb-4">
        {travelers.map(t => {
          const amount = spent[t.id] || 0
          const pct = totalSpend > 0 ? (amount / totalSpend) * 100 : 0
          return (
            <div key={t.id}>
              <div className="flex items-center gap-2.5 mb-1.5">
                <AvatarCircle profile={t} size={24} />
                <span className="flex-1 text-sm font-medium text-text-secondary truncate">{t.name?.split(' ')[0]}</span>
                <span className="text-sm font-mono font-bold tabular-nums text-text-primary">
                  {formatCurrency(Math.round(amount), currency)}
                </span>
              </div>
              <div className="h-1 bg-bg-secondary rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-accent/70 transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>

      <p className="text-[10px] text-text-muted border-t border-border/20 pt-3 font-semibold uppercase tracking-wider">
        Total: {formatCurrency(Math.round(totalSpend), currency)}
      </p>

      {showSettle && transactions.length > 0 && (
        <div className="mt-4 space-y-2 border-t border-border/20 pt-4 animate-in fade-in slide-in-from-top-1">
          {transactions.map((tx, i) => {
            const from = travelers.find(t => t.id === tx.from)?.name?.split(' ')[0] || '?'
            const to = travelers.find(t => t.id === tx.to)?.name?.split(' ')[0] || '?'
            const isSmallPhpSettle = currency === 'PHP' && tx.amount > 0 && tx.amount < coffeeThreshold
            const settleText = isSmallPhpSettle ? getSmallSettleCopy(from, to, tx) : `${from} → ${to}`
            return (
              <div key={i} className="flex items-center gap-2 py-2 px-3 bg-bg-secondary/50 rounded-[var(--radius-md)] text-xs border border-border/30">
                <span className="font-bold text-text-primary">{settleText}</span>
                <span className="ml-auto font-mono font-bold text-text-primary">
                  {isSmallPhpSettle ? '☕' : formatCurrency(Math.round(tx.amount), currency)}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
