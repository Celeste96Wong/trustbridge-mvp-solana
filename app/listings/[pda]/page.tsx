"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "@/lib/useProgram";
import {
  computeWorkerTrustSignal,
  deriveAgreementPda,
  deriveApplicationPda,
  deriveEscrowPda,
  fetchAllAgreements,
  fetchApplicationsForListing,
  formatSol,
  getReadOnlyProgram,
  statusToKey,
  withRetry,
} from "@/lib/program";
import { ListingStatusBadge } from "@/components/StatusBadge";
import TrustChip from "@/components/TrustChip";
import type {
  ApplicationStatusKey,
  ApplicationWithAddress,
  ListingAccount,
  ListingStatusKey,
} from "@/lib/types";

export default function ListingDetailPage() {
  const params = useParams<{ pda: string }>();
  const router = useRouter();
  const { publicKey, connected } = useWallet();
  const program = useProgram();

  const [listingPda, setListingPda] = useState<PublicKey | null>(null);
  const [listing, setListing] = useState<ListingAccount | null>(null);
  const [applications, setApplications] = useState<ApplicationWithAddress[]>([]);
  const [trustByApplicant, setTrustByApplicant] = useState<
    Record<string, { completed: number; disputed: number }>
  >({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    if (!params.pda) return;
    setLoading(true);
    setError(null);
    try {
      const pda = new PublicKey(params.pda);
      setListingPda(pda);

      // Reads work even without a connected wallet.
      const readProgram = program ?? getReadOnlyProgram();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const acc = await (readProgram.account as any).listing.fetch(pda);
      setListing(acc as ListingAccount);

      const apps: ApplicationWithAddress[] = await fetchApplicationsForListing(
        readProgram,
        pda
      );
      apps.sort((a, b) => a.account.appliedAt.cmp(b.account.appliedAt));
      setApplications(apps);

      // Fetch all agreements ONCE and reuse for every applicant's trust
      // signal — avoids re-scanning the whole program per applicant, which
      // burns through free-tier RPC rate limits fast.
      const allAgreements = await fetchAllAgreements(readProgram);
      const trustEntries = apps.map((a) => {
        const signal = computeWorkerTrustSignal(
          allAgreements,
          a.account.applicant
        );
        return [a.account.applicant.toBase58(), signal] as const;
      });
      setTrustByApplicant(Object.fromEntries(trustEntries));
    } catch (err) {
      console.error(err);
      setError("Could not load this listing. Double-check the address.");
    } finally {
      setLoading(false);
    }
  }, [params.pda, program]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <main className="container" style={{ paddingTop: 60 }}>
        <p className="muted">Loading project…</p>
      </main>
    );
  }

  if (error || !listing || !listingPda) {
    return (
      <main className="container" style={{ paddingTop: 60 }}>
        <div className="alert alert-error">{error || "Listing not found."}</div>
      </main>
    );
  }

  const status = statusToKey<ListingStatusKey>(listing.status);
  const isOwner = !!publicKey && listing.client.equals(publicKey);
  const myApplication = publicKey
    ? applications.find((a) => a.account.applicant.equals(publicKey))
    : undefined;

  async function runAction(action: () => Promise<string>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "Transaction failed. Check the browser console for details."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleApply() {
    if (!program || !publicKey || !listingPda) return;
    if (!note.trim()) {
      setError("Write a short note before applying.");
      return;
    }
    const [applicationPda] = deriveApplicationPda(listingPda, publicKey);
    await runAction(() =>
      withRetry(() =>
        program.methods
          .applyToListing(note.trim())
          .accounts({
            applicant: publicKey,
            listing: listingPda,
            application: applicationPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc()
      )
    );
    setNote("");
  }

  async function handleCancelListing() {
    if (!program || !publicKey || !listingPda) return;
    await runAction(() =>
      withRetry(() =>
        program.methods
          .cancelListing()
          .accounts({ client: publicKey, listing: listingPda })
          .rpc()
      )
    );
  }

  async function handleSelect(app: ApplicationWithAddress) {
    if (!program || !publicKey || !listingPda || !listing) return;
    const [agreementPda] = deriveAgreementPda(
      publicKey,
      app.account.applicant,
      listing.listingId
    );
    const [escrowPda] = deriveEscrowPda(agreementPda);
    await runAction(() =>
      withRetry(() =>
        program.methods
          .selectApplicant()
          .accounts({
            client: publicKey,
            listing: listingPda,
            application: app.publicKey,
            agreement: agreementPda,
            escrow: escrowPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc()
      )
    );
  }

  return (
    <main className="container" style={{ paddingTop: 40, paddingBottom: 60 }}>
      <div style={{ maxWidth: 680 }}>
        <button
          className="btn btn-secondary"
          style={{ marginBottom: 20 }}
          onClick={() => router.push("/")}
        >
          ← Back to Browse
        </button>

        <div className="row" style={{ alignItems: "flex-start" }}>
          <div>
            <span className="eyebrow">Posted by</span>
            <div className="mono" style={{ fontSize: 13, marginBottom: 8 }}>
              {listing.client.toBase58()}
            </div>
            <h1 style={{ margin: 0 }}>{listing.title}</h1>
          </div>
          <ListingStatusBadge status={status} />
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <div className="card" style={{ marginTop: 16 }}>
          <div className="row">
            <div>
              <div className="muted" style={{ fontSize: 12 }}>
                BUDGET PER POSITION
              </div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>
                {formatSol(listing.budgetPerPosition)} SOL
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="muted" style={{ fontSize: 12 }}>
                POSITIONS
              </div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>
                {listing.positionsFilled}/{listing.positionsTotal}
              </div>
            </div>
          </div>
        </div>

        {isOwner && status === "open" && (
          <div className="card" style={{ marginTop: 16 }}>
            <div className="row">
              <h2 style={{ margin: 0 }}>
                Applications ({applications.length})
              </h2>
              <button
                className="btn btn-secondary"
                onClick={handleCancelListing}
                disabled={busy}
              >
                Cancel Listing
              </button>
            </div>

            {applications.length === 0 && (
              <p className="muted" style={{ marginTop: 12 }}>
                No applications yet.
              </p>
            )}

            <div style={{ marginTop: 8 }}>
              {applications.map((a) => {
                const appStatus = statusToKey<ApplicationStatusKey>(
                  a.account.status
                );
                const trust = trustByApplicant[a.account.applicant.toBase58()];
                return (
                  <div key={a.publicKey.toBase58()} className="application-row">
                    <div style={{ flex: 1 }}>
                      <div className="row" style={{ marginBottom: 4 }}>
                        <span className="mono" style={{ fontSize: 12 }}>
                          {a.account.applicant.toBase58()}
                        </span>
                        <TrustChip
                          completed={trust?.completed ?? 0}
                          disputed={trust?.disputed ?? 0}
                        />
                      </div>
                      <div className="application-note">{a.account.note}</div>
                    </div>
                    {appStatus === "pending" ? (
                      <button
                        className="btn btn-primary"
                        onClick={() => handleSelect(a)}
                        disabled={busy}
                      >
                        {busy ? "Confirm…" : "Select"}
                      </button>
                    ) : (
                      <span className="badge badge-paid">Selected</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {!isOwner && status === "open" && (
          <div className="card" style={{ marginTop: 16 }}>
            {myApplication ? (
              <>
                <h2>Your application</h2>
                <p className="muted" style={{ marginBottom: 8 }}>
                  Submitted{" "}
                  {new Date(
                    myApplication.account.appliedAt.toNumber() * 1000
                  ).toLocaleString()}
                  . You&apos;ll be notified here if the client selects you.
                </p>
                <div className="application-note">
                  {myApplication.account.note}
                </div>
              </>
            ) : (
              <>
                <h2>Apply for this project</h2>
                {!connected && (
                  <div className="alert alert-info">
                    Connect your wallet to apply.
                  </div>
                )}
                <div className="field">
                  <label htmlFor="note">A short note to the client</label>
                  <textarea
                    id="note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={200}
                    placeholder="Briefly explain why you're a fit — experience, availability, portfolio link."
                    style={{
                      width: "100%",
                      minHeight: 90,
                      padding: 10,
                      borderRadius: 8,
                      border: "1px solid var(--border)",
                      fontFamily: "inherit",
                      fontSize: 14,
                    }}
                  />
                  <div className="hint">{note.length}/200 characters</div>
                </div>
                <button
                  className="btn btn-primary"
                  onClick={handleApply}
                  disabled={busy || !connected}
                >
                  {busy ? "Confirm in your wallet…" : "Submit Application"}
                </button>
              </>
            )}
          </div>
        )}

        {status === "filled" && (
          <div className="alert alert-info" style={{ marginTop: 16 }}>
            All positions for this project have been filled.
          </div>
        )}
        {status === "cancelled" && (
          <div className="alert alert-info" style={{ marginTop: 16 }}>
            This listing was cancelled by the client.
          </div>
        )}
      </div>
    </main>
  );
}
