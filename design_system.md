# Wanderplan — Design System Reference

> This document is the canonical source of truth for all UI patterns, tokens, and component conventions in Wanderplan. Follow these specs when building new features or modifying existing components. When in doubt, look at an existing correct usage rather than inventing a new pattern.

---

## Design Tokens

All design tokens are CSS custom properties defined in the global stylesheet. Use token-based classes for app surfaces and controls. Raw hex values are acceptable only in isolated data/config files, map/presentation art direction, and third-party asset SVG fills.

### Colors

| Token | Usage |
|-------|-------|
| `var(--color-bg-primary)` | Page background |
| `var(--color-bg-secondary)` | Subtle section backgrounds, toggle tracks |
| `var(--color-bg-card)` | Card surfaces, popovers, modals |
| `var(--color-bg-sidebar)` | Sidebar background |
| `var(--color-bg-input)` | Input field backgrounds |
| `var(--color-bg-hover)` | Interactive element hover state |
| `var(--color-text-primary)` | Primary readable text |
| `var(--color-text-secondary)` | Secondary/supporting text |
| `var(--color-text-muted)` | Labels, placeholders, captions |
| `var(--color-border)` | Borders, dividers |
| `var(--color-accent)` | Brand accent for borders, icons, charts and the map |
| `var(--background-color-accent)` | Darker accent for `bg-accent` fills such as buttons |
| `var(--color-danger)` | Destructive actions, error states |

In Tailwind, these are surfaced as: `text-text-primary`, `bg-bg-card`, `border-border`, `text-accent`, etc.

### Border Radius

| Token | Tailwind | Usage |
|-------|----------|-------|
| `var(--radius-sm)` | `rounded-[var(--radius-sm)]` | Small interactive elements (toggle bg, day cells) |
| `var(--radius-md)` | `rounded-[var(--radius-md)]` | Inputs, selects, buttons, cards |
| `var(--radius-lg)` | `rounded-[var(--radius-lg)]` | Modals, popovers, drawers |
| `var(--radius-pill)` | `rounded-[var(--radius-pill)]` | Status badges, count chips, progress bars |

**Anti-pattern:** Do not use `rounded-full` for status badges or count chips — use `rounded-[var(--radius-pill)]` so the radius matches the token across themes.

---

## Typography

### Font Sizes

Use Tailwind's semantic size classes. **Never use arbitrary pixel sizes** (`text-[10px]`, `text-[13px]`, etc.) unless explicitly listed as an intentional exception below.

| Tailwind class | CSS size | Usage |
|----------------|----------|-------|
| `text-xs` | 12px | Labels, captions, badges, metadata, table headers |
| `text-sm` | 14px | Body text, inputs, list items, drawer fields |
| `text-base` | 16px | Card titles, medium emphasis |
| `text-lg` | 18px | Section headers |
| `text-xl`+ | 20px+ | Page/modal titles, hero text |

#### Intentional exceptions (do NOT change these)
- `text-[10px]` in `TripHeader.jsx` → `ProgressRing` label (`labelClassName`) — 12px overflows the ring SVG
- `text-[10px]` in `TripHeader.jsx` → `<kbd>` keyboard shortcut badge — intentionally tiny, matches system UI convention
- `text-[10px]` in compact visualization chips where the content would otherwise wrap or lose meaning

### Font Families

- `font-heading` (Anthropic Sans) — use for headings, buttons, labels, navigation, and most UI chrome.
- `font-body` maps to the same sans stack and should stay limited to explicit prose/editorial treatment when needed.
- `.wanda-serif` (Instrument Serif italic) — use only for the word "Wanda" in Wanda-branded UI.

---

## Labels (Section Headers / Form Labels)

### Canonical spec
```
text-xs font-semibold text-text-muted uppercase tracking-wider
```

### Shared component
```jsx
import Label from '../shared/Label'

<Label>Category</Label>
<Label className="mb-2">Budget Limits</Label>
```

**Anti-patterns to avoid:**
- `font-bold` instead of `font-semibold` — too heavy
- `tracking-widest` instead of `tracking-wider` — too spaced
- `text-[10px]` or `text-[11px]` instead of `text-xs` — non-standard size
- `font-heading` on labels — reserved for actual headings

---

## Status Badges / Pills

### Baseline spec (from `StatusBadge.jsx`)
```
inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-[var(--radius-pill)]
```

