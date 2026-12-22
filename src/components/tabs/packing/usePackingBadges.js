import { useMemo } from 'react'

// ── Packing Badge Engine ──────────────────────────────────────────────────────
// Maps itinerary activity keywords → matching packing item keywords → badge emoji
const BADGE_RULES = [
  { activityPattern: /hik|trek|mountain|trail|climb/i, itemPattern: /shoe|sneaker|boot|footwear/i, badge: '🥾' },
  { activityPattern: /beach|swim|snorkel|dive|surf|pool/i, itemPattern: /swimsuit|swim|sunscreen|spf|towel|bikini/i, badge: '🩱' },
  { activityPattern: /ski|snowboard|snow|winter sport/i, itemPattern: /jacket|thermal|glove|beanie|snow|ski/i, badge: '❄️' },
  { activityPattern: /museum|gallery|theatre|theater|opera|formal|dinner|gala/i, itemPattern: /dress|blazer|suit|formal|heels|shirt/i, badge: '🎩' },
  { activityPattern: /camping|camp|overnight hike|bivouac/i, itemPattern: /sleeping bag|tent|torch|flashlight|camp/i, badge: '⛺' },
  { activityPattern: /rain|wet season|monsoon/i, itemPattern: /umbrella|raincoat|rain jacket|poncho/i, badge: '🌧️' },
  { activityPattern: /yoga|meditation|wellness|spa|fitness/i, itemPattern: /yoga|mat|activewear|gym/i, badge: '🧘' },
]

/**
 * Returns a Map<itemId, string[]> — badges for each packing item based on
 * what's in the itinerary.
 */
export function usePackingBadges(items, itinerary) {
  return useMemo(() => {
    const badgeMap = new Map()
    if (!itinerary?.length || !items?.length) return badgeMap

    // Collect all activity text from the entire itinerary
    const allActivityText = itinerary
      .flatMap(day => day.activities || [])
      .map(a => `${a.name || ''} ${a.notes || ''} ${a.location || ''}`)
      .join(' ')

    // Find which rules are triggered
    const triggeredBadges = BADGE_RULES.filter(rule => rule.activityPattern.test(allActivityText))
    if (!triggeredBadges.length) return badgeMap

    // For each item, check if any triggered badge applies
    items.forEach(item => {
      const itemText = `${item.name || ''} ${item.notes || ''}`
      const badges = triggeredBadges
        .filter(rule => rule.itemPattern.test(itemText))
        .map(rule => rule.badge)
      if (badges.length) badgeMap.set(item.id, badges)
    })

    return badgeMap
  }, [items, itinerary])
}
