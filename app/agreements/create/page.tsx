"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AnchorProvider } from "@coral-xyz/anchor";
import {
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import BN from "bn.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "@/lib/useProgram";
import { deriveAgreementPda, deriveEscrowPda, withRetry } from "@/lib/program";
import { LAMPORTS_PER_SOL } from "@/lib/constants";

export default function CreateAgreementPage() {
  const router = useRouter();
  const { publicKey } = useWallet();
  const program = useProgram();

  const [workerAddress, setWorkerAddress] = useState("");
  const [amountSol, setAmountSol] = useState("");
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

    let worker: PublicKey;
    try {
      worker = new PublicKey(workerAddress.trim());
    } catch {
      setError("That doesn't look like a valid Solana address.");
      return;
    }

    if (worker.equals(publicKey)) {
      setError("Worker address must be different from your own wallet.");
      return;
    }

    const amountFloat = parseFloat(amountSol);
    if (!amountFloat || amountFloat <= 0) {
      setError("Amount must be greater than 0.");
      return;
    }
    const milestones = parseInt(milestoneCount, 10);
    if (!milestones || milestones <= 0) {
      setError("Milestone count must be greater than 0.");
      return;
    }

    setSubmitting(true);
    try {
      // agreement_id doesn't need to be sequential — a millisecond
      // timestamp is unique enough for an MVP and avoids needing a
      // separate on-chain counter account.
      // agreement_id 不需要连续递增，用毫秒时间戳当 ID，对 MVP 来说
      // 唯一性已经足够，也不用额外维护一个链上计数器账户。
      const agreementId = new BN(Date.now());
      const amountLamports = new BN(Math.round(amountFloat * LAMPORTS_PER_SOL));

      const [agreementPda] = deriveAgreementPda(
        publicKey,
        worker,
        agreementId
      );
      const [escrowPda] = deriveEscrowPda(agreementPda);

      const createIx = await program.methods
        .createAgreement(agreementId, worker, amountLamports, milestones)
        .accounts({
          client: publicKey,
          agreement: agreementPda,
          systemProgram: SystemProgram.programId,
        })
        .instruction();

      const fundIx = await program.methods
        .fundEscrow()
        .accounts({
          client: publicKey,
          agreement: agreementPda,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .instruction();

      // Both instructions go in ONE transaction so the user only has to
      // approve a single wallet popup for "create + fund".
      // 两个 instruction 合并进同一笔交易，用户只需要在钱包确认一次，
      // 体验上感觉是"一个动作"，而不是两次签名。
      //
      // The whole "build + send" is wrapped in withRetry so that if a retry
      // happens, we build a BRAND NEW transaction with a fresh blockhash —
      // retrying with the same tx object would just resend the same
      // possibly-stale blockhash again.
      // 整个「组交易 + 送出」都包进 withRetry，这样每次重试都会拿一个全新的
      // 哈希组一笔新交易——如果只重送同一个交易对象，用的还是同一个可能已经
      // 过期的哈希，没有意义。
      await withRetry(async () => {
        const tx = new Transaction().add(createIx, fundIx);
        const provider = program.provider as AnchorProvider;
        return provider.sendAndConfirm(tx);
      });

      router.push(`/agreements/${agreementPda.toBase58()}`);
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
        <h1>Create Agreement</h1>
        <p className="muted" style={{ marginBottom: 24 }}>
          This creates the agreement and locks your payment into escrow in a
          single transaction.
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="card">
          <div className="field">
            <label htmlFor="worker">Worker&apos;s wallet address</label>
            <input
              id="worker"
              type="text"
              placeholder="e.g. 7vEpVUBk85tr6APaL2KoXw4msupt8TuFJBr26ZGJ56Md"
              value={workerAddress}
              onChange={(e) => setWorkerAddress(e.target.value)}
              required
            />
            <div className="hint">
              The Solana devnet address of the person doing the work.
            </div>
          </div>

          <div className="field">
            <label htmlFor="amount">Total amount (SOL)</label>
            <input
              id="amount"
              type="number"
              step="0.01"
              min="0"
              placeholder="1.5"
              value={amountSol}
              onChange={(e) => setAmountSol(e.target.value)}
              required
            />
            <div className="hint">
              This full amount will be locked in escrow immediately.
            </div>
          </div>

          <div className="field">
            <label htmlFor="milestones">Number of milestones</label>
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
              single approval rather than per milestone.
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-full btn-lg"
            disabled={submitting}
          >
            {submitting ? "Confirm in your wallet…" : "Create & Fund Agreement"}
          </button>
        </form>
      </div>
    </main>
  );
}
