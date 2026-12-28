/** One compact strip of numbers; wraps to two columns on a phone. */
export function StatRow({
  items
}: {
  items: { label: string; value: string | number }[];
}) {
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-4">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex min-w-[calc(50%-1rem)] flex-col-reverse sm:min-w-28"
        >
          <dt className="text-sm text-[var(--muted)]">{item.label}</dt>
          <dd className="text-2xl font-bold tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
