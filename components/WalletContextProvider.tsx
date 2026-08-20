"use client";

// TrustBridge — wallet connection provider.
// 包住整个 App 的钱包连接 Provider。
//
// We deliberately pass an EMPTY wallets array. Modern wallet-adapter-react
// auto-detects any wallet that implements the Wallet Standard (Phantom does)
// without needing a dedicated @solana/wallet-adapter-phantom package —
// this keeps the dependency tree (and your machine's install/build time) light.
// 这里故意传空数组：新版 wallet-adapter-react 会自动侦测任何支持 Wallet
// Standard 的钱包（Phantom 就是），不需要额外装 Phantom 专属套件，
// 依赖更少，安装/编译也更轻量。

import { useMemo, type ReactNode } from "react";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { RPC_ENDPOINT } from "@/lib/constants";

import "@solana/wallet-adapter-react-ui/styles.css";

export default function WalletContextProvider({
  children,
}: {
  children: ReactNode;
}) {
  const wallets = useMemo(() => [], []);

  // `confirmTransactionInitialTimeout` defaults to 30s, which is too tight
  // whenever the RPC provider is under any load — this doesn't make
  // transactions land slower, it just gives the confirmation *check* more
  // patience before giving up and reporting a false failure.
  // 默认只给 30 秒，RPC 稍微塞车时容易「明明成功了但网页误报失败」，
  // 拉长这个值只是让「确认检查」更有耐心，不影响交易实际落地的速度。
  const connectionConfig = useMemo(
    () => ({ commitment: "processed" as const, confirmTransactionInitialTimeout: 90_000 }),
    []
  );

  return (
    <ConnectionProvider endpoint={RPC_ENDPOINT} config={connectionConfig}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
