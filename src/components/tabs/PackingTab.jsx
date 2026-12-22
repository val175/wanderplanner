import MobileFab from '../shared/MobileFab'
import { useState, useMemo, useCallback } from 'react'
import { Pencil } from 'lucide-react'
import { useProfiles } from '../../context/ProfileContext'
import { useReactTable, getCoreRowModel, flexRender } from '@tanstack/react-table'
import Card from '../shared/Card'
import CelebrationEffect from '../shared/CelebrationEffect'
import Button from '../shared/Button'
import EditableText from '../shared/EditableText'
import Select, { SelectItem } from '../shared/Select'
import { useTripContext } from '../../context/TripContext'
import { useUndoableDelete } from '../../hooks/useUndoableDelete'
import { ACTIONS } from '../../state/tripReducer'
import { useTripTravelers } from '../../hooks/useTripTravelers'
import { triggerHaptic, hapticImpact } from '../../utils/haptics'
import TabHeader from '../common/TabHeader'
import EmptyState from '../shared/EmptyState'
import { CATEGORIES, STARTER_ITEMS, PACKING_TEMPLATES } from './packing/packingData'
import AddPackingModal from './packing/AddPackingModal'
import { usePackingBadges } from './packing/usePackingBadges'
import { CategoryPill, QtyStepper, PackedCheckbox, AssigneePill } from './packing/PackingCells'

