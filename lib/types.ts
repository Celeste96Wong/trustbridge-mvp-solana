// TrustBridge — TypeScript types mirroring the on-chain account structs.

import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";

export type AgreementStatusKey =
  | "created"
  | "funded"
  | "inProgress"
  | "submitted"
  | "approved"
  | "disputed"
  | "paid"
  | "cancelled";

export type ListingStatusKey = "open" | "filled" | "cancelled";
export type ApplicationStatusKey = "pending" | "selected";

export interface AgreementAccount {
  client: PublicKey;
  worker: PublicKey;
  agreementId: BN;
  amount: BN;
  milestoneCount: number;
  status: Record<string, Record<string, never>>;
  createdAt: BN;
  bump: number;
}

export interface EscrowAccount {
  agreement: PublicKey;
  bump: number;
}

export interface EvidenceAccount {
  agreement: PublicKey;
  submitter: PublicKey;
  evidenceHash: number[];
  submittedAt: BN;
  bump: number;
}

export interface ListingAccount {
  client: PublicKey;
  listingId: BN;
  title: string;
  budgetPerPosition: BN;
  milestoneCount: number;
  positionsTotal: number;
  positionsFilled: number;
  status: Record<string, Record<string, never>>;
  createdAt: BN;
  bump: number;
}

export interface ApplicationAccount {
  listing: PublicKey;
  applicant: PublicKey;
  note: string;
  status: Record<string, Record<string, never>>;
  appliedAt: BN;
  bump: number;
}

export interface AgreementWithAddress {
  publicKey: PublicKey;
  account: AgreementAccount;
}

export interface ListingWithAddress {
  publicKey: PublicKey;
  account: ListingAccount;
}

export interface ApplicationWithAddress {
  publicKey: PublicKey;
  account: ApplicationAccount;
}
