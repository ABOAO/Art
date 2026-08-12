export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

/** 12,836 → 「12,836」 */
export function formatNumber(value: number): string {
  return value.toLocaleString('zh-TW');
}
