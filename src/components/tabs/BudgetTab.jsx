import MobileFab from '../shared/MobileFab'
import { useState, useMemo, useEffect } from 'react'
import ReceiptScannerModal from '../modal/ReceiptScannerModal'
import TabHeader from '../common/TabHeader'
import { useTripContext } from '../../context/TripContext'
import { useUndoableDelete } from '../../hooks/useUndoableDelete'
import { ACTIONS } from '../../state/tripReducer'
import { formatDate, daysBetween } from '../../utils/helpers'
import { toCsv, downloadCsv } from '../../utils/csv'
import Button from '../shared/Button'
import Input from '../shared/Input'
import { useTripTravelers } from '../../hooks/useTripTravelers'
import Select, { SelectItem } from '../shared/Select'
import { Camera } from 'lucide-react'
import AddExpenseModal from './budget/AddExpenseModal'
import BudgetHealthCard from './budget/BudgetHealthCard'
import GroupBalancesCard from './budget/GroupBalancesCard'
import SpendingInsightsCard from './budget/SpendingInsightsCard'
import SpendingLogTable from './budget/SpendingLogTable'

// ── Main BudgetTab ─────────────────────────────────────────────────────────────
export default function BudgetTab() {
  const { activeTrip, dispatch, isReadOnly } = useTripContext()
  const deleteWithUndo = useUndoableDelete()
  const travelers = useTripTravelers()
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [showScanModal, setShowScanModal] = useState(false)

  // Per-person / group toggle — persisted per trip in localStorage
  const travelerCount = travelers.length || activeTrip?.travelers || 1
  const viewModeKey = `budget-view-mode-${activeTrip?.id}`
  const [budgetViewMode, setBudgetViewMode] = useState(() => {
    try { return localStorage.getItem(viewModeKey) || 'per-person' } catch { return 'per-person' }
  })
  const handleViewModeChange = (mode) => {
    setBudgetViewMode(mode)
    try { localStorage.setItem(viewModeKey, mode) } catch { /* ignore */ }
  }

  useEffect(() => {
    const handler = () => setIsAddModalOpen(true)
    window.addEventListener('open-add-expense', handler)
    return () => window.removeEventListener('open-add-expense', handler)
  }, [])

  if (!activeTrip) return null
  const trip = activeTrip
  const budget = trip.budget || []
  const currency = trip.currency || 'PHP'

  const totals = useMemo(() => ({
    min: budget.reduce((s, b) => s + (b.min || 0), 0),
    max: budget.reduce((s, b) => s + (b.max || 0), 0),
    actual: budget.reduce((s, b) => s + (b.actual || 0), 0),
  }), [budget])

  const handleAddSpending = (data) => {
    dispatch({ type: ACTIONS.ADD_SPENDING, payload: data })
  }

  const handleEditSpending = (id, updates) => {
    dispatch({ type: ACTIONS.UPDATE_SPENDING, payload: { id, updates } })
  }

  const handleDeleteSpending = (id) => {
    const name = (trip.spendingLog || []).find(e => e.id === id)?.description
    deleteWithUndo({ type: ACTIONS.DELETE_SPENDING, payload: id }, name ? `"${name}"` : 'expense')
  }

  const tripDays = useMemo(
    () => (trip.startDate && trip.endDate ? daysBetween(trip.startDate, trip.endDate) : 0),
    [trip.startDate, trip.endDate]
  )

  const handleExportCsv = () => {
    const log = trip.spendingLog || []
    if (log.length === 0) return
    const headers = ['Date', 'Description', 'Category', `Amount (${currency})`, 'Paid by']
    const rows = [...log]
      .sort((a, b) => (new Date(b.date || 0)) - (new Date(a.date || 0)))
      .map(e => [
        e.date ? formatDate(e.date, 'medium') : '',
        e.description || '',
        e.category || '',
        Number(e.amount) || 0,
        travelers.find(t => t.id === e.paidBy)?.name || '',
      ])
    const safeName = (trip.name || 'trip').replace(/[^a-z0-9]+/gi, '-').toLowerCase()
    downloadCsv(`${safeName}-expenses`, toCsv(headers, rows))
  }

  return (
    <div className="space-y-5 animate-tab-enter stagger-1 pb-24 w-full">

      <AddExpenseModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleAddSpending}
        travelers={travelers}
        categories={budget}
        currency={currency}
      />

      <TabHeader
        leftSlot={
          <div className="w-full md:max-w-[240px]">
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search expenses..."
                className="py-[7px]"
              />
          </div>
        }
        rightSlot={
          <div className="flex overflow-x-auto scrollbar-hide md:overflow-visible w-full md:w-auto pb-2 md:pb-0 items-center gap-2">
            <Select aria-label="Filter by category" value={categoryFilter} onValueChange={setCategoryFilter} className="!w-auto min-w-[140px] shrink-0" size="sm">
              <SelectItem value="all">All Categories</SelectItem>
              {budget.map(cat => (
                <SelectItem key={cat.id} value={cat.name}>
                  {cat.emoji} {cat.name}
                </SelectItem>
              ))}
            </Select>
            {(trip.spendingLog || []).length > 0 && (
              <Button
                onClick={handleExportCsv}
                variant="secondary"
                size="sm"
                className="shrink-0"
                title="Export expenses to CSV"
              >
                ⬇️ Export CSV
              </Button>
            )}
            {!isReadOnly && (
              <>
                <Button
                  onClick={() => setShowScanModal(true)}
                  variant="secondary"
                  size="sm"
                  className="shrink-0 !hidden md:!inline-flex"
                >
                  Extract Receipt
                </Button>
                <div className="hidden md:block shrink-0">
                  <Button
                    onClick={() => setIsAddModalOpen(true)}
                    size="sm"
                    className="shrink-0"
                  >
                    ➕ Log Expense
                  </Button>
                </div>
              </>
            )}
          </div>
        }
      />

      {/* FAB — mobile only */}
      {!isReadOnly && (
        <MobileFab
          label="Log Expense"
          onClick={() => setIsAddModalOpen(true)}
          secondary={{ label: 'Extract Receipt', icon: Camera, iconOnly: true, onClick: () => setShowScanModal(true) }}
        />
      )}

      <ReceiptScannerModal
        isOpen={showScanModal}
        onClose={() => setShowScanModal(false)}
      />

      {/* 2:1 Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start animate-tab-enter stagger-2">

        {/* Left Column (2/3 width) - Spending Log */}
        <div className="lg:col-span-2">
          <SpendingLogTable
            spendingLog={useMemo(() => {
              let log = trip.spendingLog || []
              if (categoryFilter !== 'all') {
                log = log.filter(e => e.category === categoryFilter)
              }
              return log
            }, [trip.spendingLog, categoryFilter])}
            budget={budget}
            travelers={travelers}
            currency={currency}
            onAdd={isReadOnly ? null : handleAddSpending}
            onEdit={isReadOnly ? null : handleEditSpending}
            onDelete={isReadOnly ? null : handleDeleteSpending}
            search={search}
            onSearch={setSearch}
            onShowScan={() => setShowScanModal(true)}
            isReadOnly={isReadOnly}
          />
        </div>

        {/* Right Column (1/3 width) - Analytics & Health */}
        <div className="lg:col-span-1 space-y-5 lg:sticky lg:top-0">
          <SpendingInsightsCard
            spendingLog={trip.spendingLog || []}
            travelerCount={travelerCount}
            currency={currency}
            tripDays={tripDays}
          />

          <GroupBalancesCard
            spendingLog={trip.spendingLog || []}
            travelers={travelers}
            currency={currency}
          />

          <BudgetHealthCard
            budget={budget}
            totals={totals}
            currency={currency}
            isReadOnly={isReadOnly}
            viewMode={budgetViewMode}
            onViewModeChange={handleViewModeChange}
            travelerCount={travelerCount}
          />
        </div>
      </div>
    </div>
  )
}
