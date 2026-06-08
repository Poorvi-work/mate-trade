"use client";

import type { QuoteDisplay } from "@/app/actions/getQuote";

type QuoteCardProps = {
  quote: QuoteDisplay;
  onConfirmSwap: () => void;
  disabled?: boolean;
};

export function QuoteCard({ quote, onConfirmSwap, disabled }: QuoteCardProps) {
  return (
    <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-emerald-800/50 bg-emerald-950/30 px-4 py-4 text-sm sm:max-w-[75%]">
      <p className="mb-3 text-xs font-medium uppercase tracking-wide text-emerald-400/80">
        Quote
      </p>

      <dl className="space-y-2">
        <div className="flex justify-between gap-4">
          <dt className="text-zinc-500">Input</dt>
          <dd className="font-medium text-zinc-100">{quote.inputAmount}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-zinc-500">Expected Output</dt>
          <dd className="font-medium text-emerald-300">{quote.outputAmount}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-zinc-500">Route</dt>
          <dd className="text-right text-zinc-300">{quote.route}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-zinc-500">Price Impact</dt>
          <dd className="text-zinc-300">{quote.priceImpact}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-zinc-500">Slippage</dt>
          <dd className="text-zinc-300">{quote.slippage}</dd>
        </div>
      </dl>

      <div className="mt-4 border-t border-emerald-800/30 pt-3">
        <button
          type="button"
          onClick={onConfirmSwap}
          disabled={disabled}
          className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-medium text-zinc-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Confirm Swap
        </button>
      </div>
    </div>
  );
}
