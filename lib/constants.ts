// TrustBridge — shared constants

import { PublicKey } from "@solana/web3.js";

/** Must match `declare_id!(...)` in lib.rs. */
export const PROGRAM_ID = new PublicKey(
  "474Vx9pxjHozLRgR42nAk1AkawQ2takAPKQkmgQnQ3LR"
);

export const RPC_ENDPOINT =
  process.env.NEXT_PUBLIC_RPC_ENDPOINT || "https://api.devnet.solana.com";

/** PDA seed prefixes — must match #[account(seeds = [...])] in lib.rs exactly */
export const AGREEMENT_SEED = "agreement";
export const ESCROW_SEED = "escrow";
export const EVIDENCE_SEED = "evidence";
export const LISTING_SEED = "listing";
export const APPLICATION_SEED = "application";

export const LAMPORTS_PER_SOL = 1_000_000_000;
