"use server";

import type { JupiterQuote } from "@/app/actions/getQuote";

const JUPITER_SWAP_URL = "https://lite-api.jup.ag/swap/v1/swap";

export type BuildSwapTxResult =
  | { ok: true; swapTransaction: string }
  | { ok: false; error: string };

export async function buildSwapTx(
  quoteResponse: JupiterQuote,
  userPublicKey: string,
): Promise<BuildSwapTxResult> {
  const body = {
    quoteResponse,
    userPublicKey,
    wrapAndUnwrapSol: true,
    dynamicComputeUnitLimit: true,
    prioritizationFeeLamports: "auto",
  };

  try {
    const response = await fetch(JUPITER_SWAP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.log("Jupiter swap request:", JSON.stringify(body));
      console.log("Jupiter swap error:", response.status, errorBody);
      return { ok: false, error: "Failed to build swap transaction" };
    }

    const data = (await response.json()) as { swapTransaction?: string };

    if (!data.swapTransaction) {
      console.log("Jupiter swap missing transaction:", data);
      return { ok: false, error: "No swap transaction returned" };
    }

    return { ok: true, swapTransaction: data.swapTransaction };
  } catch (error) {
    console.log("Jupiter swap fetch failed:", error);
    return { ok: false, error: "Failed to build swap transaction" };
  }
}
