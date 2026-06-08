export function parseSwapError(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Swap failed. Please try again.";

  if (/reject|denied|cancel|declined/i.test(message)) {
    return "Transaction cancelled.";
  }
  if (/insufficient|lamports|balance/i.test(message)) {
    return "Insufficient balance for this swap.";
  }
  if (/slippage/i.test(message)) {
    return "Slippage exceeded. Try again with a fresh quote.";
  }
  if (/network|fetch|timeout|failed to fetch/i.test(message)) {
    return "Network error. Please try again.";
  }

  return message || "Swap failed. Please try again.";
}

const SWAP_CONFIRM_THRESHOLDS: Record<string, number> = {
  SOL: 0.015,
  USDC: 1,
  USDT: 1,
  BONK: 50000,
  WIF: 1,
  JUP: 2,
  RAY: 0.5,
  ORCA: 1,
  JTO: 1,
  PYTH: 5,
  HNT: 0.3,
  RENDER: 1,
  MNDE: 10,
  MSOL: 0.015,
  JITOSOL: 0.015,
};

export function requiresSwapConfirmation(
  inputToken: string,
  inputAmount: number,
): boolean {
  const symbol = inputToken.toUpperCase();
  const threshold = SWAP_CONFIRM_THRESHOLDS[symbol];

  if (threshold === undefined) {
    return true;
  }

  return inputAmount > threshold;
}
