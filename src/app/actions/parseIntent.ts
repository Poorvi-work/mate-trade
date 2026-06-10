"use server";

import { getToken } from "@/lib/tokens";
import Anthropic from "@anthropic-ai/sdk";

export type ParsedIntent = {
  action: "swap" | "unknown";
  fromToken: string | null;
  toToken: string | null;
  amount: number | null;
  amountToken: string | null;
  reasoning: string;
};

const SYSTEM_PROMPT = `You are a trade intent parser for a Solana trading app. Parse natural language trade requests into structured JSON.

Respond with ONLY valid JSON. Do not include markdown code blocks, explanatory text, or any other content. Just the raw JSON object.

The JSON must have this exact shape:
{
  "action": "swap" | "unknown",
  "fromToken": string | null,
  "toToken": string | null,
  "amount": number | null,
  "amountToken": string | null,
  "reasoning": string
}

Rules:
- "buy X TOKEN_A of TOKEN_B" means swapping TOKEN_A for TOKEN_B: fromToken=TOKEN_A, toToken=TOKEN_B, amount=X, amountToken=TOKEN_A
- "swap X TOKEN_A for TOKEN_B" means fromToken=TOKEN_A, toToken=TOKEN_B, amount=X, amountToken=TOKEN_A
- Use uppercase for token symbols (USDC, SOL, etc.)
- If the message is not a trade request, set action to "unknown" and null for token/amount fields
- reasoning should briefly explain your parsing`;

const UNSUPPORTED_TOKEN_SUGGESTIONS: Record<string, string> = {
  USD: "USDC",
  EUR: "USDC",
  INR: "USDC",
  ETH: "SOL",
  BTC: "SOL",
};

function isParsedIntent(value: unknown): value is ParsedIntent {
  if (!value || typeof value !== "object") return false;
  const obj = value as Record<string, unknown>;
  return (
    (obj.action === "swap" || obj.action === "unknown") &&
    (obj.fromToken === null || typeof obj.fromToken === "string") &&
    (obj.toToken === null || typeof obj.toToken === "string") &&
    (obj.amount === null || typeof obj.amount === "number") &&
    (obj.amountToken === null || typeof obj.amountToken === "string") &&
    typeof obj.reasoning === "string"
  );
}

function extractJsonFromResponse(text: string): string {
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    return cleaned;
  }

  return cleaned.slice(start, end + 1);
}

function findUnsupportedTokenHint(
  message: string,
  intent?: ParsedIntent,
): { token: string; suggested: string } | null {
  const candidates = [
    intent?.fromToken,
    intent?.toToken,
    intent?.amountToken,
  ].filter((token): token is string => Boolean(token));

  for (const token of candidates) {
    const upper = token.toUpperCase();
    if (!getToken(upper) && UNSUPPORTED_TOKEN_SUGGESTIONS[upper]) {
      return { token: upper, suggested: UNSUPPORTED_TOKEN_SUGGESTIONS[upper] };
    }
  }

  const mappingKeys = Object.keys(UNSUPPORTED_TOKEN_SUGGESTIONS).sort(
    (a, b) => b.length - a.length,
  );

  for (const token of mappingKeys) {
    const regex = new RegExp(`\\b${token}\\b`, "i");
    if (regex.test(message)) {
      return { token, suggested: UNSUPPORTED_TOKEN_SUGGESTIONS[token] };
    }
  }

  return null;
}

function buildUnknownIntent(
  message: string,
  intent?: Partial<ParsedIntent>,
): ParsedIntent {
  const base: ParsedIntent = {
    action: "unknown",
    fromToken: intent?.fromToken ?? null,
    toToken: intent?.toToken ?? null,
    amount: intent?.amount ?? null,
    amountToken: intent?.amountToken ?? null,
    reasoning: intent?.reasoning ?? "Failed to parse your message. Please try again.",
  };

  const hint = findUnsupportedTokenHint(message, base);
  if (hint) {
    return {
      ...base,
      reasoning: `I don't recognize ${hint.token} — did you mean ${hint.suggested}?`,
    };
  }

  return base;
}

export async function parseIntent(message: string): Promise<ParsedIntent> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not defined");
  }

  const client = new Anthropic({ apiKey });

  const response = await client.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 1024,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: message }],
  });

  const textBlock = response.content.find((block) => block.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    return buildUnknownIntent(message);
  }

  const rawText = textBlock.text;
  console.log("Claude raw response:", rawText);

  const jsonText = extractJsonFromResponse(rawText);

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return buildUnknownIntent(message);
  }

  if (!isParsedIntent(parsed)) {
    return buildUnknownIntent(message);
  }

  if (parsed.action === "unknown") {
    return buildUnknownIntent(message, parsed);
  }

  return parsed;
}
