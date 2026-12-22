import { createPortal } from 'react-dom'
import { Plus } from 'lucide-react'
import { hapticImpact } from '../../utils/haptics'

/**
 * A tab's main action on mobile. Sits on the same row as the Wanda button,
 * to its left, so neither covers the other.
 *
 * secondary: optional { label, icon, onClick, disabled, iconOnly }
 */
export default function MobileFab({ label, onClick, icon: Icon = Plus, secondary }) {
  const base = 'h-12 rounded-full px-4 text-sm font-semibold flex items-center gap-2 whitespace-nowrap focus-ring'
  const SecondaryIcon = secondary?.icon || Plus
  return createPortal(
    <div className="fixed right-[76px] bottom-[calc(72px+env(safe-area-inset-bottom))] z-40 flex items-center gap-2 md:hidden">
      {secondary && (
        <button
          onClick={() => { hapticImpact('light'); secondary.onClick() }}
          disabled={secondary.disabled}
          aria-label={secondary.iconOnly ? secondary.label : undefined}
          title={secondary.title}
          className={`${base} bg-bg-card border border-border text-text-primary disabled:text-text-muted disabled:cursor-not-allowed ${secondary.iconOnly ? 'w-12 !px-0 justify-center' : ''}`}
        >
          <SecondaryIcon size={16} aria-hidden="true" />
          {!secondary.iconOnly && secondary.label}
        </button>
      )}
      <button onClick={() => { hapticImpact('medium'); onClick() }} className={`${base} bg-accent text-white`}>
        <Icon size={16} strokeWidth={2.5} aria-hidden="true" />
        {label}
      </button>
    </div>,
    document.body
  )
}
