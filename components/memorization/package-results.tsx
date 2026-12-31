import { ResultBadge } from "@/components/ui/result-badge";
import { StatRow } from "@/components/ui/stat-row";
import { formatAssessmentPerformance } from "@/lib/memorization/assessment";
import type { RecallAssessment } from "@/lib/memorization/types";

export type PackageResult = {
  id: string;
  order: number;
  assessment: RecallAssessment | null;
  belCount: number | null;
  tuntunCount: number | null;
};

/** Totals and per-question results, shared by the main practice and STQHN. */
export function PackageResults({ results }: { results: PackageResult[] }) {
  const fluent = results.filter((item) => item.assessment === "CORRECT").length;
  const sum = (key: "belCount" | "tuntunCount") =>
    results.reduce((total, item) => total + (item[key] ?? 0), 0);

  return (
    <>
      <StatRow
        items={[
          { label: "Lancar", value: `${fluent}/${results.length}` },
          { label: "Total bel", value: sum("belCount") },
          { label: "Total tuntun", value: sum("tuntunCount") }
        ]}
      />
      <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
        {results.map((item) => (
          <li
            key={item.id}
            className="flex min-h-12 items-center justify-between gap-4"
          >
            <span className="shrink-0 text-sm font-medium">
              Soal {item.order}
            </span>
            {item.assessment ? (
              <span className="flex flex-wrap items-center justify-end gap-x-2">
                {item.assessment !== "CORRECT" ? (
                  <span className="text-xs text-[var(--muted)]">
                    {formatAssessmentPerformance(
                      item.belCount,
                      item.tuntunCount
                    )}
                  </span>
                ) : null}
                <ResultBadge assessment={item.assessment} />
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}
