export function toSmallestUnit(amount: number, decimals: number): string {
  const [whole = "0", fraction = ""] = amount.toString().split(".");
  const padded = fraction.padEnd(decimals, "0").slice(0, decimals);
  return BigInt(whole + padded).toString();
}

export function formatNumber(value: number): string {
  if (value === 0) return "0";
  if (value >= 1_000_000) {
    return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  if (value >= 1) {
    return value.toLocaleString("en-US", { maximumFractionDigits: 4 });
  }
  if (value >= 0.0001) {
    return value.toLocaleString("en-US", { maximumFractionDigits: 6 });
  }
  return value.toLocaleString("en-US", { maximumFractionDigits: 8 });
}

export function formatTokenAmount(
  rawAmount: string,
  decimals: number,
  symbol: string,
): string {
  const value = Number(rawAmount) / 10 ** decimals;
  return `${formatNumber(value)} ${symbol}`;
}
