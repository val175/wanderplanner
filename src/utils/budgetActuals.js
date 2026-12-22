// Alias groups: each entry is [canonical id, terms[] that map to it].
// Keeps spending entries like 'flight' rolling into a 'Flights' budget category.
const BUDGET_ALIASES = [
  ['flight',    ['flight', 'flights', 'airfare', 'airline', 'air']],
  ['food',      ['food', 'restaurant', 'restaurants', 'dining', 'meal', 'meals', 'drinks', 'drink', 'food & drink']],
  ['lodging',   ['lodging', 'hotel', 'accommodation', 'accommodations', 'hostel', 'resort', 'stay', 'airbnb']],
  ['activity',  ['activity', 'activities', 'tour', 'ticket', 'tickets', 'event', 'entrance', 'admission']],
  ['transport', ['transport', 'transportation', 'transfer', 'bus', 'train', 'taxi', 'grab', 'transit', 'car', 'ferry']],
  ['shopping',  ['shopping', 'retail', 'store', 'mall']],
  ['concert',   ['concert', 'music', 'show', 'festival', 'gig']],
]

/**
 * Resolves a category string (e.g. 'flight') to the exact name of a matching
 * budget category (e.g. 'Flights'). Returns the raw value if nothing matches.
 */
export function resolveToBudgetName(category, budget = []) {
  if (!category || !budget.length) return category
  const norm = String(category).toLowerCase().trim()

  // 1. Exact name match (case-insensitive)
  const exact = budget.find(b => b.name?.toLowerCase() === norm)
  if (exact) return exact.name

  // 2. Alias group match
  for (const [, terms] of BUDGET_ALIASES) {
    if (terms.includes(norm)) {
      const matched = budget.find(b => {
        const bNorm = b.name?.toLowerCase() ?? ''
        return terms.some(t => bNorm === t || bNorm.includes(t))
      })
      if (matched) return matched.name
    }
  }

  // 3. Substring match (budget name contains the category or vice-versa)
  const sub = budget.find(b => {
    const bNorm = b.name?.toLowerCase() ?? ''
    return bNorm.includes(norm) || norm.includes(bNorm)
  })
  return sub ? sub.name : category
}

/**
 * Recomputes budget[].actual from the spendingLog, which is the source of
 * truth. Also normalises entry categories to the resolved budget name.
 */
export function recomputeBudgetActuals(trip) {
  if (!trip?.budget?.length) return trip
  const totals = Object.fromEntries(trip.budget.map(b => [b.name, 0]))
  const spendingLog = (trip.spendingLog || []).map(entry => {
    const resolved = resolveToBudgetName(entry.category, trip.budget)
    if (totals[resolved] !== undefined) totals[resolved] += Number(entry.amount) || 0
    return resolved !== entry.category ? { ...entry, category: resolved } : entry
  })
  const budget = trip.budget.map(b => ({ ...b, actual: totals[b.name] ?? b.actual ?? 0 }))
  return { ...trip, spendingLog, budget }
}
