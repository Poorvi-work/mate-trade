"use client";

import { buildSwapTx } from "@/app/actions/buildSwapTx";
import { getQuote, type QuoteDisplay } from "@/app/actions/getQuote";
import { parseIntent, type ParsedIntent } from "@/app/actions/parseIntent";
import { QuoteCard } from "@/components/QuoteCard";
import {
  parseSwapError,
  requiresSwapConfirmation,
} from "@/lib/swapErrors";
import { useAppKitAccount, useAppKitProvider } from "@reown/appkit/react";
import type { Provider } from "@reown/appkit-adapter-solana/react";
import { Connection, VersionedTransaction } from "@solana/web3.js";
import { useCallback, useEffect, useRef, useState } from "react";

const SOLANA_RPC = process.env.NEXT_PUBLIC_SOLANA_RPC || "https://api.mainnet-beta.solana.com";

type SwapStatus = "pending" | "confirmed" | "error";

type ChatMessage =
  | { id: string; role: "user"; content: string }
  | { id: string; role: "assistant"; intent: ParsedIntent }
  | { id: string; role: "quote"; quote: QuoteDisplay }
  | { id: string; role: "quote-error"; message: string }
  | {
      id: string;
      role: "swap-status";
      status: SwapStatus;
      message: string;
      signature?: string;
    };

type ConfirmDialog = {
  messageId: string;
  quote: QuoteDisplay;
};

function formatIntent(intent: ParsedIntent): string {
  const lines = [`Action: ${intent.action}`];

  if (intent.fromToken) lines.push(`From: ${intent.fromToken}`);
  if (intent.toToken) lines.push(`To: ${intent.toToken}`);
  if (intent.amount !== null && intent.amountToken) {
    lines.push(`Amount: ${intent.amount} ${intent.amountToken}`);
  } else if (intent.amount !== null) {
    lines.push(`Amount: ${intent.amount}`);
  }
  if (intent.reasoning) lines.push(`Reasoning: ${intent.reasoning}`);

  return lines.join("\n");
}

function isSwapIntent(intent: ParsedIntent): intent is ParsedIntent & {
  fromToken: string;
  toToken: string;
  amount: number;
  amountToken: string;
} {
  return (
    intent.action === "swap" &&
    intent.fromToken !== null &&
    intent.toToken !== null &&
    intent.amount !== null &&
    intent.amountToken !== null
  );
}

