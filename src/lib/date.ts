const pad = (n: number) => String(n).padStart(2, '0')
/** Local calendar day as YYYY-MM-DD. */
export const key = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parse = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12) }
export const add = (k: string, n: number) => { const d = parse(k); d.setDate(d.getDate() + n); return key(d) }
export const diff = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5)
/** 0 = Monday */
export const weekday = (k: string) => (parse(k).getDay() + 6) % 7
export const monday = (k: string) => add(k, -weekday(k))
