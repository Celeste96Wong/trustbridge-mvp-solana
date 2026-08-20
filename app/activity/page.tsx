"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "@/lib/useProgram";
import {
  fetchAllAgreements,
  fetchAllListings,
  fetchApplicationsByApplicant,
  formatSol,
  statusToKey,
} from "@/lib/program";
import { ListingStatusBadge, ApplicationStatusBadge, AgreementStatusBadge } from "@/components/StatusBadge";
import type {
  AgreementStatusKey,
  AgreementWithAddress,
  ApplicationStatusKey,
  ApplicationWithAddress,
  ListingStatusKey,
  ListingWithAddress,
} from "@/lib/types";

type Tab = "listings" | "applications" | "agreements";

export default function ActivityPage() {
  const { publicKey, connected } = useWallet();
  const program = useProgram();

  const [tab, setTab] = useState<Tab>("listings");
  const [listings, setListings] = useState<ListingWithAddress[]>([]);
  const [applications, setApplications] = useState<ApplicationWithAddress[]>([]);
  const [agreements, setAgreements] = useState<AgreementWithAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!program || !publicKey) {
      setLoading(false);
      return;
    }
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [allListings, myApplications, allAgreements] = await Promise.all([
          fetchAllListings(program!),
          fetchApplicationsByApplicant(program!, publicKey!),
          fetchAllAgreements(program!),
        ]);
        if (cancelled) return;
        setListings(
          allListings.filter((l: ListingWithAddress) =>
            l.account.client.equals(publicKey!)
          )
        );
        setApplications(myApplications);
        setAgreements(allAgreements);
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setError(
            "Could not load your activity from devnet. The RPC endpoint may be rate-limited — try again in a moment."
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
  }, [program, publicKey]);

  const myAgreements = useMemo(
    () =>
      publicKey
        ? agreements.filter(
            (a) =>
              a.account.client.equals(publicKey) ||
              a.account.worker.equals(publicKey)
          )
        : [],
    [agreements, publicKey]
  );

  if (!connected) {
    return (
      <main className="container" style={{ paddingTop: 60 }}>
        <div className="empty-state">
          <p>Connect your wallet to see your listings, applications, and agreements.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="container" style={{ paddingTop: 40, paddingBottom: 60 }}>
      <div className="row" style={{ marginBottom: 24 }}>
        <div>
          <h1>My Activity</h1>
          <p className="muted">Everything you&apos;ve posted, applied to, or agreed to.</p>
        </div>
        <Link href="/listings/create" className="btn btn-primary">
          + New Project
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="tabs">
        <div
          className={`tab ${tab === "listings" ? "active" : ""}`}
          onClick={() => setTab("listings")}
        >
          My Listings ({listings.length})
        </div>
        <div
          className={`tab ${tab === "applications" ? "active" : ""}`}
          onClick={() => setTab("applications")}
        >
          My Applications ({applications.length})
        </div>
        <div
          className={`tab ${tab === "agreements" ? "active" : ""}`}
          onClick={() => setTab("agreements")}
        >
          My Agreements ({myAgreements.length})
        </div>
      </div>

      {loading && <p className="muted">Loading from devnet…</p>}

      {!loading && tab === "listings" && (
        <TabList
          items={listings}
          empty="You haven't posted any projects yet."
          render={(l: ListingWithAddress) => (
            <Link
              key={l.publicKey.toBase58()}
              href={`/listings/${l.publicKey.toBase58()}`}
              className="card card-link"
            >
              <div className="row">
                <div>
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>
                    {l.account.title}
                  </div>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {formatSol(l.account.budgetPerPosition)} SOL / position ·{" "}
                    {l.account.positionsFilled}/{l.account.positionsTotal} filled
                  </div>
                </div>
                <ListingStatusBadge
                  status={statusToKey<ListingStatusKey>(l.account.status)}
                />
              </div>
            </Link>
          )}
        />
      )}

      {!loading && tab === "applications" && (
        <TabList
          items={applications}
          empty="You haven't applied to any projects yet."
          render={(a: ApplicationWithAddress) => (
            <Link
              key={a.publicKey.toBase58()}
              href={`/listings/${a.account.listing.toBase58()}`}
              className="card card-link"
            >
              <div className="row">
                <div>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
                    Applied{" "}
                    {new Date(
                      a.account.appliedAt.toNumber() * 1000
                    ).toLocaleDateString()}
                  </div>
                  <div style={{ fontSize: 14 }}>{a.account.note}</div>
                </div>
                <ApplicationStatusBadge
                  status={statusToKey<ApplicationStatusKey>(a.account.status)}
                />
              </div>
            </Link>
          )}
        />
      )}

      {!loading && tab === "agreements" && (
        <TabList
          items={myAgreements}
          empty="No active agreements yet — they appear here once you post/apply and get selected, or invite someone directly."
          render={(a: AgreementWithAddress) => (
            <Link
              key={a.publicKey.toBase58()}
              href={`/agreements/${a.publicKey.toBase58()}`}
              className="card card-link"
            >
              <div className="row">
                <div>
                  <div className="mono muted" style={{ fontSize: 12, marginBottom: 4 }}>
                    {publicKey && a.account.client.equals(publicKey)
                      ? "You are the client"
                      : "You are the worker"}
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>
                    {formatSol(a.account.amount)} SOL
                  </div>
                </div>
                <AgreementStatusBadge
                  status={statusToKey<AgreementStatusKey>(a.account.status)}
                />
              </div>
            </Link>
          )}
        />
      )}
    </main>
  );
}

function TabList<T>({
  items,
  empty,
  render,
}: {
  items: T[];
  empty: string;
  render: (item: T) => React.ReactNode;
}) {
  if (items.length === 0) {
    return (
      <div className="empty-state">
        <p>{empty}</p>
      </div>
    );
  }
  return <div className="stack-16">{items.map(render)}</div>;
}