### Inline contextual badges (booking status, todo priority, etc.)
Use `font-semibold` (slightly bolder than the global badge, intentional for inline contrast):
```
inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-[var(--radius-pill)]
```

### Count chips (e.g., kanban column counts, notification dots)
```
inline-flex items-center justify-center px-2 py-0.5 text-xs font-semibold rounded-[var(--radius-pill)] bg-bg-secondary text-text-muted
```

### Generic badge primitive
- Use `src/components/shared/Badge.jsx` for reusable semantic badges.
- Default tone should be neutral unless the content itself conveys status, priority, or alert state.
- Keep badge labels short. When the content gets longer than a word or two, it should probably be a `Label`, `Button`, or inline text instead.

### Anti-patterns
- `rounded-full` → use `rounded-[var(--radius-pill)]`
- `text-[10px]` → use `text-xs`
- `px-2` on primary badges → use `px-2.5`
- `py-1` → use `py-0.5`
- `font-heading` on badges — never

---

## Buttons

Buttons are provided by `src/components/shared/Button.jsx`. Always use the shared component.

| Variant | Usage |
|---------|-------|
| `variant="primary"` (default) | Primary actions: "Add", "Save", "Confirm" |
| `variant="secondary"` | Secondary/filter actions: "Cancel", "Export", column toggles |
| `variant="ghost"` | Icon-only or subtle inline actions |
| `variant="danger"` | Destructive actions: "Delete" |

| Size | Usage |
|------|-------|
| `size="sm"` | Toolbar actions, tab header buttons |
| `size="md"` (default) | Modal/drawer actions |
| `size="lg"` | Primary CTAs in empty state or hero sections |

Shared button behavior:
- Use `Button` for all primary, secondary, ghost, and destructive actions.
- Keep focus rings and disabled state styling in the shared component instead of duplicating them.
- Prefer `Button` over raw `<button>` unless the control is purely structural inside another primitive.

## Cards

Use `src/components/shared/Card.jsx` for surfaces that need the standard border/radius treatment.

- Default: static surface with `bg-bg-card border border-border rounded-[var(--radius-md)]`
- Hoverable surface: pass `hover`
- Interactive surface: pass `onClick`; the shared card renders as a button with accessible focus styling
- Default padding: `p-5`; override with `padding="p-0"` or a tighter spacing class when the card contains its own layout chrome

---

## Inputs

Standard input pattern:
```jsx
<input
  className="w-full text-sm bg-bg-input border border-border rounded-[var(--radius-md)]
             text-text-primary placeholder:text-text-muted px-3 py-2
             focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40
             focus-visible:ring-offset-2 focus-visible:ring-offset-bg-primary transition-colors"
/>
```

Compact (drawer/inline) variant — use `px-2 py-1.5`:
```jsx
<input
  className="w-full text-sm bg-bg-input border border-border rounded-[var(--radius-md)]
             text-text-primary placeholder:text-text-muted px-2 py-1.5
             focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40
             focus-visible:ring-offset-2 focus-visible:ring-offset-bg-primary transition-colors"
/>
```

Shared select pattern:
- `src/components/shared/Select.jsx` is the canonical dropdown primitive.
- Use `bg-bg-input`, `rounded-[var(--radius-md)]`, and the tokenized focus ring for all select triggers.
- Keep the trigger text aligned with standard inputs instead of inventing per-tab dropdown styles.

### Canonical input primitive
- Use `src/components/shared/Input.jsx` for all single-line text, search, email, URL, number, and compact inline inputs.
- Default input density should match `text-sm` with `px-3 py-2`; use the `sm` size for compact controls that need `px-2 py-1.5`.
- Avoid rebuilding input chrome in feature components unless the control is intentionally a special-case editor or in-canvas tool.

## Modals

Use `src/components/shared/Modal.jsx` for all dialogs, drawers, and sheet-style forms.

- Mobile: bottom sheet with rounded top corners and safe-area padding
- Desktop: centered dialog with the same surface tokens
- Always provide a `Dialog.Title` through the shared component
- Keep the close control inside the modal chrome instead of duplicating a separate header bar
- Prefer the shared modal surface over custom overlays so focus handling and escape behavior stay consistent
- Use the shared overlay opacity and content shell for any custom portal-based dialog that cannot use `Modal` directly.
- Destructive confirmations should use `ConfirmDialog`, not a generic dialog. Prefer Undo (see Deleting Things).
- Add/edit dialogs should be a real `<form onSubmit>` with a `type="submit"` button, so Enter works.

