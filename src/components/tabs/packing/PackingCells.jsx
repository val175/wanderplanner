import { useMemo } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as Checkbox from '@radix-ui/react-checkbox'
import AvatarCircle from '../../shared/AvatarCircle'
import { CATEGORIES } from './packingData'

// ── Category pill + dropdown ────────────────────────────────────────────────
export function CategoryPill({ value, onChange, disabled }) {
  const cat = CATEGORIES.find(c => c.id === value) || CATEGORIES[4]

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild disabled={disabled}>
        <button
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-pill)] text-xs font-medium border border-border bg-bg-secondary text-text-secondary transition-colors ${disabled ? 'cursor-default' : 'hover:bg-bg-hover'}`}
        >
          <span>{cat.emoji}</span>
          <span>{cat.label}</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          className="z-[9999] rounded-[var(--radius-md)] border border-border bg-bg-card min-w-[140px] py-1 animate-scale-in focus:outline-none"
        >
          {CATEGORIES.map(c => (
            <DropdownMenu.Item
              key={c.id}
              onSelect={() => onChange(c.id)}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs cursor-pointer select-none outline-none transition-colors
                ${c.id === value
                  ? 'text-accent font-semibold data-[highlighted]:bg-accent/15'
                  : 'text-text-secondary data-[highlighted]:bg-bg-hover data-[highlighted]:text-text-primary'
                }`}
            >
              <span>{c.emoji}</span>
              <span>{c.label}</span>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

// ── Qty Stepper ─────────────────────────────────────────────────────────────
export function QtyStepper({ value, onChange, disabled }) {
  return (
    <div className="flex items-center gap-1 justify-center">
      <button
        onClick={() => !disabled && onChange(Math.max(1, value - 1))}
        aria-label="Decrease quantity"
        className={`w-5 h-5 flex items-center justify-center rounded-[5px] bg-bg-secondary text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors ${disabled ? 'opacity-50 cursor-default' : ''}`}
        disabled={value <= 1 || disabled}
      >
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14" /></svg>
      </button>

      <span className="text-sm font-medium tabular-nums min-w-[1.25rem] text-center">{value}</span>
      <button
        onClick={() => !disabled && onChange(value + 1)}
        aria-label="Increase quantity"
        className={`w-5 h-5 flex items-center justify-center rounded-[5px] bg-bg-secondary text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors ${disabled ? 'opacity-50 cursor-default' : ''}`}
        disabled={disabled}
      >
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>
      </button>

    </div>
  )
}

// ── Checkbox cell ───────────────────────────────────────────────────────────
export function PackedCheckbox({ packed, onToggle, disabled }) {
  return (
    <Checkbox.Root
      checked={packed}
      onCheckedChange={() => !disabled && onToggle()}
      disabled={disabled}
      aria-label={packed ? 'Mark unpacked' : 'Mark packed'}
      className={`w-5 h-5 rounded-[var(--radius-sm)] border-2 flex items-center justify-center transition-all ${packed
        ? 'bg-success border-success text-white animate-check-pop'
        : 'border-border-strong hover:border-accent'
        } ${disabled ? 'cursor-default opacity-80' : ''}`}
    >
      <Checkbox.Indicator>
        <svg width="14" height="14" viewBox="0 0 12 12" fill="none" className="sm:w-[10px] sm:h-[10px]">
          <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Checkbox.Indicator>
    </Checkbox.Root>
  )
}

// ── Assignee Pill ───────────────────────────────────────────────────────────
export function AssigneePill({ value, packedBy, isPacked, onChange, tripTravelers, resolveProfile, currentUserProfile, disabled }) {
  // Normalize to array of IDs, merge currentUserProfile if not already present
  const allTravelers = useMemo(() => {
    const ids = [...tripTravelers]
    if (currentUserProfile?.id && !ids.includes(currentUserProfile.id)) {
      ids.unshift(currentUserProfile.id)
    }
    return ids
  }, [tripTravelers, currentUserProfile])

  const assignees = Array.isArray(value) ? value : (value === 'shared' ? allTravelers : (value ? [value] : []))

  let displayNode = null
  let displayName = ''

  if (assignees.length > 1) {
    displayNode = (
      <div className="flex flex-row items-center">
        <div className="flex -space-x-1">
          {assignees.slice(0, 3).map((tId, i) => {
            const p = resolveProfile(tId)
            if (!p) return null
            return (
              <div key={tId} style={{ zIndex: 10 - i }} className="rounded-full flex shrink-0 ring-[1.5px] ring-bg-secondary">
                <AvatarCircle profile={p} size={16} />
              </div>
            )
          })}
        </div>
      </div>
    )
    displayName = assignees.map(id => resolveProfile(id)?.name).filter(Boolean).join(', ')
  } else if (assignees.length === 1) {
    const p = resolveProfile(assignees[0])
    if (p) {
      displayNode = (
        <div className="flex items-center gap-1">
          <AvatarCircle profile={p} size={16} />
          <span className="text-[12px] text-text-secondary truncate max-w-[65px]">{p.name?.split(' ')[0]}</span>
        </div>
      )
      displayName = p.name
    } else {
      displayNode = (
        <div className={`w-[16px] h-[16px] flex items-center justify-center rounded-full border border-dashed border-border text-text-muted shrink-0 bg-transparent transition-colors ${disabled ? '' : 'hover:bg-bg-hover'}`}>
          <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
        </div>
      )
      displayName = 'Unassigned'
    }
  } else {
    displayNode = (
      <div className={`w-[16px] h-[16px] flex items-center justify-center rounded-full border border-dashed border-border text-text-muted shrink-0 bg-transparent transition-colors ${disabled ? '' : 'hover:bg-bg-hover'}`}>
        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
      </div>
    )
    displayName = 'Unassigned'
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild disabled={disabled}>
        <button
          className={`inline-flex items-center rounded-full border border-transparent transition-all focus:outline-none ${disabled ? 'cursor-default' : 'hover:ring-[2px] ring-accent/30'}`}
          title={displayName}
        >
          {displayNode}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          className="z-[9999] rounded-[var(--radius-md)] border border-border bg-bg-card min-w-[170px] py-1 animate-scale-in focus:outline-none"
        >
          {allTravelers.map(tId => {
            const p = resolveProfile(tId)
            if (!p) return null
            const isSelected = assignees.includes(tId)
            return (
              <DropdownMenu.CheckboxItem
                key={tId}
                checked={isSelected}
                onCheckedChange={checked => {
                  const next = checked ? [...assignees, tId] : assignees.filter(id => id !== tId)
                  onChange(next)
                }}
                onSelect={e => e.preventDefault()}
                className="flex items-center gap-2 px-3 py-1.5 text-xs cursor-pointer select-none outline-none text-text-secondary data-[highlighted]:bg-bg-hover data-[highlighted]:text-text-primary"
              >
                <div className="flex-1 flex items-center gap-2">
                  <AvatarCircle profile={p} size={16} />
                  <span className="truncate">{p.name}</span>
                </div>
                <DropdownMenu.ItemIndicator>
                  <svg className="w-3.5 h-3.5 text-accent shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.CheckboxItem>
            )
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
