export const TOPPINGS = [
  { id: 'cheese', name: 'Extra Cheese', color: '#FACC15', unlockDay: 1 },
  { id: 'tomato', name: 'Tomato', color: '#EF4444', unlockDay: 2 },
  { id: 'onion', name: 'Onion', color: '#C084FC', unlockDay: 3 },
  { id: 'capsicum', name: 'Capsicum', color: '#22C55E', unlockDay: 6 },
  { id: 'mushroom', name: 'Mushroom', color: '#A8A29E', unlockDay: 8 },
  { id: 'olive', name: 'Olive', color: '#1E293B', unlockDay: 11 },
  { id: 'corn', name: 'Sweet Corn', color: '#FDE047', unlockDay: 14 },
  { id: 'paneer', name: 'Paneer', color: '#FEF3C7', unlockDay: 17 },
  { id: 'jalapeno', name: 'Jalapeno', color: '#15803D', unlockDay: 21 },
  { id: 'chicken', name: 'Roast Chicken', color: '#D97706', unlockDay: 25 },
];

export const RECIPES = [
  { id: 'margherita', name: 'Classic Cheese', toppings: ['cheese'], minDay: 1 },
  { id: 'tomato_fresh', name: 'Fresh Tomato', toppings: ['cheese', 'tomato'], minDay: 2 },
  { id: 'onion_crunch', name: 'Onion Crunch', toppings: ['cheese', 'onion'], minDay: 3 },
  { id: 'tomato_onion', name: 'Garden Duo', toppings: ['tomato', 'onion'], minDay: 3 },
  { id: 'pepper_zing', name: 'Green Pepper', toppings: ['cheese', 'capsicum'], minDay: 6 },
  { id: 'fiesta_veggie', name: 'Bell & Onion', toppings: ['onion', 'capsicum'], minDay: 6 },
  { id: 'triple_garden', name: 'Triple Garden', toppings: ['tomato', 'onion', 'capsicum'], minDay: 7 },
  { id: 'shroom_melt', name: 'Shroom Melt', toppings: ['cheese', 'mushroom'], minDay: 8 },
  { id: 'forest_bake', name: 'Forest Bake', toppings: ['mushroom', 'onion'], minDay: 8 },
  { id: 'classic_veggie', name: 'House Veggie', toppings: ['tomato', 'capsicum', 'mushroom'], minDay: 9 },
  { id: 'olive_bistro', name: 'Olive Bistro', toppings: ['cheese', 'olive'], minDay: 11 },
  { id: 'mediterranean', name: 'Mediterranean', toppings: ['tomato', 'olive', 'onion'], minDay: 12 },
  { id: 'corn_delight', name: 'Golden Corn', toppings: ['cheese', 'corn'], minDay: 14 },
  { id: 'sweet_crunch', name: 'Corn & Pepper', toppings: ['corn', 'capsicum'], minDay: 15 },
  { id: 'corn_olive', name: 'Sunny Olive', toppings: ['corn', 'olive', 'onion'], minDay: 16 },
  { id: 'paneer_classic', name: 'Royal Paneer', toppings: ['cheese', 'paneer'], minDay: 17 },
  { id: 'paneer_tikka', name: 'Paneer Crunch', toppings: ['paneer', 'onion', 'capsicum'], minDay: 18 },
  { id: 'paneer_corn', name: 'Paneer & Corn', toppings: ['paneer', 'corn', 'tomato'], minDay: 19 },
  { id: 'jalapeno_fire', name: 'Jalapeno Zing', toppings: ['cheese', 'jalapeno'], minDay: 21 },
  { id: 'spicy_veggie', name: 'Spicy Fiesta', toppings: ['jalapeno', 'onion', 'corn'], minDay: 22 },
  { id: 'spicy_paneer', name: 'Peri Paneer', toppings: ['paneer', 'jalapeno', 'capsicum'], minDay: 23 },
  { id: 'chicken_roast', name: 'Roast Chicken', toppings: ['cheese', 'chicken'], minDay: 25 },
  { id: 'chicken_pepper', name: 'Smoky Chicken', toppings: ['chicken', 'onion', 'capsicum'], minDay: 26 },
  { id: 'chicken_olive', name: 'Chef Chicken', toppings: ['chicken', 'olive', 'mushroom'], minDay: 28 },
  { id: 'chicken_fire', name: 'Blaze Chicken', toppings: ['chicken', 'jalapeno', 'corn'], minDay: 30 },
  { id: 'empire_supreme', name: 'Empire Supreme', toppings: ['cheese', 'tomato', 'mushroom', 'olive'], minDay: 33 },
];

