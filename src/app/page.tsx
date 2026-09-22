"use client";

import { TradeChat } from "@/components/TradeChat";
import { useAppKitAccount } from "@reown/appkit/react";
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
} from "@solana/web3.js";
import { useEffect, useState } from "react";

const SOLANA_RPC =
  process.env.NEXT_PUBLIC_SOLANA_RPC || "https://api.mainnet-beta.solana.com";

function truncateAddress(address: string) {
  return `${address.slice(0, 4)}...${address.slice(-4)}`;
}

export default function Home() {
  const { address, isConnected } = useAppKitAccount({ namespace: "solana" });
  const [balanceState, setBalanceState] = useState<{
    address: string;
    value: number | null;
    hasError: boolean;
  } | null>(null);
  const currentBalanceState =
    balanceState?.address === address ? balanceState : null;
  const balance = currentBalanceState?.value ?? null;
  const balanceError = currentBalanceState?.hasError ?? false;

  useEffect(() => {
    if (!address) return;

    const connection = new Connection(SOLANA_RPC);
    let cancelled = false;

    connection
      .getBalance(new PublicKey(address))
      .then((lamports) => {
        if (!cancelled) {
          setBalanceState({
            address,
            value: lamports / LAMPORTS_PER_SOL,
            hasError: false,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBalanceState({ address, value: null, hasError: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [address]);

  return (
    <main className="flex flex-1 flex-col items-center px-4 py-12 sm:px-6 sm:py-16">
      <div className="flex w-full max-w-2xl flex-col items-center gap-8 sm:gap-10">
        <div className="space-y-3 text-center">
          <h1 className="text-4xl font-semibold tracking-tight text-zinc-50 sm:text-5xl">
            mate.trade
          </h1>
          <p className="text-lg text-zinc-400">chat-to-trade on solana</p>
        </div>

        <appkit-button />

        {isConnected && address && (
          <div className="w-full space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/50 px-6 py-5 text-center">
            <p className="font-mono text-sm text-zinc-300" title={address}>
              {truncateAddress(address)}
            </p>
            <p className="text-sm text-zinc-500">
              {balanceError
                ? "Unable to fetch balance"
                : balance === null
                  ? "Loading balance..."
                  : `${balance.toFixed(4)} SOL`}
            </p>
          </div>
        )}

        <TradeChat isConnected={isConnected} />
      </div>
    </main>
  );
}
