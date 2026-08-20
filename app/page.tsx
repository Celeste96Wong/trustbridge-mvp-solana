"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { fetchAllListings, formatSol, getReadOnlyProgram, statusToKey } from "@/lib/program";
import { ListingStatusBadge } from "@/components/StatusBadge";
import type { ListingStatusKey, ListingWithAddress } from "@/lib/types";

/**
 * Browse Projects is intentionally public: Listing accounts are readable by
 * anyone, wallet or not, because they're just ordinary on-chain accounts.
 * We build a read-only Program client here (no signer needed) so this page
 * works even for a visitor who hasn't installed a wallet at all.
 * Browse 页面刻意做成公开的——Listing 账户本来就是任何人都能读的公开数据，
 * 这里用一个不需要签名者的只读 Program client，让完全没装钱包的访客也能浏览。
 */
export default function BrowsePage() {
  const { connected } = useWallet();
  const [listings, setListings] = useState<ListingWithAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const program = getReadOnlyProgram();
        const all = await fetchAllListings(program);
        const open = all
          .filter(
            (l: ListingWithAddress) => statusToKey(l.account.status) === "open"
          )
          .sort((a: ListingWithAddress, b: ListingWithAddress) =>
            b.account.createdAt.cmp(a.account.createdAt)
          );
        if (!cancelled) setListings(open);
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setError(
            "Could not load projects from devnet. The RPC endpoint may be rate-limited — try again in a moment."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="container" style={{ paddingTop: 40, paddingBottom: 60 }}>
      <div style={{ maxWidth: 720, marginBottom: 32 }}>
        <span className="eyebrow">Solana Devnet Prototype</span>
        <h1 style={{ marginTop: 10 }}>
          Get work done with people you don&apos;t yet know
        </h1>
        <p className="muted" style={{ fontSize: 16 }}>
          Post a project — hiring one freelancer or a whole event crew — and
          let a smart contract hold the payment until the work is verified.
          No registration required to browse.
        </p>
      </div>

      <div className="row" style={{ marginBottom: 20 }}>
        <h2 style={{ margin: 0 }}>Open Projects</h2>
        <Link href="/listings/create" className="btn btn-primary">
          + Post a Project
        </Link>
      </div>

      {!connected && (
        <div className="alert alert-info">
          You&apos;re browsing without a wallet — that&apos;s fine. Connect a
          wallet only when you&apos;re ready to apply or post a project.
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}

      {loading && <p className="muted">Loading open projects…</p>}

      {!loading && listings.length === 0 && !error && (
        <div className="empty-state">
          <p>No open projects right now — be the first to post one.</p>
        </div>
      )}

      <div className="listing-grid">
        {listings.map((l) => {
          const status = statusToKey<ListingStatusKey>(l.account.status);
          return (
            <Link
              key={l.publicKey.toBase58()}
              href={`/listings/${l.publicKey.toBase58()}`}
              className="listing-card"
            >
              <div className="row" style={{ alignItems: "flex-start" }}>
                <span className="listing-card-title">{l.account.title}</span>
                <ListingStatusBadge status={status} />
              </div>
              <div className="listing-card-budget">
                {formatSol(l.account.budgetPerPosition)} SOL
                <span
                  className="muted"
                  style={{ fontSize: 13, fontWeight: 400 }}
                >
                  {" "}
                  / position
                </span>
              </div>
              <div className="listing-card-meta">
                <span>
                  {l.account.positionsFilled}/{l.account.positionsTotal}{" "}
                  positions filled
                </span>
                <span className="mono">
                  {l.account.client.toBase58().slice(0, 4)}…
                  {l.account.client.toBase58().slice(-4)}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="divider" style={{ margin: "40px 0" }} />

      <p className="muted" style={{ fontSize: 13 }}>
        Already know exactly who you want to hire?{" "}
        <Link href="/agreements/create" style={{ color: "var(--teal-dark)", fontWeight: 600 }}>
          Invite them directly
        </Link>{" "}
        instead of posting a public listing.
      </p>
    </main>
  );
}