function SwapStatusBubble({
  status,
  message,
  signature,
}: {
  status: SwapStatus;
  message: string;
  signature?: string;
}) {
  const styles =
    status === "confirmed"
      ? "border-emerald-800/50 bg-emerald-950/30 text-emerald-200"
      : status === "error"
        ? "border-red-800/50 bg-red-950/30 text-red-200"
        : "border-amber-800/50 bg-amber-950/20 text-amber-200";

  return (
    <div
      className={`max-w-[85%] rounded-2xl rounded-bl-md border px-4 py-3 text-sm sm:max-w-[75%] ${styles}`}
    >
      <span className="inline-flex items-center gap-2">
        {status === "pending" && (
          <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" />
        )}
        <span>{message}</span>
      </span>
      {signature && (
        <a
          href={`https://solscan.io/tx/${signature}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 block truncate font-mono text-xs text-emerald-400 underline hover:text-emerald-300"
        >
          View on Solscan
        </a>
      )}
    </div>
  );
}

type TradeChatProps = {
  isConnected: boolean;
};

type LoadingPhase = "parsing" | "quoting" | null;

export function TradeChat({ isConnected }: TradeChatProps) {
  const { address } = useAppKitAccount({ namespace: "solana" });
  const { walletProvider } = useAppKitProvider<Provider>("solana");

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loadingPhase, setLoadingPhase] = useState<LoadingPhase>(null);
  const [submittedSwaps, setSubmittedSwaps] = useState<Set<string>>(new Set());
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialog | null>(
    null,
  );
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loading = loadingPhase !== null;

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, loadingPhase, scrollToBottom]);

  const updateSwapStatus = useCallback(
    (
      statusId: string,
      update: Partial<Extract<ChatMessage, { role: "swap-status" }>>,
    ) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === statusId && msg.role === "swap-status"
            ? { ...msg, ...update }
            : msg,
        ),
      );
    },
    [],
  );

  const executeSwap = useCallback(
    async (messageId: string, quote: QuoteDisplay) => {
      if (!address || !walletProvider) return;

      setSubmittedSwaps((prev) => new Set(prev).add(messageId));

      const statusId = crypto.randomUUID();
      setMessages((prev) => [
        ...prev,
        {
          id: statusId,
          role: "swap-status",
          status: "pending",
          message: "Sending transaction…",
        },
      ]);

      try {
        const buildResult = await buildSwapTx(quote.rawQuote, address);

        if (!buildResult.ok) {
          updateSwapStatus(statusId, {
            status: "error",
            message: buildResult.error,
          });
          return;
        }

        const transaction = VersionedTransaction.deserialize(
          Buffer.from(buildResult.swapTransaction, "base64"),
        );

        updateSwapStatus(statusId, {
          status: "pending",
          message: "Confirming…",
        });

        const connection = new Connection(SOLANA_RPC, "confirmed");
        const signedTx = await walletProvider.signTransaction(transaction);
        const signature = await connection.sendRawTransaction(
          signedTx.serialize(),
          {
            skipPreflight: false,
            preflightCommitment: "confirmed",
            maxRetries: 3,
          },
        );

        await connection.confirmTransaction(signature, "confirmed");

        updateSwapStatus(statusId, {
          status: "confirmed",
          message: "✅ Confirmed!",
          signature,
        });
      } catch (error) {
        updateSwapStatus(statusId, {
          status: "error",
          message: parseSwapError(error),
        });
      }
    },
    [address, walletProvider, updateSwapStatus],
  );

  const handleConfirmSwap = useCallback(
    (messageId: string, quote: QuoteDisplay) => {
      if (submittedSwaps.has(messageId)) return;

      if (
        requiresSwapConfirmation(quote.inputToken, quote.inputAmountValue)
      ) {
        setConfirmDialog({ messageId, quote });
        return;
      }

      void executeSwap(messageId, quote);
    },
    [submittedSwaps, executeSwap],
  );

  const sendMessage = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed || loading || !isConnected) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmed,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoadingPhase("parsing");

    try {
      const intent = await parseIntent(trimmed);
      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        intent,
      };
      setMessages((prev) => [...prev, assistantMessage]);

      if (isSwapIntent(intent)) {
        setLoadingPhase("quoting");

        const quoteResult = await getQuote(
          intent.fromToken,
          intent.toToken,
          intent.amount,
          intent.amountToken,
        );

        if (quoteResult.ok) {
          setMessages((prev) => [
            ...prev,
            { id: crypto.randomUUID(), role: "quote", quote: quoteResult.data },
          ]);
        } else if (quoteResult.type === "unsupported_token") {
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              role: "quote-error",
              message: `Sorry, I don't support ${quoteResult.token} yet. Try SOL, USDC, BONK, etc.`,
            },
          ]);
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              role: "quote-error",
              message: "Couldn't fetch a quote right now, try again.",
            },
          ]);
        }
      }
    } catch {
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        intent: {
          action: "unknown",
          fromToken: null,
          toToken: null,
          amount: null,
          amountToken: null,
          reasoning: "Failed to parse your message. Please try again.",
        },
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setLoadingPhase(null);
    }
  }, [input, loading, isConnected]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  return (
    <>
      <div className="flex w-full max-w-full flex-col gap-4">
        <div className="flex min-h-[280px] max-h-[50vh] w-full max-w-full flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/30 sm:min-h-[320px] sm:max-h-[420px]">
          <div className="flex-1 space-y-3 overflow-x-hidden overflow-y-auto p-3 sm:p-4">
            {messages.length === 0 && (
              <p className="py-8 text-center text-sm text-zinc-500">
                {isConnected
                  ? 'Try "swap 0.5 SOL for USDC" or "buy 10 USDC of SOL"'
                  : "Connect your wallet to start trading"}
              </p>
            )}

            {messages.map((msg) => {
              if (msg.role === "user") {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-zinc-700 px-4 py-2.5 text-sm text-zinc-50 sm:max-w-[75%]">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              if (msg.role === "assistant") {
                return (
                  <div key={msg.id} className="flex justify-start">
                    <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-zinc-300 sm:max-w-[75%]">
                      <pre className="whitespace-pre-wrap font-sans leading-relaxed">
                        {formatIntent(msg.intent)}
                      </pre>
                    </div>
                  </div>
                );
              }

              if (msg.role === "quote") {
                return (
                  <div
                    key={msg.id}
                    className="flex w-full min-w-0 max-w-full justify-start"
                  >
                    <div className="min-w-0 w-full max-w-full overflow-hidden break-words sm:max-w-[85%]">
                      <QuoteCard
                        quote={msg.quote}
                        onConfirmSwap={() =>
                          handleConfirmSwap(msg.id, msg.quote)
                        }
                        disabled={submittedSwaps.has(msg.id)}
                      />
                    </div>
                  </div>
                );
              }

              if (msg.role === "swap-status") {
                return (
                  <div key={msg.id} className="flex justify-start">
                    <SwapStatusBubble
                      status={msg.status}
                      message={msg.message}
                      signature={msg.signature}
                    />
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-amber-800/50 bg-amber-950/20 px-4 py-3 text-sm text-amber-200/90 sm:max-w-[75%]">
                    {msg.message}
                  </div>
                </div>
              );
            })}

            {loadingPhase && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-md border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-zinc-500">
                  {loadingPhase === "parsing" ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="size-1.5 animate-pulse rounded-full bg-zinc-500" />
                      <span className="size-1.5 animate-pulse rounded-full bg-zinc-500 [animation-delay:150ms]" />
                      <span className="size-1.5 animate-pulse rounded-full bg-zinc-500 [animation-delay:300ms]" />
                      Parsing...
                    </span>
                  ) : (
                    <span className="animate-pulse text-zinc-400">
                      Looking for the best route...
                    </span>
                  )}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <div className="border-t border-zinc-800 p-2 sm:p-3">
            {!isConnected && (
              <p className="mb-2 text-center text-xs text-zinc-500">
                Connect your wallet to start trading
              </p>
            )}
            <div className="flex w-full min-w-0 gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={!isConnected || loading}
                placeholder="Describe your trade..."
                rows={1}
                className="min-w-0 w-full flex-1 resize-none rounded-xl border border-zinc-700 bg-zinc-800/50 px-3 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => void sendMessage()}
                disabled={!isConnected || loading || !input.trim()}
                className="shrink-0 rounded-xl bg-zinc-50 px-3 py-2.5 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      </div>

      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-zinc-900 p-6 shadow-xl">
            <h3 className="text-lg font-medium text-zinc-50">Confirm swap</h3>
            <p className="mt-2 text-sm text-zinc-400">
              This will swap {confirmDialog.quote.inputAmount}. Continue?
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="flex-1 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const { messageId, quote } = confirmDialog;
                  setConfirmDialog(null);
                  void executeSwap(messageId, quote);
                }}
                className="flex-1 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-medium text-zinc-950 hover:bg-emerald-400"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