---

## Tab Headers

All tab toolbars use the `TabHeader` component from `src/components/common/TabHeader.jsx`.

```jsx
import TabHeader from '../common/TabHeader'

<TabHeader
  leftSlot={
    // Search input or stats/progress bar
  }
  rightSlot={
    // Filters (Select), view toggles, action buttons
  }
/>
```

`TabHeader` handles: responsive flex layout (`flex-col` on mobile → `flex-row` on desktop), border-bottom, and consistent padding. It should observe the nearest tab panel via a ref-driven scroll signal rather than a document query. Do not re-implement this with a custom `div`.

---

## Empty States

Use `src/components/shared/EmptyState.jsx` for all empty states. Never use inline `<p>` or custom `<div>` with centered text.

```jsx
import EmptyState from '../shared/EmptyState'

// Full-section empty (default)
<EmptyState
  emoji="🎫"
  title="No bookings added yet."
  subtitle="Enter one below or drop a booking board."
/>

// In-card / compact empty
<EmptyState
  emoji="💰"
  title="No budget limits defined"
  compact
  className="border-none bg-transparent"
/>
```

| Prop | Default | Usage |
|------|---------|-------|
| `emoji` | required | Visual icon |
| `title` | required | Short descriptive label |
| `subtitle` | — | Optional helper text |
| `compact` | `false` | Use inside cards/tables where full padding is too large |
| `className` | `''` | Pass `border-none bg-transparent` to strip card-like styling inside container elements |

Empty-state guidance:
- Keep the composition centered and short.
- Use `action` for the primary CTA, and `wandaPrompt` when Wanda can help users move forward.
- Prefer this shared block over inventing a one-off hero or helper message inside each tab.

---

## Text Colours and Contrast

Small text must reach a 4.5:1 contrast ratio. `text-accent`, `text-success`, `text-info`, `text-warning` and `text-danger` therefore use `--text-color-*` tokens in `src/index.css`: darker than the matching `bg-*` / `border-*` colour in light mode, lighter in dark mode.

- Don't fade text with `text-text-muted/60` and similar. Muted is already the lightest readable grey.
- Every icon-only button needs an `aria-label`, and so does every `Select` without a linked label.
- Controls that appear on hover must also appear on keyboard focus and on touch.
- `bg-accent` and `bg-danger` use `--background-color-*` tokens, dark enough for white text (4.8:1 and up). Don't put text on `bg-[var(--color-accent)]`: the brand orange is only 3.1:1.
- Danger is redder than the accent, so a delete button never looks like the main button.

---

## Mobile Floating Button

Each tab's main action on phones is a `MobileFab` (`src/components/shared/MobileFab.jsx`). It sits to the left of the Wanda button; don't position one by hand, or the two will overlap. Pair it with a `hidden md:inline-flex` button in the `TabHeader`.

---

## Deleting Things

Delete straight away and offer Undo, using `deleteWithUndo(action, name)` from `src/hooks/useUndoableDelete.js`. Undo keeps edits made after the delete, including other people's. Use `ConfirmDialog` only where Undo can't restore everything, such as deleting a trip or a poll.

---

