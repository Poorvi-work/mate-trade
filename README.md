# mate.trade

Chat-to-trade on Solana. Type natural language, get real onchain swaps.

**Live demo:** [matetrade.xyz](https://matetrade.xyz)

## What it is

mate.trade is a chat interface for swapping tokens on Solana mainnet. Connect a wallet, type what you want in plain English — for example, *"buy 0.001 SOL of USDC"* or *"swap 0.5 SOL for USDC"* — and the app handles the rest. Claude parses your message into a structured trade intent, Jupiter returns a live quote with route and price impact, and one click builds, signs, and submits the swap through your wallet. No forms, no manual token addresses, no separate quote screens.

## Why I built it

Most consumer crypto apps still ask users to understand gas, slippage, chains, and token addresses before they can do anything useful. Chat-to-trade hides that behind a single text input: describe the trade, review the quote, confirm. The bigger bet is that the next wave of crypto users won't tolerate the current UX — onchain apps need to feel like texting a friend, not configuring infrastructure. mate.trade is a working prototype of that interaction model on Solana.

## Stack

- **Next.js 16** (App Router) + **TypeScript** + **Tailwind CSS v4**
- **Claude** (`claude-sonnet-4-5`) via `@anthropic-ai/sdk` for natural-language intent parsing
- **Jupiter Lite API** for swap quotes and transaction building
- **Reown AppKit** + Solana adapter for wallet connection (Phantom, etc.)
- **@solana/web3.js** for `VersionedTransaction` signing and mainnet submission
- **Server Actions** for Claude, Jupiter, and swap orchestration — no separate backend

## How it works

1. **Parse** — User message → Claude → structured JSON (`action`, `fromToken`, `toToken`, `amount`)
2. **Quote** — Server action resolves tokens against a registry, calls Jupiter (`ExactIn` / `ExactOut`), returns a formatted quote card with route and price impact
3. **Swap** — User confirms → Jupiter builds the transaction → wallet signs → RPC broadcasts to mainnet → Solscan link on confirmation

```
User message → parseIntent → getQuote → buildSwapTx → wallet sign → mainnet
```

## What was hard

- Getting Claude to consistently return parseable JSON — solved with explicit prompt + cleanup pass to strip markdown fences before parsing
- Public Solana RPC (`api.mainnet-beta.solana.com`) rate-limits aggressively for browser-based transactions — switched to Helius free tier
- Jupiter's swap modes (`ExactIn` vs `ExactOut`) — when the user specifies the output amount ("buy 0.001 SOL of USDC"), the input token stays the same but `swapMode` changes. Not obvious from the docs.
- Reown's Solana signing API requires `useAppKitProvider<Provider>("solana")` and `signTransaction` returns a deserialized `VersionedTransaction` you still need to serialize and submit yourself
- Safety guards: per-token confirmation thresholds (different for SOL vs BONK vs USDC) to prevent accidental large trades during testing

## What I'd build next

- Token search with fuzzy matching (currently hardcoded list of 15 tokens)
- AI-powered token research panel — *"what's the smart money doing with $X"* using onchain data + Claude
- Portfolio view with live P&L
- Multi-step trades — *"rotate half my SOL into USDC and JUP"*

## Built in

5 days, using Cursor + Claude as coding co-pilots.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment variables

Create `.env.local`:

```env
NEXT_PUBLIC_REOWN_PROJECT_ID=   # Reown Cloud project ID
ANTHROPIC_API_KEY=              # Anthropic API key
NEXT_PUBLIC_SOLANA_RPC=         # Optional — defaults to public mainnet RPC
```

## Project structure

```
src/
├── app/
│   ├── actions/
│   │   ├── parseIntent.ts    # Claude intent parsing
│   │   ├── getQuote.ts       # Jupiter quote
│   │   └── buildSwapTx.ts    # Jupiter swap tx builder
│   └── page.tsx              # Wallet + chat UI
├── components/
│   ├── TradeChat.tsx         # Chat flow, swap execution
│   └── QuoteCard.tsx         # Quote display + confirm
└── lib/
    ├── tokens.ts             # Supported token registry
    └── swapErrors.ts         # Error mapping + confirm thresholds
```