// ── Main Packing Tab ────────────────────────────────────────────────────────
export default function PackingTab() {
  const { activeTrip, dispatch, showToast, isReadOnly } = useTripContext()
  const deleteWithUndo = useUndoableDelete()
  const { currentUserProfile, resolveProfile } = useProfiles()
  const [celebration, setCelebration] = useState(0)
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [viewMode, setViewMode] = useState('group') // 'group' | 'me'
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [flashedItemId, setFlashedItemId] = useState(null)

  if (!activeTrip) return null

  const items = activeTrip.packingList || []
  const travelers = useTripTravelers()
  const travelerIds = travelers.map(t => t.id)
  const packingBadges = usePackingBadges(items, activeTrip.itinerary)

  // Create a filtered list of all items matching 'My List' rules if needed, to calculate progress accurately for the view
  const visibleItems = useMemo(() => {
    if (viewMode === 'group') return items
    const myId = currentUserProfile?.id
    if (!myId) return []
    const travs = travelerIds

    return items.filter(p => {
      const assignees = Array.isArray(p.assignee)
        ? p.assignee
        : (p.assignee === 'shared' ? travs : (p.assignee ? [p.assignee] : []))

      if (!assignees.includes(myId)) return false

      // If shared among multiple people, only show if unpacked OR I packed it
      if (assignees.length > 1) {
        return !p.packed || p.packedBy === myId
      }
      return true
    })
  }, [items, viewMode, currentUserProfile, activeTrip])

  const packed = visibleItems.filter(p => p.packed).length
  const total = visibleItems.length

  const onToggle = useCallback((itemId) => {
    triggerHaptic('light')
    const item = items.find(p => p.id === itemId)
    const isPacking = item && !item.packed

    dispatch({ type: ACTIONS.TOGGLE_PACKING_ITEM, payload: { itemId, userId: currentUserProfile?.id } })

    if (isPacking) {
      // Flash the row briefly
      setFlashedItemId(itemId)
      setTimeout(() => setFlashedItemId(null), 600)

      // Category-complete: all other items in this category are already packed
      const category = item.category || 'misc'
      const catItems = items.filter(p => (p.category || 'misc') === category)
      const othersCategoryPacked = catItems.every(p => p.id === itemId || p.packed)
      if (othersCategoryPacked && catItems.length > 1) {
        const catLabel = CATEGORIES.find(c => c.id === category)
        showToast(`${catLabel?.emoji || '✅'} All ${catLabel?.label || category} packed!`, 'success')
      }

      // All-packed celebration
      if (packed + 1 === total && total > 0) {
        setCelebration(c => c + 1)
        showToast("All packed! You're ready to go 🧳")
      }
    }
  }, [dispatch, items, packed, total, showToast])

  const onUpdate = useCallback((id, updates) => {
    dispatch({ type: ACTIONS.UPDATE_PACKING_ITEM, payload: { id, updates } })
  }, [dispatch])

  const onDelete = useCallback((id) => {
    const name = items.find(i => i.id === id)?.name
    deleteWithUndo({ type: ACTIONS.DELETE_PACKING_ITEM, payload: id }, name ? `"${name}"` : 'item')
  }, [deleteWithUndo, items])

  const onAdd = useCallback((data) => {
    dispatch({ type: ACTIONS.ADD_PACKING_ITEM, payload: data })
  }, [dispatch])

  // Shared injector — adds a list of {name, category, qty}, skipping items whose
  // name already exists (case-insensitive). Used by both the Starter List and the
  // trip-type template chips.
  const addItems = (list, label) => {
    const existingNames = new Set(items.map(i => i.name.toLowerCase()))
    const newItems = list.filter(item => !existingNames.has(item.name.toLowerCase()))
    if (newItems.length === 0) {
      showToast(`All ${label} items are already in your list!`, 'info')
      return
    }
    newItems.forEach(item =>
      dispatch({ type: ACTIONS.ADD_PACKING_ITEM, payload: { ...item, assignee: travelerIds } })
    )
    const skipped = list.length - newItems.length
    showToast(
      skipped > 0
        ? `Added ${newItems.length} items (${skipped} already present) 🧳`
        : `Added ${newItems.length} ${label} items 🧳`
    )
  }

  const handleStarterList = () => addItems(STARTER_ITEMS, 'starter')

  // Filters — only show categories that have at least one visible item
  const filters = useMemo(() => [
    { id: 'all', label: 'All Categories' },
    ...CATEGORIES.filter(c => visibleItems.some(p => (p.category || 'misc') === c.id))
      .map(c => ({ id: c.id, label: `${c.emoji} ${c.label}` })),
  ], [visibleItems])

  // Sort + filter visible items by active category filter, unpacked first
  const data = useMemo(() => {
    let filtered = categoryFilter === 'all' ? visibleItems : visibleItems.filter(p => (p.category || 'misc') === categoryFilter)
    const unpacked = filtered.filter(p => !p.packed)
    const packedItems = filtered.filter(p => p.packed)
    return [...unpacked, ...packedItems]
  }, [visibleItems, categoryFilter])

  const columns = useMemo(() => [
    {
      id: 'packed',
      header: '',
      size: 44,
      cell: info => (
        <div className="flex items-center justify-center">
          <PackedCheckbox
            packed={info.row.original.packed}
            onToggle={() => onToggle(info.row.original.id)}
            disabled={isReadOnly}
          />
        </div>
      ),
    },
    {
      id: 'name',
      accessorKey: 'name',
      header: 'Item',
      size: 999, // fluid
      cell: info => {
        const badges = packingBadges.get(info.row.original.id)
        return (
          <div className="flex items-center gap-1.5 w-full min-w-0">
            <EditableText
              value={info.getValue()}
              onSave={val => onUpdate(info.row.original.id, { name: val })}
              className={`text-sm font-medium transition-colors ${info.row.original.packed ? 'text-text-muted line-through' : 'text-text-primary'}`}
              inputClassName="w-full"
              readOnly={isReadOnly}
            />  {badges && !info.row.original.packed && (
              <span className="flex items-center gap-0.5 shrink-0">
                {badges.map((badge, i) => (
                  <span
                    key={i}
                    title="Relevant to your itinerary!"
                    className="text-[13px] animate-pulse"
                    style={{ animationDuration: '2.5s' }}
                  >
                    {badge}
                  </span>
                ))}
              </span>
            )}
          </div>
        )
      },
    },
    {
      id: 'category',
      accessorKey: 'category',
      header: 'Category',
      size: 130,
      cell: info => (
        <CategoryPill
          value={info.getValue() || 'misc'}
          onChange={val => onUpdate(info.row.original.id, { category: val })}
          disabled={isReadOnly}
        />
      ),
    },
    {
      id: 'qty',
      accessorKey: 'qty',
      header: <div className="text-center w-full">Qty</div>,
      size: 80,
      cell: info => (
        <QtyStepper
          value={info.getValue() || 1}
          onChange={val => onUpdate(info.row.original.id, { qty: val })}
          disabled={isReadOnly}
        />
      ),
    },
    {
      id: 'notes',
      accessorKey: 'notes',
      header: 'Notes',
      size: 999, // fluid
      cell: info => {
        const val = info.getValue()
        return (
          <div className={`transition-opacity duration-150 ${!val ? 'opacity-0 group-hover:opacity-100' : ''}`}>
            <EditableText
              value={val || ''}
              onSave={val => onUpdate(info.row.original.id, { notes: val })}
              inputClassName="w-full"
              className="text-sm text-text-muted block w-full truncate"
              placeholder="Add note"
              readOnly={isReadOnly}
            />
          </div>
        )
      },
    },
    {
      id: 'assignee',
      header: <div className="text-center w-full">Assigned</div>,
      size: 110,
      cell: info => (
        <div className="flex justify-center">
          <AssigneePill
            value={info.row.original.assignee}
            packedBy={info.row.original.packedBy}
            isPacked={info.row.original.packed}
            onChange={val => onUpdate(info.row.original.id, { assignee: val })}
            tripTravelers={travelerIds}
            resolveProfile={resolveProfile}
            currentUserProfile={currentUserProfile}
            disabled={isReadOnly}
          />
        </div>
      ),
    },
    {
      id: 'actions',
      header: '',
      size: 72,
      cell: info => !isReadOnly && (
        <div className="flex items-center gap-0 opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 blur-sm group-hover:blur-none transition-all duration-150 ease-out">
          <button
            onClick={(e) => { e.stopPropagation(); /* name EditableText handles inline edit */ }}
            className="p-1 text-text-muted hover:text-accent rounded transition-colors touch-target"
            title="Edit"
            aria-label="Edit item"
          >
            <Pencil size={13} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              onDelete(info.row.original.id)
            }}
            className="p-1 text-text-muted hover:text-danger rounded transition-colors touch-target"
            title="Delete"
            aria-label="Delete item"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>
        </div>
      )
    },
  ], [onToggle, onUpdate, onDelete])

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <div className="space-y-5 animate-tab-enter stagger-1 pb-24">

      <CelebrationEffect trigger={celebration} />

      <AddPackingModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={onAdd}
        defaultAssignee={viewMode === 'me' && currentUserProfile?.id ? [currentUserProfile.id] : []}
      />

      <TabHeader
        leftSlot={
          <div className="flex items-center gap-3">
            <div className="w-20 h-1.5 rounded-[var(--radius-pill)] bg-bg-secondary overflow-hidden hidden md:block shrink-0">
              <div
                className="h-full rounded-[var(--radius-pill)] bg-accent transition-all duration-300"
                style={{ width: `${total > 0 ? (packed / total) * 100 : 0}%` }}
              />
            </div>
            <span className="text-xs font-semibold font-heading text-text-muted tabular-nums">
              {packed}/{total} packed
            </span>
          </div>
        }
        rightSlot={
          <>
            <Select aria-label="Filter by category" value={categoryFilter} onValueChange={setCategoryFilter} className="!w-auto min-w-[140px] shrink-0" size="sm">
              {filters.map(f => (
                <SelectItem key={f.id} value={f.id}>
                  {f.label === 'All' ? 'All Items' : f.label}
                </SelectItem>
              ))}
            </Select>

            <div className="flex overflow-x-auto scrollbar-hide md:overflow-visible w-full md:w-auto pb-2 md:pb-0 items-center gap-2">
            <div className="flex bg-bg-secondary p-0.5 rounded-[var(--radius-md)] border border-border shrink-0 h-9">
              <button
                onClick={() => setViewMode('group')}
                className={`px-3 text-sm font-medium rounded-[var(--radius-sm)] transition-all ${viewMode === 'group' ? 'bg-bg-card text-accent' : 'text-text-muted hover:text-text-secondary'}`}
              >
                Everyone
              </button>
              <button
                onClick={() => setViewMode('me')}
                className={`px-3 text-sm font-medium rounded-[var(--radius-sm)] transition-all ${viewMode === 'me' ? 'bg-bg-card text-accent' : 'text-text-muted hover:text-text-secondary'}`}
              >
                Just Me
              </button>
              </div>

              {!isReadOnly && (
                <>
                  <Button variant="secondary" size="sm" onClick={handleStarterList} className="shrink-0">
                    Starter List
                  </Button>

                  <div className="hidden md:block shrink-0">
                    <Button size="sm" onClick={() => setIsAddModalOpen(true)} className="shrink-0">
                      🧳 New Item
                    </Button>
                  </div>
                </>
              )}
            </div>
          </>
        }
      />

      {/* ── Template chips — quick-add focused item sets ── */}
      {!isReadOnly && (
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide -mt-1">
          <span className="text-xs font-semibold text-text-muted uppercase tracking-wider shrink-0 pr-0.5">
            Quick add
          </span>
          {PACKING_TEMPLATES.map(t => (
            <button
              key={t.id}
              onClick={() => { hapticImpact('light'); addItems(t.items, t.label.toLowerCase()) }}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium px-3 py-1.5 rounded-[var(--radius-pill)] bg-bg-card border border-border text-text-secondary hover:border-border-strong hover:text-text-primary transition-colors shrink-0"
              title={`Add ${t.items.length} ${t.label} items`}
            >
              <span>{t.emoji}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      )}

      <div className="animate-tab-enter stagger-2">


      {/* FAB — mobile only */}
      {!isReadOnly && <MobileFab label="New Item" onClick={() => setIsAddModalOpen(true)} />}

      {/* ── Mobile card view ── */}
      <div className="flex flex-col gap-3 md:hidden">
        {data.map(item => {
          const badges = packingBadges.get(item.id)
          return (
            <div
              key={item.id}
              className={`bg-bg-card border border-border p-3 rounded-[var(--radius-md)] transition-colors duration-300 ${
                flashedItemId === item.id ? 'bg-success/10 border-success/20' : item.packed ? 'opacity-60' : ''
              }`}
            >
              {/* Zone 1 — header */}
              <div className="flex items-start gap-3 mb-2">
                <div className="pt-0.5 shrink-0">
                  <PackedCheckbox
                    packed={item.packed}
                    onToggle={() => onToggle(item.id)}
                    disabled={isReadOnly}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`text-[13px] font-semibold ${item.packed ? 'text-text-muted line-through' : 'text-text-primary'}`}>
                      {item.name}
                    </span>
                    {badges && !item.packed && (
                      <span className="flex items-center gap-0.5">
                        {badges.map((badge, i) => (
                          <span key={i} title="Relevant to your itinerary!" className="text-[13px] animate-pulse" style={{ animationDuration: '2.5s' }}>{badge}</span>
                        ))}
                      </span>
                    )}
                  </div>
                  {item.notes && (
                    <p className="text-xs text-text-muted mt-0.5 truncate">{item.notes}</p>
                  )}
                </div>
                {!isReadOnly && (
                  <button
                    onClick={() => onDelete(item.id)}
                    className="p-1 text-text-muted hover:text-danger transition-colors shrink-0 touch-target"
                    title="Delete"
                    aria-label="Delete item"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                  </button>
                )}
              </div>
              {/* Zone 2 — footer: category | qty | assignee */}
              <div className="flex items-center gap-2 pt-2 border-t border-border/20">
                <CategoryPill
                  value={item.category || 'misc'}
                  onChange={val => onUpdate(item.id, { category: val })}
                  disabled={isReadOnly}
                />
                <span className="flex-1" />
                <QtyStepper
                  value={item.qty || 1}
                  onChange={val => onUpdate(item.id, { qty: val })}
                  disabled={isReadOnly}
                />
                <AssigneePill
                  value={item.assignee}
                  packedBy={item.packedBy}
                  isPacked={item.packed}
                  onChange={val => onUpdate(item.id, { assignee: val })}
                  tripTravelers={travelerIds}
                  resolveProfile={resolveProfile}
                  currentUserProfile={currentUserProfile}
                  disabled={isReadOnly}
                />
              </div>
            </div>
          )
        })}
      </div>
      </div>


      {/* ── Desktop table view ── */}
      <div className="animate-tab-enter stagger-3">
      <Card className="hidden md:block overflow-hidden">

        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left border-collapse table-fixed min-w-[600px]">
            <thead>
              <tr className="border-b border-border/50">
                {table.getHeaderGroups()[0].headers.map(header => (
                  <th
                    key={header.id}
                    className="px-2 py-2 text-xs font-semibold uppercase tracking-wider text-text-muted overflow-hidden"
                    style={{ width: header.column.columnDef.size === 999 ? 'auto' : header.column.columnDef.size }}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.getRowModel().rows.map(row => (
                <tr
                  key={row.id}
                  className={`group border-t border-border/20 transition-colors duration-300 ${
                    flashedItemId === row.original.id
                      ? 'bg-success/10'
                      : row.original.packed ? 'hover:bg-bg-hover/20' : 'hover:bg-bg-hover/50'
                    }`}
                >
                  {row.getVisibleCells().map(cell => (
                    <td
                      key={cell.id}
                      className="px-2 py-2.5 align-middle overflow-hidden"
                      style={{ width: cell.column.columnDef.size === 999 ? 'auto' : cell.column.columnDef.size }}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      </div>


      {total === 0 && (
        <EmptyState
          className="mt-4"
          emoji="🧳"
          title="Your packing list is empty"
          subtitle="Add items manually or let Wanda suggest what to pack based on your destinations."
          wandaPrompt={`What should I pack for my trip to ${activeTrip.cities?.map(c => c.city).join(', ') || 'my destinations'}?\n\n[INSTRUCTION]:\nPlease recommend 3 specific packing items based on our destination/dates. IMPORTANT: For EACH item, you MUST call the "add_to_packing_list" tool. Do not just list them in text.`}
          action={
            !isReadOnly && (
              <Button variant="primary" size="sm" onClick={handleStarterList}>
                🗂️ Starter List
              </Button>
            )
          }
        />
      )}
    </div>
  )
}