## Tables
All tables (e.g., Budget Spending Log, Bookings Table, Packing Table) must follow these strict style rules to maintain a lightweight, spreadsheet-like feel:
- **Container**: Wrap the table in a `<Card className="overflow-hidden">` with an inner `<div className="overflow-x-auto scrollbar-thin">`. The Card provides the border, background, and the outer breathing room.
- **Surface Borders**: All table/kanban/calendar primary surfaces must use `border border-border` (never `/10` or `/50`) so tabs share the same visual weight.
- **Headers (`<th>`)**: `px-2 py-2 text-xs font-semibold uppercase tracking-widest text-text-muted`. No background colors.
- **Rows (`<tr>`)**: `border-t border-border/20 hover:bg-bg-hover transition-colors`.
- **Cells (`<td>`)**: `px-2 py-3 align-middle text-sm`. No vertical borders (`border-r`) between columns.
- **Inputs (`EditableText`)**: Add `inputClassName="w-full"` on every table cell `EditableText` so the input stays within its column width. Amounts should always be formatted via `formatCurrency`.
- **No Horizontal Scroll**: Adding or modifying columns must **never** introduce a horizontal scrollbar. For `table-fixed` tables, the **`<th>` header width is the binding constraint** — the browser locks every column to the header width and clips any `<td>` content that exceeds it. The `<td>` width attribute is only a hint in this mode. **Both `<th>` and `<td>` must use the same width value.** Action columns containing icons (pencil, trash, toggle) must declare `w-[80px]` on both the `<th>` and `<td>` (custom table), or `size: 72` (TanStack Table column def). For flex-based list layouts (e.g. TodoTab), the header spacer `<div>` must match the corresponding item action `<div>` width exactly. Never use `w-10` or `w-[40px]` for any action column that holds two icons — minimum is `w-[80px]`.
- **Row Edit Mode (CitiesTab Standard)**: All table rows use a **row-level edit mode** triggered by the pencil icon — NOT per-column inline editing via `EditableText`. In view mode, cells display static text. Clicking the pencil replaces the entire `<tr>` with input fields and shows Check/X buttons. This requires: `isEditing` + `editData` state per row component; `startEdit()` copies current values to `editData`; `saveEdit()` calls `onUpdate` and exits edit mode; `onKeyDown` handles Enter (save) and Escape (cancel). Import `{ Pencil, Check, X }` from `lucide-react` in any table tab using this pattern.
- **Grouped Tables (e.g., Itinerary)**: For tables broken into collapsible groups, the outer container may use standard card-like classes (`border border-border rounded-[var(--radius-md)] overflow-hidden bg-bg-card`) with a custom stylized header instead of `Card`. The internal `<table>` structure, headers, and rows must still adhere strictly to the design rules above.

### Mobile Table-to-Card Pattern
For tabs with data tables (`BookingsTable`, Spending Log in `BudgetTab`, Packing List, Cities), wrap the desktop `<table>` / `<Card>` in `hidden md:block` and add a mobile-only sibling card list:

```jsx
{/* Mobile card view */}
<div className="flex flex-col gap-3 md:hidden">
  {data.map(item => (
    <div key={item.id} className="bg-bg-card border border-border p-3 rounded-[var(--radius-md)]">
      {/* Card content — reuse sub-components from the table column definitions */}
    </div>
  ))}
</div>

{/* Desktop table view */}
<Card className="hidden md:block overflow-hidden">
  {/* Original table unchanged */}
</Card>
```

**Rules:**
- Mobile cards map the same `data` array the table uses — never fetch or derive data differently
- Reuse existing sub-components (e.g. `PackedCheckbox`, `CategoryPill`) inside the card layout — they already handle touch sizing
- Delete buttons are always visible on cards (not `opacity-0 group-hover:opacity-100` like table rows)

---

## Common Patterns

### Qty Steppers (+ / − micro-buttons)
Increment/decrement icon buttons (e.g. in packing qty, seat counts) must use:
- `w-5 h-5 rounded-[var(--radius-sm)]` — **not** `rounded-full`. Circular + and − buttons feel out of place.
- `bg-bg-secondary hover:bg-bg-hover text-text-muted hover:text-text-primary transition-colors`.

### Category / Tag Pills
Inline category labels (e.g. packing category, booking type) use a **single neutral style** — do not apply per-category hardcoded colors (avoid `bg-cyan-500/10 text-cyan-600` etc.).
- **Classes**: `inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-pill)] text-xs font-medium border border-border bg-bg-secondary text-text-secondary hover:bg-bg-hover`
- The emoji + label inside provides sufficient visual distinction without color coding.

**Exception — ItineraryTab Only:** Activity cards/blocks in the Itinerary tab (table rows, kanban cards, and calendar blocks) may use per-category tinted backgrounds and borders for fast scanning. This exception does **not** apply to generic category/tag pills elsewhere in the app.

### View Toggles
When a tab offers multiple layouts (e.g. Table vs Board, Grid vs Table), the standard toggle control must look like this:
- **Container**: `flex bg-bg-secondary p-0.5 rounded-[var(--radius-md)] border border-border shrink-0`
- **Inactive Button**: `px-3 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors flex items-center gap-1.5 text-text-muted hover:text-text-secondary`
- **Active Button**: `px-3 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors flex items-center gap-1.5 bg-bg-card text-accent shadow-sm`

