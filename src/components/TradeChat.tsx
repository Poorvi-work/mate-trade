"use client";

import { parseIntent, type ParsedIntent } from "@/app/actions/parseIntent";
import { useCallback, useEffect, useRef, useState } from "react";

type ChatMessage =
  | { id: string; role: "user"; content: string }
  | { id: string; role: "assistant"; intent: ParsedIntent };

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

type TradeChatProps = {
  isConnected: boolean;
};

export function TradeChat({ isConnected }: TradeChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading, scrollToBottom]);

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
    setLoading(true);

    try {
      const intent = await parseIntent(trimmed);
      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        intent,
      };
      setMessages((prev) => [...prev, assistantMessage]);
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
      setLoading(false);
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

          {messages.map((msg) =>
            msg.role === "user" ? (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-zinc-700 px-4 py-2.5 text-sm text-zinc-50 sm:max-w-[75%]">
                  {msg.content}
                </div>
              </div>
            ) : (
              <div key={msg.id} className="flex justify-start">
                <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-zinc-300 sm:max-w-[75%]">
                  <pre className="whitespace-pre-wrap font-sans leading-relaxed">
                    {formatIntent(msg.intent)}
                  </pre>
                </div>
              </div>
            ),
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl rounded-bl-md border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-zinc-500">
                <span className="inline-flex items-center gap-2">
                  <span className="size-1.5 animate-pulse rounded-full bg-zinc-500" />
                  <span className="size-1.5 animate-pulse rounded-full bg-zinc-500 [animation-delay:150ms]" />
                  <span className="size-1.5 animate-pulse rounded-full bg-zinc-500 [animation-delay:300ms]" />
                  Parsing...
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