export const CUSTOMER_TYPES = {
  regular: { id: 'regular', label: 'Regular', patienceSec: 36, pizzas: 1, bonusScore: 0, strictPerfect: false },
  office: { id: 'office', label: 'Office Worker', patienceSec: 25, pizzas: 1, bonusScore: 30, strictPerfect: false },
  student: { id: 'student', label: 'Student', patienceSec: 32, pizzas: 1, bonusScore: 10, strictPerfect: false },
  family: { id: 'family', label: 'Family (x2)', patienceSec: 52, pizzas: 2, bonusScore: 60, strictPerfect: false },
  critic: { id: 'critic', label: 'Food Critic', patienceSec: 38, pizzas: 1, bonusScore: 120, strictPerfect: true },
  vip: { id: 'vip', label: 'VIP Guest', patienceSec: 34, pizzas: 1, bonusScore: 140, strictPerfect: false },
  rider: { id: 'rider', label: 'Delivery Rider', patienceSec: 27, pizzas: 1, bonusScore: 45, strictPerfect: false },
};

export const LOCATIONS = [
  { id: 'street_cart', name: 'Street Cart', days: [1, 8], color: '#EA580C' },
  { id: 'corner_shop', name: 'Corner Shop', days: [9, 16], color: '#DC2626' },
  { id: 'mall_outlet', name: 'Mall Outlet', days: [17, 24], color: '#B91C1C' },
  { id: 'beach_cafe', name: 'Beach Cafe', days: [25, 32], color: '#0284C7' },
  { id: 'sky_restaurant', name: 'Sky Restaurant', days: [33, 40], color: '#7C3AED' },
];

export const SHOP_STAR_UPGRADES = [
  { id: 'twin_oven', starsRequired: 3, label: 'Twin Oven (2 Slots + Slower Burn)' },
  { id: 'patio_seats', starsRequired: 8, label: 'Patient Seating (+20% Patience)' },
  { id: 'helper_chef', starsRequired: 15, label: 'Helper Chef (Auto-Preps Dough)' },
  { id: 'triple_oven', starsRequired: 24, label: 'Turbo Oven (3 Slots + Wider Sweet Spot)' },
  { id: 'sky_decor', starsRequired: 35, label: 'Signature Decor (+10% Order Score)' },
];

const EVENT_NAMES = {
  5: 'Birthday Rush',
  10: 'Cricket Final Night',
  15: 'Festival Order',
  20: 'Critic Visit',
  25: 'Beach Carnival',
  30: 'Midnight Cravings',
  35: 'City Food Expo',
  40: 'Grand Empire Gala',
};

const DAY_NOTES = {
  1: 'Guided Day: Tap Dough → Sauce → Cheese, bake in Green Zone, slice & serve!',
  2: 'Fresh Tomatoes unlocked!',
  3: 'Crispy Onions & Oven Timing focus!',
  4: 'Busy Lunch! Use multiple oven slots fast!',
  5: 'Birthday Rush! High energy party orders!',
  6: 'Crunchy Capsicum added to menu!',
  7: 'Hurried Office Workers arrive—serve briskly!',
  8: 'Earthy Mushrooms unlocked!',
  9: 'Food Critic Visit: Serve Green-Zone perfection!',
  10: 'Cricket Final Night: Big match crowd!',
};

export function getPizzaLocation(dayNum) {
  return LOCATIONS.find((l) => dayNum >= l.days[0] && dayNum <= l.days[1]) || LOCATIONS[4];
}

export function buildPizzaDayConfig(dayNum) {
  const safeDay = Math.min(40, Math.max(1, Math.floor(Number(dayNum || 1))));
  const loc = getPizzaLocation(safeDay);
  const isEvent = safeDay % 5 === 0;
  const eventName = EVENT_NAMES[safeDay] || null;
  const durationSec = safeDay === 1 ? 105 : isEvent ? 140 : 125;
  const salesTarget =
    safeDay === 1
      ? 220
      : Math.round(350 + (safeDay - 1) * 45 + (isEvent ? 140 : 0));

  const customerPool = ['regular', 'student'];
  if (safeDay >= 4) customerPool.push('rider');
  if (safeDay >= 7) customerPool.push('office');
  if (safeDay >= 9) customerPool.push('critic');
  if (safeDay >= 12) customerPool.push('family');
  if (safeDay >= 15) customerPool.push('vip');

  return {
    day: safeDay,
    name: eventName ? `Day ${safeDay}: ${eventName}` : `Day ${safeDay} • ${loc.name}`,
    location: loc,
    isEvent,
    eventName,
    note: DAY_NOTES[safeDay] || (eventName ? `${eventName} — Extra rush & bonuses!` : `Serve hungry ${loc.name} regulars!`),
    durationSec,
    salesTarget,
    starThresholds: [salesTarget, Math.round(salesTarget * 1.35), Math.round(salesTarget * 1.7)],
    guided: safeDay === 1,
    customerPool,
  };
}

export function isRecipeMatch(pizzaToppings, orderRecipe) {
  if (!pizzaToppings || !orderRecipe) return false;
  const a = [...new Set(pizzaToppings)].sort();
  const b = [...new Set(orderRecipe.toppings)].sort();
  if (a.length !== b.length) return false;
  return a.every((v, idx) => v === b[idx]);
}
