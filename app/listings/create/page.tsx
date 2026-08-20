"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { SystemProgram } from "@solana/web3.js";
import BN from "bn.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "@/lib/useProgram";
import { deriveListingPda, withRetry } from "@/lib/program";
import { LAMPORTS_PER_SOL } from "@/lib/constants";

export default function CreateListingPage() {
  const router = useRouter();
  const { publicKey, connected } = useWallet();
  const program = useProgram();

  const [title, setTitle] = useState("");
  const [budgetSol, setBudgetSol] = useState("");
  const [positions, setPositions] = useState("1");
  const [milestoneCount, setMilestoneCount] = useState("1");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!program || !publicKey) {
      setError("Connect your wallet first.");
      return;
    }
    if (!title.trim() || title.length > 64) {
      setError("Title is required and must be 64 characters or fewer.");
      return;
    }
    const budgetFloat = parseFloat(budgetSol);
    if (!budgetFloat || budgetFloat <= 0) {
      setError("Budget per position must be greater than 0.");
      return;
    }
    const positionsInt = parseInt(positions, 10);
    if (!positionsInt || positionsInt <= 0) {
      setError("Number of positions must be greater than 0.");
      return;
    }
    const milestones = parseInt(milestoneCount, 10);
    if (!milestones || milestones <= 0) {
      setError("Milestone count must be greater than 0.");
      return;
    }

    setSubmitting(true);
    try {
      const listingId = new BN(Date.now());
      const budgetLamports = new BN(
        Math.round(budgetFloat * LAMPORTS_PER_SOL)
      );
      const [listingPda] = deriveListingPda(publicKey, listingId);

      await withRetry(() =>
        program.methods
          .createListing(
            listingId,
            title.trim(),
            budgetLamports,
            milestones,
            positionsInt
          )
          .accounts({
            client: publicKey,
            listing: listingPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc()
      );

      router.push(`/listings/${listingPda.toBase58()}`);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "Transaction failed. Check the browser console for details."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="container" style={{ paddingTop: 40, paddingBottom: 60 }}>
      <div style={{ maxWidth: 560 }}>
        <h1>Post a Project</h1>
        <p className="muted" style={{ marginBottom: 24 }}>
          This publishes a public listing — no funds are locked yet. You&apos;ll
          review applicants and only lock payment when you select someone.
        </p>

        {!connected && (
          <div className="alert alert-info">Connect your wallet to post a project.</div>
        )}
        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="card">
          <div className="field">
            <label htmlFor="title">Project title</label>
            <input
              id="title"
              type="text"
              placeholder="e.g. Legal Director — fintech project"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={64}
              required
            />
            <div className="hint">{title.length}/64 characters</div>
          </div>

          <div className="field">
            <label htmlFor="budget">Budget per position (SOL)</label>
            <input
              id="budget"
              type="number"
              step="0.01"
              min="0"
              placeholder="1.5"
              value={budgetSol}
              onChange={(e) => setBudgetSol(e.target.value)}
              required
            />
            <div className="hint">
              This amount is locked in escrow for each position you fill.
            </div>
          </div>

          <div className="field">
            <label htmlFor="positions">Number of positions needed</label>
            <input
              id="positions"
              type="number"
              min="1"
              step="1"
              value={positions}
              onChange={(e) => setPositions(e.target.value)}
              required
            />
            <div className="hint">
              e.g. 1 for a single freelancer, 10 for an event crew.
            </div>
          </div>

          <div className="field">
            <label htmlFor="milestones">Milestones per position</label>
            <input
              id="milestones"
              type="number"
              min="1"
              step="1"
              value={milestoneCount}
              onChange={(e) => setMilestoneCount(e.target.value)}
              required
            />
            <div className="hint">
              Descriptive for now — the MVP releases the full amount on a
              single approval per position.
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-full btn-lg"
            disabled={submitting || !connected}
          >
            {submitting ? "Confirm in your wallet…" : "Post Project"}
          </button>
        </form>
      </div>
    </main>
  );
}
