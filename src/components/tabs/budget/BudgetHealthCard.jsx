import { useState } from 'react'
import Card from '../../shared/Card'
import EditableText from '../../shared/EditableText'
import { useTripContext } from '../../../context/TripContext'
import { useUndoableDelete } from '../../../hooks/useUndoableDelete'
import { ACTIONS } from '../../../state/tripReducer'
import { formatCurrency } from '../../../utils/helpers'
import Button from '../../shared/Button'
import EmptyState from '../../shared/EmptyState'
import Select, { SelectItem } from '../../shared/Select'
import { hapticImpact } from '../../../utils/haptics'
import { Plus, Check, X } from 'lucide-react'
import { GLOBAL_CATEGORIES, CATEGORY_MAP } from '../../../constants/categories'

// ── Shared Colors ─────────────────────────────────────────────────────────────
export const CHART_COLORS = ['#E08D8D', '#DBC0A7', '#A3B18A', '#93AFBA'] // Coral, Peach, Sage, Blue

// ── Consolidated Budget Health Card ───────────────────────────────────────────
export default function BudgetHealthCard({ budget, totals, currency, isReadOnly, viewMode, onViewModeChange, travelerCount }) {
  const { dispatch } = useTripContext()
  const deleteWithUndo = useUndoableDelete()
  const multiplier = viewMode === 'group' ? (travelerCount || 1) : 1
  const displayMax = totals.max * multiplier
  const displayActual = viewMode === 'per-person'
    ? totals.actual / (travelerCount || 1)
    : totals.actual
  const targetMax = displayMax || 1
  const isOver = displayActual > displayMax && displayMax > 0

  const [isAdding, setIsAdding] = useState(false)
  const [newCategoryId, setNewCategoryId] = useState('')
  const [newMax, setNewMax] = useState('')

  const handleAdd = () => {
    if (newCategoryId) {
      const cat = CATEGORY_MAP[newCategoryId]
      if (!cat) return
      dispatch({
        type: ACTIONS.ADD_BUDGET_CATEGORY,
        payload: {
          id: cat.id,
          name: cat.label,
          emoji: cat.emoji,
          max: newMax ? Number(newMax.replace(/[^0-9.]/g, '')) : 0
        }
      })
      setIsAdding(false)
      setNewCategoryId('')
      setNewMax('')
      hapticImpact('light')
    }
  }

  return (
    <Card className="p-4 border-border bg-bg-card">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-heading font-semibold text-sm text-text-primary text-balance">Overall Budget</h3>
        <div className="flex items-center gap-2">
          {travelerCount > 1 && (
            <div className="flex items-center rounded-[var(--radius-pill)] border border-border bg-bg-secondary p-0.5 text-[10px] font-bold uppercase tracking-wider">
              <button
                onClick={() => onViewModeChange('per-person')}
                className={`px-2 py-0.5 rounded-[var(--radius-pill)] transition-colors ${
                  viewMode === 'per-person'
                    ? 'bg-accent text-text-inverse'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Per Person
              </button>
              <button
                onClick={() => onViewModeChange('group')}
                className={`px-2 py-0.5 rounded-[var(--radius-pill)] transition-colors ${
                  viewMode === 'group'
                    ? 'bg-accent text-text-inverse'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Group
              </button>
            </div>
          )}
          {!isReadOnly && !isAdding && (
            <button
              onClick={() => setIsAdding(true)}
              className="text-[10px] font-bold uppercase tracking-wider text-accent hover:text-accent-hover transition-colors flex items-center gap-1"
            >
              <Plus size={10} strokeWidth={3} />
              Add
            </button>
          )}
        </div>
      </div>

      <div className="mb-4">
        <p className="text-[13px] text-text-secondary font-medium">
          <span className={`tabular-nums ${isOver ? 'text-danger' : 'text-text-primary'}`}>
            {formatCurrency(Math.round(displayActual), currency)}
          </span>
          <span className="text-text-muted"> spent of </span>
          <span className="text-text-primary tabular-nums">{formatCurrency(Math.round(displayMax), currency)}</span>
        </p>
        {travelerCount > 1 && viewMode === 'group' && (
          <p className="text-[11px] text-text-muted mt-0.5">
            {formatCurrency(Math.round(totals.max), currency)}/person × {travelerCount} travelers
          </p>
        )}
        {travelerCount > 1 && viewMode === 'per-person' && (
          <p className="text-[11px] text-text-muted mt-0.5">
            Your estimated share of total group spend
          </p>
        )}
      </div>

      {/* Stacked bar */}
      <div className="h-3 w-full rounded-full bg-bg-secondary flex overflow-hidden border border-border/30 mb-6">
        {budget.map((cat, i) => {
          const catActual = viewMode === 'per-person' ? (cat.actual / (travelerCount || 1)) : cat.actual
          if (!catActual || catActual <= 0) return null
          const w = Math.min(100, (catActual / targetMax) * 100)
          return (
            <div key={cat.id} className="h-full border-r border-black/5 last:border-r-0 transition-all duration-300"
              style={{ width: `${w}%`, backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
              title={`${cat.name}: ${formatCurrency(Math.round(catActual), currency)}`} />
          )
        })}
        {isOver && (
          <div className="h-full bg-danger/80 transition-all"
            style={{ width: `${Math.min(40, ((displayActual - displayMax) / displayActual) * 100)}%` }} />
        )}
      </div>

      {/* Individual Category Bars */}
      <div className="space-y-4">
        {budget.map((cat, i) => {
          const catDisplayMax = cat.max * multiplier
          const catDisplayActual = viewMode === 'per-person' ? (cat.actual / (travelerCount || 1)) : cat.actual
          const catIsOver = catDisplayActual > catDisplayMax && catDisplayMax > 0
          const pct = catDisplayMax > 0 ? Math.min(100, (catDisplayActual / catDisplayMax) * 100) : 0
          const color = CHART_COLORS[i % CHART_COLORS.length]

          return (
            <div key={cat.id} className="group">
              <div className="flex items-baseline justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm">{cat.emoji}</span>
                  <EditableText
                    value={cat.name}
                    onSave={val => dispatch({ type: ACTIONS.UPDATE_BUDGET_CATEGORY, payload: { id: cat.id, updates: { name: val } } })}
                    className="text-xs font-medium text-text-secondary"
                    readOnly={isReadOnly}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`text-[11px] font-mono font-bold tabular-nums ${catIsOver ? 'text-danger' : 'text-text-primary'}`}>
                    {formatCurrency(Math.round(catDisplayActual), currency)}
                  </span>
                  <EditableText
                    value={cat.max > 0 ? String(cat.max) : ''}
                    onSave={val => {
                      const n = Number(val.replace(/[^0-9.]/g, ''))
                      dispatch({ type: ACTIONS.UPDATE_BUDGET_CATEGORY, payload: { id: cat.id, updates: { max: isNaN(n) ? 0 : n } } })
                    }}
                    placeholder="0"
                    className="text-[10px] text-text-muted font-medium"
                    inputClassName="w-20"
                    readOnly={isReadOnly}
                    displayValue={catDisplayMax > 0 ? `/${formatCurrency(Math.round(catDisplayMax), currency)}` : '/Set limit'}
                  />
                  {!isReadOnly && (
                    <button
                      onClick={() => deleteWithUndo({ type: ACTIONS.DELETE_BUDGET_CATEGORY, payload: cat.id }, cat.name)}
                      aria-label={`Delete ${cat.name}`}
                      className="opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 blur-sm group-hover:blur-none transition-all duration-150 ease-out p-1 text-text-muted hover:text-danger"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                    </button>
                  )}
                </div>
              </div>
              <div className="h-1.5 bg-bg-secondary rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${pct}%`, backgroundColor: catIsOver ? 'var(--color-danger)' : color }} />
              </div>
              {/* Per-person label in group mode */}
              {viewMode === 'group' && travelerCount > 1 && cat.max > 0 && (
                <p className="text-[10px] text-text-muted mt-0.5">
                  {formatCurrency(Math.round(cat.max), currency)}/person
                </p>
              )}
            </div>
          )
        })}

        {isAdding && (
          <div className="group pt-2 animate-in fade-in slide-in-from-top-1 border-t border-border/20 mt-2">
            <div className="flex flex-col gap-2.5 mb-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-text-muted">Pick Category</label>
                <Select aria-label="Category" value={newCategoryId || 'none'} onValueChange={v => setNewCategoryId(v === 'none' ? '' : v)}>
                  <SelectItem value="none">Select a category...</SelectItem>
                  {GLOBAL_CATEGORIES.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.emoji} {c.label}</SelectItem>
                  ))}
                </Select>
              </div>
              
              <div className="flex items-end gap-2">
                <div className="flex-1 flex flex-col gap-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-text-muted">Limit ({currency})</label>
                  <input
                    value={newMax}
                    onChange={e => setNewMax(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleAdd()
                      if (e.key === 'Escape') setIsAdding(false)
                    }}
                    placeholder="e.g. 5000"
                    className="w-full text-sm bg-bg-input border border-border rounded-[var(--radius-md)] px-3 py-2 text-text-primary focus:outline-none focus:border-accent font-mono"
                  />
                </div>
                <div className="flex gap-1 pb-1">
                  <button
                    onClick={handleAdd}
                    disabled={!newCategoryId}
                    className="h-9 px-3 bg-accent hover:bg-accent-hover text-white rounded-[var(--radius-md)] transition-colors disabled:opacity-30"
                  >
                    <Check size={16} strokeWidth={3} />
                  </button>
                  <button
                    onClick={() => setIsAdding(false)}
                    className="h-9 px-3 bg-bg-secondary hover:bg-bg-hover text-text-muted rounded-[var(--radius-md)] transition-colors"
                  >
                    <X size={16} strokeWidth={2.5} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {budget.length === 0 && !isAdding && (
        <EmptyState
          emoji="💰"
          title="No budget limits defined"
          compact
          action={
            <Button size="sm" onClick={() => setIsAdding(true)}>
              + Add Limit
            </Button>
          }
        />
      )}
    </Card>
  )
}
