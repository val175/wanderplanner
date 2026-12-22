import { useState, useMemo, useEffect } from 'react'
import Card from '../../shared/Card'
import { formatCurrency, formatDate } from '../../../utils/helpers'
import EmptyState from '../../shared/EmptyState'
import DatePicker from '../../shared/DatePicker'
import AvatarCircle from '../../shared/AvatarCircle'
import Select, { SelectItem } from '../../shared/Select'
import { hapticImpact } from '../../../utils/haptics'
import { Check, X, Pencil } from 'lucide-react'
import { CHART_COLORS } from './BudgetHealthCard'

export default function SpendingLogTable({ spendingLog, budget, travelers, currency, onAdd, onDelete, onEdit, search, onSearch, onShowScan, isReadOnly }) {
  const showPaidBy = travelers.length > 1
  const [editId, setEditId] = useState(null)
  const [editData, setEditData] = useState({})
  const [highlightedExpenseId, setHighlightedExpenseId] = useState(null)
  const [sortCol, setSortCol] = useState('date') // 'date' | 'description' | 'amount' | 'category' | 'payer'
  const [sortDir, setSortDir] = useState('desc') // 'asc' | 'desc'

  useEffect(() => {
    const handleHighlight = (e) => {
      const { tab, id } = e.detail
      if (tab === 'budget') {
        setHighlightedExpenseId(id)
        setTimeout(() => {
          const el = document.getElementById(`expense-${id}`)
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 100)
        setTimeout(() => setHighlightedExpenseId(null), 2000)
      }
    }
    window.addEventListener('highlight-item', handleHighlight)
    return () => window.removeEventListener('highlight-item', handleHighlight)
  }, [])

  const startEdit = (entry) => {
    setEditId(entry.id)
    setEditData({ description: entry.description, amount: entry.amount, category: entry.category })
  }
  const commitEdit = () => {
    if (onEdit && editId && editData.description?.trim() && Number(editData.amount) > 0) {
      onEdit(editId, { description: editData.description.trim(), amount: Number(editData.amount), category: editData.category })
    }
    setEditId(null)
  }

  const sortedAndFiltered = useMemo(() => {
    let result = spendingLog
    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter(e =>
        e.description?.toLowerCase().includes(q) || e.category?.toLowerCase().includes(q)
      )
    }

    return [...result].sort((a, b) => {
      let va, vb
      if (sortCol === 'description') {
        va = (a.description || '').toLowerCase(); vb = (b.description || '').toLowerCase()
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va)
      }
      if (sortCol === 'amount') {
        va = Number(a.amount) || 0; vb = Number(b.amount) || 0
        return sortDir === 'asc' ? va - vb : vb - va
      }
      if (sortCol === 'category') {
        va = (a.category || '').toLowerCase(); vb = (b.category || '').toLowerCase()
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va)
      }
      if (sortCol === 'payer') {
        va = travelers.find(t => t.id === a.paidBy)?.name || ''
        vb = travelers.find(t => t.id === b.paidBy)?.name || ''
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va)
      }
      // date (default)
      va = a.date ? new Date(a.date).getTime() : 0
      vb = b.date ? new Date(b.date).getTime() : 0
      return sortDir === 'asc' ? va - vb : vb - va
    })
  }, [spendingLog, search, sortCol, sortDir, travelers])

  function toggleSort(col) {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortCol(col); setSortDir('asc') }
    hapticImpact('light')
  }

  const SortIcon = ({ col }) => {
    if (sortCol !== col) return <svg className="w-3 h-3 opacity-25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12l7-7 7 7" /></svg>
    return sortDir === 'asc'
      ? <svg className="w-3 h-3 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
      : <svg className="w-3 h-3 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M12 5v14M5 12l7 7 7-7" /></svg>
  }

  return (
    <>
      {/* ── Mobile card view ── */}
      <div className="flex flex-col gap-3 md:hidden">
        {sortedAndFiltered.length === 0 && (
          <EmptyState
            compact
            emoji="🧾"
            title={search ? `No results for "${search}"` : 'No expenses yet'}
            subtitle={search ? 'Try another word.' : 'Log what you spend to see balances and budget health.'}
          />
        )}
        {sortedAndFiltered.map(entry => {
          const catEmoji = budget.find(c => c.name === entry.category)?.emoji || '💸'
          const paidByName = travelers.find(t => t.id === entry.paidBy)?.name?.split(' ')[0]
          const dateLabel = formatDate(entry.date)
          return (
            <div 
              id={`expense-${entry.id}`}
              key={entry.id} 
              className={`bg-bg-card border p-3 rounded-[var(--radius-md)] transition-all ${
                highlightedExpenseId === entry.id ? 'border-accent bg-accent/10 ring-2 ring-accent/30' : 'border-border'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-text-primary truncate">{entry.description}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[14px] font-mono font-bold text-text-primary tabular-nums">
                    {formatCurrency(entry.amount, currency)}
                  </span>
                  {onDelete && (
                    <button onClick={() => onDelete(entry.id)} aria-label="Delete expense" className="p-1.5 text-text-muted hover:text-danger touch-target">

                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                    </button>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-border/20">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-pill)] text-[11px] font-medium border border-border bg-bg-secondary text-text-secondary">
                  <span>{catEmoji}</span>
                  {entry.category}
                </span>
                <span className="flex-1" />
                <span className="text-[11px] text-text-muted">{dateLabel}</span>
                {entry.documentId && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-pill)] text-[11px] font-medium border border-accent/20 bg-accent/10 text-accent">
                    📄 Vault
                  </span>
                )}
                {showPaidBy && entry.paidBy && (
                  <div className="flex items-center gap-1 text-text-muted">
                    <AvatarCircle profile={travelers.find(t => t.id === entry.paidBy)} size={16} />
                    <span className="text-[11px] text-text-secondary">{paidByName}</span>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* ── Desktop table view ── */}
      <Card className="hidden md:block border-border bg-bg-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
             <tr className="border-b border-border/50">
               <th className={`py-2 px-3 w-[160px] text-left text-xs font-semibold uppercase tracking-wider text-text-muted select-none cursor-pointer hover:text-text-primary transition-colors`} onClick={() => toggleSort('date')}>
                 <div className="flex items-center gap-1 whitespace-nowrap">Date <SortIcon col="date" /></div>
               </th>
               <th className={`py-2 px-2 text-left text-xs font-semibold uppercase tracking-wider text-text-muted select-none`}>
                 <div className="flex items-center gap-1">Expense</div>
               </th>
               <th className={`py-2 px-2 text-right w-[120px] text-xs font-semibold uppercase tracking-wider text-text-muted select-none cursor-pointer hover:text-text-primary transition-colors`} onClick={() => toggleSort('amount')}>
                 <div className="flex items-center justify-end gap-1">Amount <SortIcon col="amount" /></div>
               </th>
               <th className={`py-2 px-2 w-[160px] text-left text-xs font-semibold uppercase tracking-wider text-text-muted select-none cursor-pointer hover:text-text-primary transition-colors`} onClick={() => toggleSort('category')}>
                 <div className="flex items-center gap-1">Category <SortIcon col="category" /></div>
               </th>
               {showPaidBy && (
                 <th className={`py-2 px-2 w-[140px] text-left text-xs font-semibold uppercase tracking-wider text-text-muted select-none cursor-pointer hover:text-text-primary transition-colors`} onClick={() => toggleSort('payer')}>
                   <div className="flex items-center gap-1">Payer <SortIcon col="payer" /></div>
                 </th>
               )}
              <th className="w-[80px]" />
            </tr>
          </thead>
          <tbody>

            {sortedAndFiltered.length === 0 && (
              <tr>
                <td colSpan={showPaidBy ? 6 : 5} className="py-10 text-center text-text-muted">
                  {search ? (
                    <span className="text-[13px]">No results for "{search}"</span>
                  ) : (
                    <span className="text-[13px]">No expenses yet — click + Log Expense to add one</span>
                  )}
                </td>
              </tr>
            )}

            {sortedAndFiltered.map(entry => {
              const catIndex = budget.findIndex(c => c.name === entry.category)
              const dotColor = catIndex >= 0 ? CHART_COLORS[catIndex % CHART_COLORS.length] : 'var(--color-border)'
              const catEmoji = budget.find(c => c.name === entry.category)?.emoji || '💸'
              const paidByName = travelers.find(t => t.id === entry.paidBy)?.name?.split(' ')[0]
              const dateLabel = formatDate(entry.date)
              const isEditing = editId === entry.id

              if (isEditing) {
                return (
                  <tr key={entry.id} className="border-t border-border/20 bg-bg-hover">
                  <td className="py-2 px-3">
                    <DatePicker
                      value={editData.date}
                      onChange={v => setEditData(p => ({ ...p, date: v }))}
                      className="text-text-primary text-xs w-[140px] whitespace-nowrap"
                      disabled={isReadOnly}
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      value={editData.description}
                      onChange={e => setEditData(p => ({ ...p, description: e.target.value }))}
                      className="w-full text-xs bg-bg-input border border-border rounded-[var(--radius-sm)] px-2 py-1 text-text-primary focus:outline-none focus:border-accent"
                      autoFocus
                    />
                  </td>
                  <td className="py-2 px-2 text-right">
                    <input
                      type="number" inputMode="decimal"
                      min="0.01"
                      step="any"
                      value={editData.amount}
                      onChange={e => setEditData(p => ({ ...p, amount: e.target.value }))}
                      className="w-24 text-xs bg-bg-input border border-border rounded-[var(--radius-sm)] px-2 py-1 font-mono text-text-primary focus:outline-none text-right"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <Select
                      aria-label="Category"
                      value={editData.category}
                      onValueChange={v => setEditData(p => ({ ...p, category: v }))}
                      size="sm"
                    >
                      {budget.map(c => (
                        <SelectItem key={c.id} value={c.name}>{c.emoji} {c.name}</SelectItem>
                      ))}
                    </Select>
                  </td>
                  {showPaidBy && (
                    <td className="py-2 px-2">
                      <div className="flex items-center gap-1.5 opacity-50">
                        <AvatarCircle profile={travelers.find(t => t.id === entry.paidBy)} size={18} />
                        <span className="text-xs text-text-muted truncate">{paidByName}</span>
                      </div>
                    </td>
                  )}
                  <td className="py-2 px-3">
                    <div className="flex gap-1">
                      <button onClick={commitEdit} disabled={!editData.description?.trim() || Number(editData.amount) <= 0} className="p-1 text-success hover:text-success/80 touch-target disabled:opacity-40"><Check size={14} /></button>
                      <button onClick={() => setEditId(null)} className="p-1 text-text-muted hover:text-danger touch-target"><X size={14} /></button>
                    </div>
                  </td>
                  </tr>
                )
              }

              return (
                <tr 
                  id={`expense-${entry.id}`}
                  key={entry.id} 
                  className={`border-t border-border/20 group transition-colors ${
                    highlightedExpenseId === entry.id ? 'bg-accent/10 ring-2 ring-accent/30' : 'hover:bg-bg-hover/50'
                  }`}
                >
                  <td className="py-3 px-3">
                    <div className={`transition-opacity duration-150 ${!entry.date ? 'opacity-0 group-hover:opacity-100' : ''}`}>
                      <DatePicker
                        value={entry.date}
                        onChange={v => onEdit(entry.id, { date: v })}
                        className="text-text-muted text-xs tabular-nums w-[140px] whitespace-nowrap"
                        disabled={isReadOnly}
                        placeholder="Set date"
                      />
                    </div>
                  </td>
                  <td className="py-3 px-2">
                    <span className="flex items-center gap-1.5">
                      <span className="text-[13px] font-medium text-text-primary">{entry.description}</span>
                      {entry.paxCount > 1 && (
                        <span title={`Split between ${entry.paxCount} travelers`} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[var(--radius-pill)] text-[9px] font-bold uppercase tracking-wider border border-accent/25 bg-accent/8 text-accent/80 leading-none">
                          👥 {entry.paxCount}x
                        </span>
                      )}
                      {showPaidBy && entry.splits && Object.keys(entry.splits).length < travelers.length && !(entry.paxCount > 1) && (
                        <span title="Split mismatch" className="text-[10px] cursor-help">⚠️</span>
                      )}
                    </span>
                  </td>
                  <td className="py-3 px-2 text-right">
                    <span className="text-[13px] font-mono font-semibold text-text-primary tabular-nums">
                      {formatCurrency(entry.amount, currency)}
                    </span>
                  </td>
                  <td className="py-3 px-2">
                    <span className="flex items-center gap-1.5 text-[12px] text-text-secondary">
                      <span className="text-[11px]">{catEmoji}</span>
                      <span className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
                        {entry.category}
                      </span>
                    </span>
                  </td>
                  {showPaidBy && (
                    <td className="py-3 px-2">
                      <div className="flex items-center gap-1.5">
                        <AvatarCircle profile={travelers.find(t => t.id === entry.paidBy)} size={20} />
                        <span className="text-[12px] text-text-secondary truncate max-w-[80px]">{paidByName || '—'}</span>
                      </div>
                    </td>
                  )}
                  <td className="py-3 px-3">
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 blur-sm group-hover:blur-none transition-all duration-150 ease-out">
                      {onEdit && !entry.source && (
                        <button onClick={() => startEdit(entry)} className="p-1.5 text-text-muted hover:text-accent touch-target" title="Edit">

                          <Pencil size={13} />
                        </button>
                      )}
                      {onDelete && (
                        <button
                          onClick={() => onDelete(entry.id)}
                          aria-label="Delete expense"
                          className="p-2 flex items-center justify-center text-text-muted hover:text-danger touch-target"
                          title="Delete log"
                        >

                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2 2v2"></path></svg>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      </Card>
    </>
  )
}
