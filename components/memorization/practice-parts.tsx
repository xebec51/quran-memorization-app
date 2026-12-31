import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  assessmentClassificationLabel,
  formatAssessmentPerformance
} from "@/lib/memorization/assessment";
import type { RecallAssessment } from "@/lib/memorization/types";

/** Clears the sticky header above and the sticky actions below. */
export const ayahScrollMargin = "scroll-mt-20 scroll-mb-72 md:scroll-mb-56";

/**
 * Attach the returned ref to the last opened ayah. The reveal button stays
 * put while the list grows underneath it, so each single reveal has to
 * bring its ayah into view. Opening everything at once is left alone: the
 * user reads that from the top.
 */
export function useFollowReveal(questionId: string | null, count: number) {
  const latestRef = useRef<HTMLDivElement>(null);
  const previousRef = useRef({ questionId, count });

  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = { questionId, count };
    if (previous.questionId === questionId && count === previous.count + 1) {
      latestRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [questionId, count]);

  return latestRef;
}

/**
 * Keeps the next action (reveal, then grading) reachable without
 * scrolling through every opened ayah. It sits right after the last ayah
 * in normal flow and only sticks once that spot is below the viewport.
 * The mobile offset clears the fixed bottom navigation.
 */
export function StickyActions({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-[4.5rem] z-10 rounded-md border border-[var(--border)] bg-white p-3 shadow-lg md:bottom-4">
      {children}
    </div>
  );
}

export type PackageResult = {
  id: string;
  order: number;
  assessment: RecallAssessment | null;
  belCount: number | null;
  tuntunCount: number | null;
};

export function PackageSummary({
  results,
  subtitle,
  saving,
  nextLabel,
  nextDisabled,
  onNext
}: {
  results: PackageResult[];
  subtitle?: string;
  saving: boolean;
  nextLabel: string;
  nextDisabled: boolean;
  onNext: () => void;
}) {
  const assessed = results.filter((item) => item.assessment);
  const fluent = assessed.filter((item) => item.assessment === "CORRECT");
  const missedCount = assessed.length - fluent.length;
  const sum = (key: "belCount" | "tuntunCount") =>
    assessed.reduce((total, item) => total + (item[key] ?? 0), 0);

  return (
    <Card className="grid gap-4 tasmiq-panel-enter">
      <div>
        <h2 className="text-xl font-semibold">Paket selesai</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {subtitle ? `${subtitle}: ` : ""}
          {assessed.length}/{results.length} soal sudah dievaluasi.
        </p>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <SummaryStat
          label="Lancar"
          value={`${fluent.length}/${results.length}`}
        />
        <SummaryStat label="Total bel" value={sum("belCount")} />
        <SummaryStat label="Total tuntun" value={sum("tuntunCount")} />
      </dl>
      <ul className="grid gap-2" aria-label="Hasil per soal">
        {results.map((item) => {
          const performance = formatAssessmentPerformance(
            item.belCount,
            item.tuntunCount
          );
          return (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 px-3 py-2 text-sm"
            >
              <span className="font-medium">Soal {item.order}</span>
              <span className="flex items-center gap-2">
                {item.assessment && item.assessment !== "CORRECT" ? (
                  <span className="text-xs text-[var(--muted)]">
                    {performance}
                  </span>
                ) : null}
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    item.assessment === "CORRECT"
                      ? "bg-emerald-100 text-emerald-900"
                      : "bg-amber-100 text-amber-900"
                  }`}
                >
                  {item.assessment
                    ? assessmentClassificationLabel(item.assessment)
                    : "Belum dinilai"}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-[var(--muted)]" aria-live="polite">
        {saving
          ? "Menyimpan evaluasi..."
          : missedCount > 0
            ? `${missedCount} soal belum lancar sudah masuk ke Latihan Evaluasi.`
            : "Semua soal di paket ini lancar."}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button className="min-h-11" onClick={onNext} disabled={nextDisabled}>
          {nextLabel}
        </Button>
        {missedCount > 0 && !saving ? (
          <Link
            href="/evaluation"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-[var(--border)] bg-white px-4 py-2 text-sm font-medium transition hover:bg-slate-50"
          >
            <RotateCcw aria-hidden className="size-4" /> Ulangi soal belum
            lancar
          </Link>
        ) : null}
      </div>
    </Card>
  );
}

function SummaryStat({
  label,
  value
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="flex flex-col-reverse rounded-md border border-[var(--border)] px-2 py-3">
      <dt className="text-xs text-[var(--muted)]">{label}</dt>
      <dd className="text-xl font-semibold">{value}</dd>
    </div>
  );
}
