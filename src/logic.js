export const STROOPS = 10_000_000n;
const AMOUNT_PATTERN = /^-?(?:0|[1-9]\d*)(?:[.,]\d{1,7})?$/;

export function parseAmount(input) {
  const value = String(input).trim();
  if (!AMOUNT_PATTERN.test(value)) throw new Error('Formato inválido. Usá hasta 7 decimales.');
  const [whole, fraction = ''] = value.replace(',', '.').split('.');
  const negative = whole.startsWith('-');
  const absoluteWhole = negative ? whole.slice(1) : whole;
  const unsigned = BigInt(absoluteWhole) * STROOPS + BigInt((fraction + '0000000').slice(0, 7));
  const stroops = negative ? -unsigned : unsigned;
  if (stroops <= 0n) throw new Error('El monto tiene que ser mayor que cero.');
  return stroops;
}

export function formatStroops(value) {
  const amount = BigInt(value);
  const whole = amount / STROOPS;
  const fraction = (amount % STROOPS).toString().padStart(7, '0').replace(/0+$/, '');
  return fraction ? `${whole},${fraction}` : whole.toString();
}

export function positionValue(shares, pricePerShare) {
  return BigInt(shares) * BigInt(pricePerShare) / STROOPS;
}

export function progressPercent(value, target) {
  const goal = BigInt(target);
  if (goal <= 0n) return 0;
  const amount = BigInt(value);
  if (amount <= 0n) return 0;
  if (amount >= goal) return 100;
  return Number(amount * 1000n / goal) / 10;
}

export function formatPercent(percent) {
  return `${String(percent).replace('.', ',')}%`;
}
