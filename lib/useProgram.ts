"use client";

// TrustBridge — useProgram hook.
// 把"拿到一个能用的 Program 实例"这件事包成一个 hook，页面组件只需要
// `const program = useProgram()`，不用重复写 Provider/Program 建立逻辑。

import { useMemo } from "react";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { getProgram, getProvider } from "./program";

export function useProgram() {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();

  return useMemo(() => {
    if (!wallet) return null;
    const provider = getProvider(connection, wallet);
    return getProgram(provider);
  }, [connection, wallet]);
}