### Assigned Avatar Standard
When displaying a traveler in a table column (e.g., "Assigned" or "Payer"), follow the `<AvatarCircle> <FirstName>` pattern:
- **Component**: Use `<AvatarCircle profile={user} size={20} />` (or similar size).
- **Label**: Display only the first name (`name.split(' ')[0]`) in a `<span>`.
- **Styling**: `flex items-center gap-1.5`. Use `truncate` and `max-w-[80px]` on the name to prevent overflow.
- **Color**: Name text should usually be `text-text-secondary` at `text-[12px]`.

---

## Inconsistency Checklist (Pre-Merge Audit)
Before submitting a new component or UI refactor, ensure it passes this "AI Aesthetic Cleanliness" check:

1. **Primitive Alignment**: Does the component use `Radix UI` primitives for popovers, selects, and modals? (No manual `getBoundingClientRect` positioning).
2. **Token Compliance**: Are all colors using `bg-bg-*` or `text-text-*` tokens? Ensure no hardcoded `bg-blue-500` or `text-gray-400` classes exist.
3. **Shadow Ban**: Is there **zero** usage of `shadow-*` classes? (Exceptions: standard Radix `shadow-sm` on active view toggles only).
4. **Radii Consistency**: Are border radii using `var(--radius-*)`? Buttons/Inputs should be `md`, Modals `xl`.
5. **Interactive Symmetry**: Do hover/focus states match the "Gold Standard" (`DatePicker`, `Button`)?
6. **Focus Rings**: Are you using `focus:border-accent`? Avoid adding `focus:ring` unless absolutely necessary for accessibility.
7. **Pills & Badges**: Are status/category labels using the neutral `bg-bg-secondary` style instead of vibrant colored backgrounds?

---

## Maps & Cartography

All map-related UI must follow these standards to ensure visual coherence between the `OverviewTab` mini-map and the full-screen `WanderMapTab`.

### Map Style
- **Base style**: `mapbox://styles/mapbox/light-v11` — consistent across all map surfaces.
- **Fog**: Always `null` (disabled). No atmospheric effects; the design language is clean and flat.
- **Scroll zoom**: Disabled when embedded inline (e.g., `OverviewTab`). Enabled in full-screen `WanderMapTab`.

### WanderPath (Route Line)
The animated route line connecting destinations is a core brand element:
- **Color**: `#D97757` (brand accent = `--color-accent`).
- **Width**: `2.5px` at macro zoom, up to `3px` at micro zoom.
- **Opacity**: `1` at macro zoom, `0.45` at micro zoom (markers remain primary).
- **Animation**: Route lines are static by default; animations (Flow Path) are reserved for active navigation modes only.
- **Shadow Ban**: NO `filter: drop-shadow` or `line-blur`. Contrast via color only.

### Marker Anatomy (Tiered Hierarchy)

#### Tier 1 — Macro View City Markers (`zoom < 8`)

```
       ┌─────────┐  ← Dark label pill
       │  Tokyo  │    bg: #0F172A | text: white | font: 10px semibold
       └────┬────┘    rounded: 6px
            │  ← CSS triangle pointer (color matches border)
       ┌────┴────┐
       │  🇯🇵   │  ← Pin Head: w-9 h-9, rounded-full, bg-bg-card
       └─────────┘    border-2, color-coded:
                        Start:  #7CA2CE (blue)
                        End:    #E58F76 (coral)
                        Middle: #89A88F (sage)
```

- Label pill MUST use `bg-[#0F172A]` (not `bg-bg-card`) — legible over both light and dark map tiles.
- Never use Lucide icons in pin heads; always use country flag emoji from destination data.

#### Tier 2 — Micro View Activity Markers (`zoom ≥ 8`)
- **Shape**: `w-9 h-9` `bg-bg-card` `border border-border` `rounded-[var(--radius-md)]` (square, not circular).
- **Icon**: Category emoji only (🏨 🍽️ ✈️ etc.). No Lucide icons.
- **Hover label**: `bg-[#0F172A]` pill, `opacity-0 group-hover:opacity-100 transition-opacity`.
- **Hover border**: transitions to `border-accent`.

#### Tier 3 — Discovery Pins
- Plain `text-xl` emoji (✨), no container.
- `whileHover={{ scale: 1.2 }}` via Framer Motion.

