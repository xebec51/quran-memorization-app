export default function Loading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto grid max-w-3xl gap-5 motion-safe:animate-pulse"
    >
      <span className="sr-only">Memuat halaman...</span>
      <div aria-hidden className="h-8 w-48 rounded-md bg-[var(--border)]" />
      <div
        aria-hidden
        className="h-28 rounded-lg border border-[var(--border)] bg-white"
      />
      <div
        aria-hidden
        className="h-56 rounded-lg border border-[var(--border)] bg-white"
      />
    </div>
  );
}
