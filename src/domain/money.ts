export function clampAmountCents(input: unknown): number {
  if (typeof input !== 'number' || !Number.isFinite(input) || input < 0) return 0;
  return Math.min(Math.round(input), 1_000_000_000); // 上限 1000 万元/顿，防御异常输入
}

export function yuanToCents(yuan: string | number): number {
  if (typeof yuan === 'number') {
    return Number.isFinite(yuan) ? clampAmountCents(Math.round(yuan * 100)) : 0;
  }
  const cleaned = String(yuan).replace(/[^\d.]/g, '');
  if (!cleaned) return 0;
  const [intPart, decPart = ''] = cleaned.split('.');
  const dec = (decPart + '00').slice(0, 2);
  const cents = Number(intPart || '0') * 100 + Number(dec);
  return clampAmountCents(cents);
}

export function centsToYuanString(cents: number, withDecimals = true): string {
  const safe = clampAmountCents(cents);
  if (!withDecimals && safe % 100 === 0) return String(safe / 100);
  const n = safe / 100;
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatYuan(cents: number): string {
  return '¥' + centsToYuanString(cents);
}

export function perCapitaCents(amountCents: number, peopleCount: number): number {
  const people = Number.isFinite(peopleCount) && peopleCount >= 1 ? Math.floor(peopleCount) : 1;
  return Math.round(clampAmountCents(amountCents) / people);
}

