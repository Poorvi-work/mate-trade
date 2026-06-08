"use server";

import { formatTokenAmount, toSmallestUnit } from "@/lib/formatAmount";
import { getToken } from "@/lib/tokens";

const JUPITER_QUOTE_URL = "https://lite-api.jup.ag/swap/v1/quote";
const SLIPPAGE_BPS = 50;

export type JupiterQuote = Record<string, unknown> & {
  inAmount: string;
  outAmount: string;
  priceImpactPct: string;
  routePlan?: JupiterRouteStep[];
};

export type QuoteDisplay = {
  inputAmount: string;
  outputAmount: string;
  route: string;
  priceImpact: string;
  slippage: string;
  rawQuote: JupiterQuote;
  inputToken: string;
  inputAmountValue: number;
};

export type GetQuoteResult =
  | { ok: true; data: QuoteDisplay }
  | { ok: false; type: "unsupported_token"; token: string }
  | { ok: false; type: "jupiter_failed" };

type JupiterRouteStep = {
  swapInfo?: {
    label?: string;
  };
};

function extractRoute(quote: JupiterQuote): string {
  const labels = (quote.routePlan ?? [])
    .map((step) => step.swapInfo?.label)
    .filter((label): label is string => Boolean(label));

  if (labels.length === 0) return "Jupiter";

  const unique: string[] = [];
  for (const label of labels) {
    if (!unique.includes(label)) unique.push(label);
  }

  return unique.join(" → ");
}

export async function getQuote(
  fromToken: string,
  toToken: string,
  amount: number,
  amountToken: string,
): Promise<GetQuoteResult> {
  const from = getToken(fromToken);
  const to = getToken(toToken);

  if (!from) {
    return { ok: false, type: "unsupported_token", token: fromToken.toUpperCase() };
  }
  if (!to) {
    return { ok: false, type: "unsupported_token", token: toToken.toUpperCase() };
  }

  const amountTokenUpper = amountToken.toUpperCase();
  const fromUpper = fromToken.toUpperCase();
  const toUpper = toToken.toUpperCase();

  let swapMode: "ExactIn" | "ExactOut";
  let amountDecimals: number;

  if (amountTokenUpper === fromUpper) {
    swapMode = "ExactIn";
    amountDecimals = from.decimals;
  } else if (amountTokenUpper === toUpper) {
    swapMode = "ExactOut";
    amountDecimals = to.decimals;
  } else {
    swapMode = "ExactIn";
    amountDecimals = from.decimals;
  }

  const amountInSmallestUnit = toSmallestUnit(amount, amountDecimals);

  const params = new URLSearchParams({
    inputMint: from.mint,
    outputMint: to.mint,
    amount: amountInSmallestUnit,
    slippageBps: String(SLIPPAGE_BPS),
    swapMode,
  });

  const url = `${JUPITER_QUOTE_URL}?${params.toString()}`;
  console.log("Jupiter quote URL:", url);

  let quote: JupiterQuote;
  try {
    const response = await fetch(url, {
      cache: "no-store",
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.log("Jupiter quote error:", response.status, errorBody);
      return { ok: false, type: "jupiter_failed" };
    }

    quote = (await response.json()) as JupiterQuote;
  } catch (error) {
    console.log("Jupiter quote fetch failed:", error);
    return { ok: false, type: "jupiter_failed" };
  }

  if (!quote.inAmount || !quote.outAmount) {
    console.log("Jupiter quote missing amounts:", quote);
    return { ok: false, type: "jupiter_failed" };
  }

  const priceImpactValue = Number(quote.priceImpactPct);
  const priceImpact = Number.isFinite(priceImpactValue)
    ? `${priceImpactValue.toFixed(2)}%`
    : "—";

  const inputAmountValue = Number(quote.inAmount) / 10 ** from.decimals;

  return {
    ok: true,
    data: {
      inputAmount: formatTokenAmount(
        quote.inAmount,
        from.decimals,
        from.symbol,
      ),
      outputAmount: formatTokenAmount(
        quote.outAmount,
        to.decimals,
        to.symbol,
      ),
      route: extractRoute(quote),
      priceImpact,
      slippage: "0.5%",
      rawQuote: quote,
      inputToken: from.symbol,
      inputAmountValue,
    },
  };
}
