// TrustBridge — on-chain interaction helpers.

import { AnchorProvider, Program } from "@coral-xyz/anchor";
import type { AnchorWallet } from "@solana/wallet-adapter-react";
import { Connection, PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import idl from "./idl.json";
import {
  AGREEMENT_SEED,
  APPLICATION_SEED,
  ESCROW_SEED,
  EVIDENCE_SEED,
  LISTING_SEED,
  PROGRAM_ID,
  RPC_ENDPOINT,
} from "./constants";
import type {
  AgreementStatusKey,
  AgreementWithAddress,
  ApplicationStatusKey,
  ListingStatusKey,
} from "./types";

export function getProvider(
  connection: Connection,
  wallet: AnchorWallet
): AnchorProvider {
  // "processed" instead of "confirmed": we only need to know the
  // transaction was processed, not wait for full network vote
  // confirmation — this avoids hanging when the RPC's confirmation
  // notification path is slow or unreliable (common on free-tier RPCs).
  // 用 "processed" 而不是 "confirmed"：我们只需要知道交易被处理了，
  // 不需要等全网投票确认——避免 RPC 的确认通知机制不稳定时卡住。
  return new AnchorProvider(connection, wallet, { commitment: "processed" });
}

export function getProgram(provider: AnchorProvider): Program {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new Program(idl as any, provider);
}

/**
 * A Program client for reading public on-chain data (Listings, Applications,
 * Agreements) WITHOUT requiring a connected wallet. Used by pages that must
 * work for a visitor who hasn't installed a wallet at all — e.g. Browse.
 * 一个不需要连接钱包也能读取公开链上数据的 Program client，
 * 给「即使没装钱包也能浏览」的页面用，例如 Browse 页面。
 */
export function getReadOnlyProgram(): Program {
  const connection = new Connection(RPC_ENDPOINT, "confirmed");
  const provider = new AnchorProvider(
    connection,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    {} as any,
    { commitment: "confirmed" }
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new Program(idl as any, provider);
}

// ---------- PDA derivation (must match lib.rs seeds exactly) ----------

export function deriveAgreementPda(
  client: PublicKey,
  worker: PublicKey,
  agreementId: BN
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from(AGREEMENT_SEED),
      client.toBuffer(),
      worker.toBuffer(),
      agreementId.toArrayLike(Buffer, "le", 8),
    ],
    PROGRAM_ID
  );
}

export function deriveEscrowPda(agreementPda: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(ESCROW_SEED), agreementPda.toBuffer()],
    PROGRAM_ID
  );
}

export function deriveEvidencePda(
  agreementPda: PublicKey,
  submitter: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(EVIDENCE_SEED), agreementPda.toBuffer(), submitter.toBuffer()],
    PROGRAM_ID
  );
}

export function deriveListingPda(
  client: PublicKey,
  listingId: BN
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from(LISTING_SEED),
      client.toBuffer(),
      listingId.toArrayLike(Buffer, "le", 8),
    ],
    PROGRAM_ID
  );
}

export function deriveApplicationPda(
  listingPda: PublicKey,
  applicant: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(APPLICATION_SEED), listingPda.toBuffer(), applicant.toBuffer()],
    PROGRAM_ID
  );
}

// ---------- status helpers ----------

export function statusToKey<T extends string>(
  status: Record<string, unknown>
): T {
  return Object.keys(status)[0] as T;
}

export const AGREEMENT_STATUS_LABELS: Record<AgreementStatusKey, string> = {
  created: "Created",
  funded: "Funded",
  inProgress: "In Progress",
  submitted: "Submitted",
  approved: "Approved",
  disputed: "Disputed",
  paid: "Paid",
  cancelled: "Cancelled",
};

export const LISTING_STATUS_LABELS: Record<ListingStatusKey, string> = {
  open: "Open",
  filled: "Filled",
  cancelled: "Cancelled",
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatusKey, string> = {
  pending: "Pending",
  selected: "Selected",
};

// ---------- formatting ----------

export function formatSol(lamports: BN | number): string {
  const value = typeof lamports === "number" ? lamports : lamports.toNumber();
  return (value / 1_000_000_000).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

/** Non-cryptographic 32-byte placeholder hash — MVP only. */
export async function hashEvidenceText(input: string): Promise<number[]> {
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(input));
  return Array.from(new Uint8Array(digest));
}

// ---------- fetch helpers ----------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchAllAgreements(program: Program) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (program.account as any).agreement.all();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchAllListings(program: Program) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (program.account as any).listing.all();
}

export async function fetchApplicationsForListing(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  program: Program,
  listingPda: PublicKey
) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (program.account as any).application.all([
    { memcmp: { offset: 8, bytes: listingPda.toBase58() } },
  ]);
}

/**
 * Retries a transaction-sending function a few times with a short delay
 * between attempts. Handles two transient problems automatically instead
 * of surfacing them to the user each time:
 *   - "Blockhash not found" — the RPC gave us a stale/desynced blockhash
 *   - 429 rate limits — the RPC is briefly overloaded
 * Each retry re-runs the whole function, so a fresh blockhash is fetched
 * every attempt (not reusing the stale one that just failed).
 * 遇到「哈希不新鲜」或「被限流」这类暂时性问题时自动重试几次，
 * 每次重试都会重新拿一个新的哈希，不需要用户自己手动重按。
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 3,
  delayMs = 1500
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      const isRetryable =
        message.includes("Blockhash not found") ||
        message.includes("429") ||
        message.includes("rate limit");
      if (!isRetryable || attempt === retries) throw err;
      console.warn(
        `[TrustBridge] Transient error (attempt ${attempt}/${retries}), retrying in ${delayMs}ms:`,
        message
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}
export async function fetchApplicationsByApplicant(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  program: Program,
  applicant: PublicKey
) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (program.account as any).application.all([
    { memcmp: { offset: 40, bytes: applicant.toBase58() } },
  ]);
}

/**
 * Trust signal: how many agreements has this address completed as a worker,
 * and how many ended in a dispute? Takes the already-fetched agreement list
 * so callers can fetch once and reuse it across many applicants, instead of
 * re-scanning all program accounts per applicant (which burns through RPC
 * rate limits fast on free-tier providers).
 * 传入已经抓好的 agreements 数据，避免每个 applicant 都各自重新扫描一次
 * 全部链上数据——这在免费版 RPC 的请求频率限制下很容易把额度打爆。
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function computeWorkerTrustSignal(
  allAgreements: AgreementWithAddress[],
  worker: PublicKey
): { completed: number; disputed: number } {
  const asWorker = allAgreements.filter((a) => a.account.worker.equals(worker));
  const completed = asWorker.filter(
    (a) => statusToKey(a.account.status) === "paid"
  ).length;
  const disputed = asWorker.filter(
    (a) => statusToKey(a.account.status) === "disputed"
  ).length;
  return { completed, disputed };
}
