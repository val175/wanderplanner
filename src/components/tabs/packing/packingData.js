// ── Category config ─────────────────────────────────────────────────────────
export const CATEGORIES = [
  { id: 'documents', label: 'Documents', emoji: '📄' },
  { id: 'clothing', label: 'Clothing', emoji: '👕' },
  { id: 'tech', label: 'Tech', emoji: '📱' },
  { id: 'toiletries', label: 'Toiletries', emoji: '🧴' },
  { id: 'misc', label: 'Misc', emoji: '📦' },
]

export const STARTER_ITEMS = [
  { name: 'Passports', category: 'documents', qty: 1 },
  { name: 'Travel insurance printouts', category: 'documents', qty: 1 },
  { name: 'Flight / hotel confirmations', category: 'documents', qty: 1 },
  { name: 'Local SIM or roaming notes', category: 'documents', qty: 1 },
  { name: 'T-shirts', category: 'clothing', qty: 6 },
  { name: 'Comfortable walking shoes', category: 'clothing', qty: 1 },
  { name: 'Light jacket / rain layer', category: 'clothing', qty: 1 },
  { name: 'Underwear & socks', category: 'clothing', qty: 7 },
  { name: 'Phone charger', category: 'tech', qty: 1 },
  { name: 'Universal power adapter', category: 'tech', qty: 1 },
  { name: 'Portable battery pack', category: 'tech', qty: 1 },
  { name: 'Earphones / earbuds', category: 'tech', qty: 1 },
  { name: 'Toothbrush & toothpaste', category: 'toiletries', qty: 1 },
  { name: 'Sunscreen SPF 50+', category: 'toiletries', qty: 1 },
  { name: 'Deodorant', category: 'toiletries', qty: 1 },
  { name: 'Prescription medication', category: 'toiletries', qty: 1 },
  { name: 'Reusable water bottle', category: 'misc', qty: 1 },
  { name: 'Snacks for the plane', category: 'misc', qty: 1 },
  { name: 'Travel pillow', category: 'misc', qty: 1 },
]

// ── Trip-type templates ───────────────────────────────────────────────────────
// Each adds a focused set of items on top of whatever's already in the list.
// Names are deduped (case-insensitive) so chips can be tapped freely.
export const PACKING_TEMPLATES = [
  {
    id: 'beach', label: 'Beach', emoji: '🏖️',
    items: [
      { name: 'Swimsuit', category: 'clothing', qty: 2 },
      { name: 'Beach towel', category: 'misc', qty: 1 },
      { name: 'Flip-flops / sandals', category: 'clothing', qty: 1 },
      { name: 'Sunscreen SPF 50+', category: 'toiletries', qty: 1 },
      { name: 'After-sun / aloe', category: 'toiletries', qty: 1 },
      { name: 'Sunglasses', category: 'misc', qty: 1 },
      { name: 'Sun hat', category: 'clothing', qty: 1 },
      { name: 'Dry bag', category: 'misc', qty: 1 },
      { name: 'Snorkel mask', category: 'misc', qty: 1 },
    ],
  },
  {
    id: 'city', label: 'City break', emoji: '🏙️',
    items: [
      { name: 'Comfortable walking shoes', category: 'clothing', qty: 1 },
      { name: 'Day backpack', category: 'misc', qty: 1 },
      { name: 'Smart-casual outfit', category: 'clothing', qty: 1 },
      { name: 'Reusable water bottle', category: 'misc', qty: 1 },
      { name: 'Portable battery pack', category: 'tech', qty: 1 },
      { name: 'Travel umbrella', category: 'misc', qty: 1 },
      { name: 'Transit card / metro pass', category: 'documents', qty: 1 },
    ],
  },
  {
    id: 'winter', label: 'Winter sports', emoji: '⛷️',
    items: [
      { name: 'Ski jacket', category: 'clothing', qty: 1 },
      { name: 'Thermal base layers', category: 'clothing', qty: 2 },
      { name: 'Waterproof gloves', category: 'clothing', qty: 1 },
      { name: 'Beanie', category: 'clothing', qty: 1 },
      { name: 'Wool socks', category: 'clothing', qty: 3 },
      { name: 'Ski goggles', category: 'misc', qty: 1 },
      { name: 'Lip balm SPF', category: 'toiletries', qty: 1 },
      { name: 'Hand warmers', category: 'misc', qty: 2 },
    ],
  },
  {
    id: 'camping', label: 'Camping', emoji: '⛺',
    items: [
      { name: 'Tent', category: 'misc', qty: 1 },
      { name: 'Sleeping bag', category: 'misc', qty: 1 },
      { name: 'Headlamp / flashlight', category: 'tech', qty: 1 },
      { name: 'Camping stove', category: 'misc', qty: 1 },
      { name: 'Insect repellent', category: 'toiletries', qty: 1 },
      { name: 'First-aid kit', category: 'toiletries', qty: 1 },
      { name: 'Multi-tool', category: 'misc', qty: 1 },
      { name: 'Refillable water filter', category: 'misc', qty: 1 },
    ],
  },
  {
    id: 'festival', label: 'Festival', emoji: '🎪',
    items: [
      { name: 'Festival tickets / wristband', category: 'documents', qty: 1 },
      { name: 'Earplugs', category: 'misc', qty: 1 },
      { name: 'Portable battery pack', category: 'tech', qty: 1 },
      { name: 'Poncho / rain jacket', category: 'clothing', qty: 1 },
      { name: 'Bumbag / crossbody bag', category: 'misc', qty: 1 },
      { name: 'Reusable water bottle', category: 'misc', qty: 1 },
      { name: 'Wet wipes', category: 'toiletries', qty: 1 },
    ],
  },
  {
    id: 'business', label: 'Business', emoji: '💼',
    items: [
      { name: 'Laptop & charger', category: 'tech', qty: 1 },
      { name: 'Blazer / suit', category: 'clothing', qty: 1 },
      { name: 'Dress shirts', category: 'clothing', qty: 3 },
      { name: 'Dress shoes', category: 'clothing', qty: 1 },
      { name: 'Business cards', category: 'documents', qty: 1 },
      { name: 'Notebook & pen', category: 'misc', qty: 1 },
      { name: 'Universal power adapter', category: 'tech', qty: 1 },
    ],
  },
]
