export function formatMoney(n: number): string {
  const s = Math.trunc(Math.abs(n))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${n < 0 ? '−' : ''}${s} кр.`;
}

/** Расстояние до причала: «250м». */
export const formatMeters = (m: number): string => `${Math.round(m)}м`;
