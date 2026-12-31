import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";

const views = [
  { id: "summary", href: "/progress", label: "Ringkasan" },
  { id: "history", href: "/progress/history", label: "Riwayat" }
] as const;

/** Shared heading of the two Progres views, with links between them. */
export function ProgressHeader({
  view,
  description
}: {
  view: (typeof views)[number]["id"];
  description: string;
}) {
  return (
    <div className="grid gap-4">
      <PageHeader title="Progres" description={description} />
      <nav
        aria-label="Tampilan progres"
        className="flex border-b border-[var(--border)]"
      >
        {views.map((item) => (
          <Link
            key={item.id}
            href={item.href}
            aria-current={item.id === view ? "page" : undefined}
            className={`-mb-px flex min-h-11 items-center border-b-2 px-4 text-sm font-semibold ${
              item.id === view
                ? "border-[var(--primary)] text-[var(--primary)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
