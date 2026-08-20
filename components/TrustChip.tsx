export default function TrustChip({
  completed,
  disputed,
  loading,
}: {
  completed: number;
  disputed: number;
  loading?: boolean;
}) {
  if (loading) {
    return <span className="trust-chip trust-chip-neutral">Checking history…</span>;
  }

  if (completed === 0 && disputed === 0) {
    return (
      <span className="trust-chip trust-chip-neutral">No history yet on TrustBridge</span>
    );
  }

  if (disputed > 0) {
    return (
      <span className="trust-chip trust-chip-warn">
        {completed} completed · {disputed} disputed
      </span>
    );
  }

  return <span className="trust-chip">{completed} completed on TrustBridge</span>;
}
