"use client";

import { getQuote, type QuoteDisplay } from "@/app/actions/getQuote";
import { parseIntent, type ParsedIntent } from "@/app/actions/parseIntent";
import { QuoteCard } from "@/components/QuoteCard";
import { useCallback, useEffect, useRef, useState } from "react";

type ChatMessage =
  | { id: string; role: "user"; content: string }
  | { id: string; role: "assistant"; intent: ParsedIntent }
  | { id: string; role: "quote"; quote: QuoteDisplay }
  | { id: string; role: "quote-error"; message: string };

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

type TradeChatProps = {
  isConnected: boolean;
};

type LoadingPhase = "parsing" | "quoting" | null;

export function TradeChat({ isConnected }: TradeChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loadingPhase, setLoadingPhase] = useState<LoadingPhase>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loading = loadingPhase !== null;

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, loadingPhase, scrollToBottom]);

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
    <div className="flex w-full flex-col gap-4">
      <div className="flex min-h-[280px] max-h-[50vh] flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/30 sm:min-h-[320px] sm:max-h-[420px]">
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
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
                <div key={msg.id} className="flex justify-start">
                  <QuoteCard quote={msg.quote} />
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
                <span className="inline-flex items-center gap-2">
                  <span className="size-1.5 animate-pulse rounded-full bg-zinc-500" />
                  <span className="size-1.5 animate-pulse rounded-full bg-zinc-500 [animation-delay:150ms]" />
                  <span className="size-1.5 animate-pulse rounded-full bg-zinc-500 [animation-delay:300ms]" />
                  {loadingPhase === "parsing" ? "Parsing..." : "Fetching quote..."}
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <div className="border-t border-zinc-800 p-3">
          {!isConnected && (
            <p className="mb-2 text-center text-xs text-zinc-500">
              Connect your wallet to start trading
            </p>
          )}
          <div className="flex gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={!isConnected || loading}
              placeholder="Describe your trade..."
              rows={1}
              className="flex-1 resize-none rounded-xl border border-zinc-700 bg-zinc-800/50 px-3 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
            <button
              type="button"
              onClick={() => void sendMessage()}
              disabled={!isConnected || loading || !input.trim()}
              className="shrink-0 rounded-xl bg-zinc-50 px-4 py-2.5 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
