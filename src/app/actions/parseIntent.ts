"use server";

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

const PARSE_FALLBACK: ParsedIntent = {
  action: "unknown",
  fromToken: null,
  toToken: null,
  amount: null,
  amountToken: null,
  reasoning: "Failed to parse your message. Please try again.",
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
    return PARSE_FALLBACK;
  }

  const rawText = textBlock.text;
  console.log("Claude raw response:", rawText);

  const jsonText = extractJsonFromResponse(rawText);

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return PARSE_FALLBACK;
  }

  if (!isParsedIntent(parsed)) {
    return PARSE_FALLBACK;
  }

  return parsed;
}
