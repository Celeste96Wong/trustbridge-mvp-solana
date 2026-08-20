"use client";

import Link from "next/link";
import dynamic from "next/dynamic";

const WalletMultiButton = dynamic(
  () =>
    import("@solana/wallet-adapter-react-ui").then(
      (mod) => mod.WalletMultiButton
    ),
  { ssr: false }
);

export default function Navbar() {
  return (
    <nav className="navbar">
      <div className="container navbar-inner">
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <Link href="/" className="navbar-logo">
            Trust<span>Bridge</span>
          </Link>
          <div style={{ display: "flex", gap: 18 }}>
            <Link
              href="/"
              style={{ color: "#C9D6DD", fontSize: 14, fontWeight: 600 }}
            >
              Browse
            </Link>
            <Link
              href="/activity"
              style={{ color: "#C9D6DD", fontSize: 14, fontWeight: 600 }}
            >
              My Activity
            </Link>
          </div>
        </div>
        <WalletMultiButton />
      </div>
    </nav>
  );
}
