export const KG_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25], LB_PLATES = [45, 35, 25, 10, 5, 2.5]
export const BAR = { kg: 20, lb: 45 }
/** Plates on each side of the bar, heaviest first. `left` is what cannot be loaded. */
export function plates(total: number, unit: 'kg' | 'lb') {
  let side = (total - BAR[unit]) / 2; const out: number[] = []
  for (const p of unit === 'kg' ? KG_PLATES : LB_PLATES) while (side >= p - 1e-6 && out.length < 9) { out.push(p); side -= p }
  return { plates: side < -1e-6 ? [] : out, left: Math.max(0, side * 2) }
}
export const LB = 2.2046226218
export const toUnit = (kg: number, u: 'kg' | 'lb') => (u === 'kg' ? kg : kg * LB)
export const fromUnit = (v: number, u: 'kg' | 'lb') => (u === 'kg' ? v : v / LB)
/** Trims floating point noise: 42.5, 42, 0.5 */
export const tidy = (v: number, dp = 2) => String(+v.toFixed(dp))
export const showWeight = (kg: number, u: 'kg' | 'lb') => tidy(toUnit(kg, u), u === 'kg' ? 2 : 1)
