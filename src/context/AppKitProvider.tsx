"use client";

import { AppKitProvider as ReownAppKitProvider } from "@reown/appkit/react";
import { SolanaAdapter } from "@reown/appkit-adapter-solana/react";
import { solana } from "@reown/appkit/networks";
import type { ReactNode } from "react";

const projectId = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID;

if (!projectId) {
  throw new Error("NEXT_PUBLIC_REOWN_PROJECT_ID is not defined");
}

const reownProjectId: string = projectId;

const solanaAdapter = new SolanaAdapter();

const metadata = {
  name: "mate.trade",
  description: "chat-to-trade on solana",
  url: "https://mate.trade",
  icons: ["https://avatars.githubusercontent.com/u/179229932"],
};

export function AppKitProvider({ children }: { children: ReactNode }) {
  return (
    <ReownAppKitProvider
      adapters={[solanaAdapter]}
      networks={[solana]}
      defaultNetwork={solana}
      projectId={reownProjectId}
      metadata={metadata}
      themeMode="dark"
      features={{
        analytics: true,
      }}
    >
      {children}
    </ReownAppKitProvider>
  );
}
