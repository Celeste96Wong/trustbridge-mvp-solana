"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { useProgram } from "@/lib/useProgram";
import {
  deriveEscrowPda,
  deriveEvidencePda,
  formatSol,
  hashEvidenceText,
  statusToKey,
  withRetry,
} from "@/lib/program";
import { PROGRAM_ID } from "@/lib/constants";
import { AgreementStatusBadge } from "@/components/StatusBadge";
import type {
  AgreementAccount,
  AgreementStatusKey,
  EvidenceAccount,
} from "@/lib/types";

export default function AgreementDetailPage() {
  const params = useParams<{ pda: string }>();
  const router = useRouter();
  const { publicKey } = useWallet();
  const { connection } = useConnection();
  const program = useProgram();

  const [agreementPda, setAgreementPda] = useState<PublicKey | null>(null);
  const [agreement, setAgreement] = useState<AgreementAccount | null>(null);
  const [escrowBalance, setEscrowBalance] = useState<number | null>(null);
  const [clientEvidence, setClientEvidence] = useState<EvidenceAccount | null>(
    null
  );
  const [workerEvidence, setWorkerEvidence] = useState<EvidenceAccount | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evidenceText, setEvidenceText] = useState("");

  const load = useCallback(async () => {
    if (!program || !params.pda) return;
    setLoading(true);
    setError(null);
    try {
      const pda = new PublicKey(params.pda);
      setAgreementPda(pda);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const acc = await (program.account as any).agreement.fetch(pda);
      setAgreement(acc as AgreementAccount);

      const status = statusToKey(acc.status);
      if (status !== "created" && status !== "cancelled") {
        const [escrowPda] = deriveEscrowPda(pda);
        const bal = await connection.getBalance(escrowPda);
        setEscrowBalance(bal);
      }

      if (status === "disputed" || status === "paid") {
        const [clientEvPda] = deriveEvidencePda(pda, acc.client);
        const [workerEvPda] = deriveEvidencePda(pda, acc.worker);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const evidenceAccount = (program.account as any).evidence;
        try {
          setClientEvidence(await evidenceAccount.fetch(clientEvPda));
        } catch {
          setClientEvidence(null);
        }
        try {
          setWorkerEvidence(await evidenceAccount.fetch(workerEvPda));
        } catch {
          setWorkerEvidence(null);
        }
      }
    } catch (err) {
      console.error(err);
      setError("Could not load this agreement. Double-check the address.");
    } finally {
      setLoading(false);
    }
  }, [program, params.pda, connection]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <main className="container" style={{ paddingTop: 60 }}>
        <p className="muted">Loading agreement…</p>
      </main>
    );
  }

  if (error || !agreement || !agreementPda) {
    return (
      <main className="container" style={{ paddingTop: 60 }}>
        <div className="alert alert-error">
          {error || "Agreement not found."}
        </div>
      </main>
    );
  }

  const status: AgreementStatusKey = statusToKey(agreement.status);
  const isClient = !!publicKey && agreement.client.equals(publicKey);
  const isWorker = !!publicKey && agreement.worker.equals(publicKey);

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

  async function handleCancel() {
    if (!program || !publicKey || !agreementPda) return;
    await runAction(() =>
      withRetry(() =>
        program.methods
          .cancelAgreement()
          .accounts({ client: publicKey, agreement: agreementPda })
          .rpc()
      )
    );
  }

  async function handleSubmitMilestone() {
    if (!program || !publicKey || !agreementPda) return;
    await runAction(() =>
      withRetry(() =>
        program.methods
          .submitMilestone()
          .accounts({ worker: publicKey, agreement: agreementPda })
          .rpc()
      )
    );
  }

  async function handleApprove() {
    if (!program || !publicKey || !agreementPda || !agreement) return;
    const [escrowPda] = deriveEscrowPda(agreementPda);
    await runAction(() =>
      withRetry(() =>
        program.methods
          .approveMilestone()
          .accounts({
            client: publicKey,
            agreement: agreementPda,
            escrow: escrowPda,
            worker: agreement.worker,
          })
          .rpc()
      )
    );
  }

  async function handleDispute() {
    if (!program || !publicKey || !agreementPda) return;
    await runAction(() =>
      withRetry(() =>
        program.methods
          .raiseDispute()
          .accounts({ client: publicKey, agreement: agreementPda })
          .rpc()
      )
    );
  }

  async function handleSubmitEvidence() {
    if (!program || !publicKey || !agreementPda) return;
    if (!evidenceText.trim()) {
      setError("Write a short explanation before submitting evidence.");
      return;
    }
    const [evidencePda] = deriveEvidencePda(agreementPda, publicKey);
    const hash = await hashEvidenceText(evidenceText.trim());
    await runAction(() =>
      withRetry(() =>
        program.methods
          .submitEvidence(hash)
          .accounts({
            submitter: publicKey,
            agreement: agreementPda,
            evidence: evidencePda,
            systemProgram: SystemProgram.programId,
          })
          .rpc()
      )
    );
    setEvidenceText("");
  }

  const myEvidence = isClient ? clientEvidence : isWorker ? workerEvidence : null;

  return (
    <main className="container" style={{ paddingTop: 40, paddingBottom: 60 }}>
      <div style={{ maxWidth: 640 }}>
        <button
          className="btn btn-secondary"
          style={{ marginBottom: 20 }}
          onClick={() => router.push("/activity")}
        >
          ← Back to My Activity
        </button>

        <div className="row" style={{ alignItems: "flex-start" }}>
          <div>
            <span className="eyebrow">
              Agreement #{agreement.agreementId.toString()}
            </span>
            <h1 style={{ marginTop: 6 }}>{formatSol(agreement.amount)} SOL</h1>
          </div>
          <AgreementStatusBadge status={status} />
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <div className="card stack-16">
          <div>
            <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
              CLIENT {isClient && "(you)"}
            </div>
            <div className="mono">{agreement.client.toBase58()}</div>
          </div>
          <div>
            <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
              WORKER {isWorker && "(you)"}
            </div>
            <div className="mono">{agreement.worker.toBase58()}</div>
          </div>
          <div>
            <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
              MILESTONES
            </div>
            <div>{agreement.milestoneCount}</div>
          </div>
          {escrowBalance !== null && (
            <div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
                ESCROW BALANCE
              </div>
              <div>{formatSol(escrowBalance)} SOL</div>
            </div>
          )}
          <div>
            <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
              PROGRAM ID
            </div>
            <div className="mono muted" style={{ fontSize: 12 }}>
              {PROGRAM_ID.toBase58()}
            </div>
          </div>
        </div>

        {/* ---------- role + status driven actions ---------- */}
        {!isClient && !isWorker && (
          <div className="alert alert-info" style={{ marginTop: 16 }}>
            You are viewing this agreement as an observer — connect the
            client or worker wallet to take action on it.
          </div>
        )}

        {isClient && status === "created" && (
          <div className="card" style={{ marginTop: 16 }}>
            <h2>Cancel this agreement</h2>
            <p className="muted">
              Funds haven&apos;t been locked yet, so you can cancel freely.
            </p>
            <button
              className="btn btn-danger"
              onClick={handleCancel}
              disabled={busy}
            >
              {busy ? "Confirm in your wallet…" : "Cancel Agreement"}
            </button>
          </div>
        )}

        {isWorker && status === "funded" && (
          <div className="card" style={{ marginTop: 16 }}>
            <h2>Submit your work</h2>
            <p className="muted">
              Mark this milestone as delivered. The client will be notified
              to review and approve.
            </p>
            <button
              className="btn btn-primary"
              onClick={handleSubmitMilestone}
              disabled={busy}
            >
              {busy ? "Confirm in your wallet…" : "Submit Milestone"}
            </button>
          </div>
        )}

        {isClient && status === "submitted" && (
          <div className="card" style={{ marginTop: 16 }}>
            <h2>Review the work</h2>
            <p className="muted">
              Approve to release {formatSol(agreement.amount)} SOL to the
              worker, or raise a dispute if the delivery doesn&apos;t match
              the agreement.
            </p>
            <div style={{ display: "flex", gap: 12 }}>
              <button
                className="btn btn-primary"
                onClick={handleApprove}
                disabled={busy}
              >
                {busy ? "Confirm in your wallet…" : "Approve & Release Payment"}
              </button>
              <button
                className="btn btn-secondary"
                onClick={handleDispute}
                disabled={busy}
              >
                Raise Dispute
              </button>
            </div>
          </div>
        )}

        {status === "disputed" && (
          <div
            className="card"
            style={{
              marginTop: 16,
              background: "var(--red-bg)",
              border: "1px solid var(--red-border)",
            }}
          >
            <h2 style={{ color: "var(--red)" }}>Dispute in progress</h2>
            <p className="muted">
              Funds are frozen. GigFlow does not arbitrate — both parties
              submit their evidence below, and the timestamped record is
              what an external resolution mechanism (or Malaysia&apos;s Gig
              Workers Tribunal) would review.
            </p>

            <div className="divider" />

            <EvidenceRow label="Client evidence" evidence={clientEvidence} />
            <EvidenceRow label="Worker evidence" evidence={workerEvidence} />

            {(isClient || isWorker) && !myEvidence && (
              <div style={{ marginTop: 16 }}>
                <div className="field">
                  <label htmlFor="evidence">Your explanation</label>
                  <textarea
                    id="evidence"
                    value={evidenceText}
                    onChange={(e) => setEvidenceText(e.target.value)}
                    placeholder="Explain your side. This is hashed and the hash is stored on-chain with a timestamp."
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
                </div>
                <button
                  className="btn btn-primary"
                  onClick={handleSubmitEvidence}
                  disabled={busy}
                >
                  {busy ? "Confirm in your wallet…" : "Submit Evidence"}
                </button>
              </div>
            )}
          </div>
        )}

        {status === "paid" && (
          <div className="alert alert-info" style={{ marginTop: 16 }}>
            This agreement is complete. Payment was released to the worker.
          </div>
        )}

        {status === "cancelled" && (
          <div className="alert alert-info" style={{ marginTop: 16 }}>
            This agreement was cancelled before funds were locked.
          </div>
        )}
      </div>
    </main>
  );
}

function EvidenceRow({
  label,
  evidence,
}: {
  label: string;
  evidence: EvidenceAccount | null;
}) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
        {label.toUpperCase()}
      </div>
      {evidence ? (
        <div>
          <div className="mono" style={{ fontSize: 12 }}>
            hash: {Buffer.from(evidence.evidenceHash).toString("hex").slice(0, 24)}
            …
          </div>
          <div className="muted" style={{ fontSize: 12 }}>
            submitted{" "}
            {new Date(
              evidence.submittedAt.toNumber() * 1000
            ).toLocaleString()}
          </div>
        </div>
      ) : (
        <div className="muted" style={{ fontSize: 13 }}>
          Not submitted yet.
        </div>
      )}
    </div>
  );
}