### Map Overlays
- All floating controls: `bg-bg-card/90 backdrop-blur-xl border border-border`.
- **Shadow Ban**: Zero `shadow-*` on all overlays. Border alone provides elevation signal.
- Popups: `closeButton={false}`, `closeOnClick={false}`, `anchor="bottom-right"` to avoid covering the selected pin.
- **Popup Container**: MUST be transparent shells for internal components; default Mapbox tips (`.mapboxgl-popup-tip`) and background containers (`.mapboxgl-popup-content`) must be disabled or set to `background: none`.

### Haptics
| Action | Haptic |
|--------|--------|
| Toggle a layer | `hapticSelection()` |
| Click a pin or recenter | `hapticImpact('medium')` |

---

## Exceptions

These are the only deliberate departures from the standard system that should be preserved unless the design language changes:

- Micro text in dense geometry where `text-xs` would break layout or legibility.
- Map labels, charts, and screenshots where the UI is part of a visual artifact rather than a form or control.
- Brand-specific one-offs such as the Wanda serif wordmark treatment and presentation-mode art direction.
- Third-party logo fills and external data-driven colors in charts or maps.

---

## Performance / React Loading

- Lazy-load heavyweight tab panels and overlays from the app shell instead of importing everything into `App.jsx`.
- Keep the initial surface centered on the active tab and defer rare tools like WanderMap, AI panels, search overlays, and walkthrough modals.
- Prefer ref-driven effects for scroll and panel state. Avoid global DOM queries when the component can observe its own nearest container.

---

## Drawers

Drawers (booking, activity, todo) share a consistent internal layout:

- **Content wrapper spacing:** `space-y-6` (not `space-y-8`)
- **Section labels:** `<Label>` component
- **Input padding:** `px-2 py-1.5` (compact variant)
- **Textarea padding:** `px-2 py-1.5`

Reference: `BookingDrawer.jsx`, `ActivityDrawer.jsx` — these are the canonical drawer implementations.

---

## Navigation Arrows (Calendar / Carousel)

For prev/next navigation buttons (DatePicker, weather card, etc.), use Tailwind hover utilities. **Never use `onMouseEnter`/`onMouseLeave` JS handlers for hover styling.**

```jsx
<button
  type="button"
  onClick={prevMonth}
  className="w-7 h-7 flex items-center justify-center rounded-[var(--radius-sm)]
             bg-transparent hover:bg-bg-hover text-text-muted text-lg
             cursor-pointer transition-colors border-none"
>
  ‹
</button>
```

---

## Currency Formatting

Always use `formatCurrency(amount, currency)` from `src/utils/formatCurrency.js`. **Never hard-code currency symbols** (e.g., `₱`, `$`, `€`).

```jsx
import { formatCurrency } from '../../utils/formatCurrency'

// ✅ Correct
formatCurrency(totalSpent, trip.currency)

// ❌ Wrong
`₱${Math.round(totalSpent).toLocaleString()}`
```

---

## Sidebar Navigation

Section labels in the sidebar use the canonical label spec plus `px-3`:
```jsx
<p className="px-3 mb-1 text-xs font-semibold uppercase tracking-wider text-text-muted">
  The Plan
</p>
```

**Anti-pattern:** `text-[10px] tracking-widest` — use `text-xs tracking-wider`.

Sidebar conventions:
- Use `Label` for section headings and trip-group titles.
- Keep the trip switcher, tab list, and footer controls token-based instead of inline-styled.

---

## Conditional / Concert Theme Tab

The concert tab in the sidebar is hidden unless `activeTrip?.concertTheme` is truthy. This is filtered in `Sidebar.jsx` via:
```js
toolsTabs = toolsTabs.filter(t => !t.conditional || (t.conditional && activeTrip?.concertTheme))
```

When adding new conditional tabs, set `conditional: true` in `TAB_CONFIG` and ensure Sidebar's filter handles it.

---

## Deferred / Future Work

The following improvements are still open:

- **B5/M3:** Wanda mobile toggle fix for the AI assistant panel on mobile
- **B9:** React ErrorBoundary for tab-level error isolation
- **D1:** CelebrationEffect wiring when readiness reaches 100%
- **D3:** Wanda typing indicator
- **P1+P2:** Dynamic Wanda pills per active tab
- **F4:** Trip URL import UI
- **F1:** Co-traveler presence dots

---
