"use client";

import { TradeChat } from "@/components/TradeChat";
import { useAppKitAccount } from "@reown/appkit/react";
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
} from "@solana/web3.js";
import { useEffect, useState } from "react";

const SOLANA_RPC = "https://api.mainnet-beta.solana.com";

function truncateAddress(address: string) {
  return `${address.slice(0, 4)}...${address.slice(-4)}`;
}

export default function Home() {
  const { address, isConnected } = useAppKitAccount({ namespace: "solana" });
  const [balance, setBalance] = useState<number | null>(null);
  const [balanceError, setBalanceError] = useState(false);

  useEffect(() => {
    if (!address) {
      setBalance(null);
      setBalanceError(false);
      return;
    }

    const connection = new Connection(SOLANA_RPC);
    let cancelled = false;

    setBalance(null);
    setBalanceError(false);

    connection
      .getBalance(new PublicKey(address))
      .then((lamports) => {
        if (!cancelled) {
          setBalance(lamports / LAMPORTS_PER_SOL);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBalanceError(true);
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
