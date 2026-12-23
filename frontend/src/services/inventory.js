export const CATEGORIES = ['Machine', 'Bar', 'Plates', 'Rope', 'Weights', 'Bench', 'Accessory'];

// [css class, label] for one inventory row
export function stateOf(item) {
  if (item.available === 0) return ['down', 'Under maintenance'];
  if (item.in_maintenance > 0) return ['partial', 'Some under maintenance'];
  return ['available', 'All available'];
}
