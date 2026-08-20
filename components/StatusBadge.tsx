import {
  AGREEMENT_STATUS_LABELS,
  APPLICATION_STATUS_LABELS,
  LISTING_STATUS_LABELS,
} from "@/lib/program";
import type {
  AgreementStatusKey,
  ApplicationStatusKey,
  ListingStatusKey,
} from "@/lib/types";

export function AgreementStatusBadge({
  status,
}: {
  status: AgreementStatusKey;
}) {
  return (
    <span className={`badge badge-${status.toLowerCase()}`}>
      {AGREEMENT_STATUS_LABELS[status]}
    </span>
  );
}

export function ListingStatusBadge({ status }: { status: ListingStatusKey }) {
  const cls = status === "open" ? "badge-funded" : status === "filled" ? "badge-paid" : "badge-cancelled";
  return <span className={`badge ${cls}`}>{LISTING_STATUS_LABELS[status]}</span>;
}

export function ApplicationStatusBadge({
  status,
}: {
  status: ApplicationStatusKey;
}) {
  const cls = status === "selected" ? "badge-paid" : "badge-submitted";
  return (
    <span className={`badge ${cls}`}>{APPLICATION_STATUS_LABELS[status]}</span>
  );
}
