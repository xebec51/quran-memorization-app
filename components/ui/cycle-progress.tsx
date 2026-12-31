/** Bar and count of the pages tested so far in one cycle. */
export function CycleProgress({
  pagesTested,
  targetPages
}: {
  pagesTested: number;
  targetPages: number;
}) {
  if (targetPages <= 0) return null;
  const progress = Math.min(100, (pagesTested / targetPages) * 100);
  return (
    <div className="flex items-center gap-3">
      <div
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--border)]"
        role="progressbar"
        aria-label="Progres halaman dalam siklus"
        aria-valuemin={0}
        aria-valuemax={targetPages}
        aria-valuenow={Math.min(pagesTested, targetPages)}
      >
        <div
          className="h-full rounded-full bg-[var(--primary)] transition-[width]"
          style={{ width: `${progress}%` }}
        />
      </div>
      <span className="text-xs tabular-nums text-[var(--muted)]">
        {pagesTested} dari {targetPages} halaman
      </span>
    </div>
  );
}
