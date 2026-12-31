import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ProgressHeader } from "@/components/progress/progress-header";
import { StatRow } from "@/components/ui/stat-row";
import { ButtonLink } from "@/components/ui/button";
import { SignInPrompt } from "@/components/auth/sign-in-prompt";
import { getCurrentUser } from "@/lib/auth/session";
import { getAnalytics } from "@/lib/memorization/analytics/service";
import { Card } from "@/components/ui/card";
import { JUZ_BANDS } from "@/lib/memorization/cycle/constants";

export const metadata: Metadata = { title: "Progres" };
export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <SignInPrompt
        title="Progres"
        description="Masuk untuk melihat perkembangan hafalan Anda."
      />
    );
  }
  const data = await getAnalytics(user.id);
  const countOf = (assessment: string) =>
    data.assessmentDistribution.find((item) => item.assessment === assessment)
      ?.count ?? 0;
  const fluent = countOf("CORRECT");
  const assessed = fluent + countOf("MISSED");
  const bands = data.bandPerformance.filter((band) => band.attempts > 0);

  return (
    <div className="mx-auto grid max-w-3xl gap-8">
      <ProgressHeader
        view="summary"
        description={`Siklus ${data.cycleNumber}, cakupan ${data.scopeLabel}.`}
      />
      <StatRow
        items={[
          {
            label: "Halaman diuji",
            value: `${data.pagesTested}/${data.targetPages}`
          },
          {
            label: "Paket selesai",
            value: `${data.packagesCompleted}/${data.packagesPerCycle}`
          },
          { label: "Soal dinilai", value: data.totalQuestions }
        ]}
      />
      {assessed === 0 ? (
        <Card>
          <h2 className="font-bold">Belum ada soal yang dinilai</h2>
          <p className="mt-1 text-[var(--muted)]">
            Selesaikan satu paket latihan untuk melihat bagian yang lancar dan
            yang perlu diulang.
          </p>
          <ButtonLink href="/memorization" className="mt-4">
            Buka latihan
          </ButtonLink>
        </Card>
      ) : (
        <>
          <section className="grid gap-4">
            <h2 className="text-lg font-bold">Kelancaran</h2>
            <FluencyBar label="Semua soal" fluent={fluent} total={assessed} />
            <div className="grid gap-4 border-t border-[var(--border)] pt-4">
              {bands.map((band) => (
                <FluencyBar
                  key={band.band}
                  label={JUZ_BANDS[band.band].label}
                  fluent={band.correct}
                  total={band.attempts}
                />
              ))}
            </div>
          </section>
          <section>
            <h2 className="text-lg font-bold">Halaman yang perlu perhatian</h2>
            {data.weakestPages.length === 0 ? (
              <p className="mt-2 text-[var(--muted)]">
                Belum ada halaman yang dinilai belum lancar.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-white">
                {data.weakestPages.map((page) => (
                  <li key={page.page}>
                    <Link
                      href={`/reader?page=${page.page}`}
                      className="flex min-h-12 items-center gap-3 px-4 py-2 hover:bg-[var(--subtle)]"
                    >
                      <span className="flex flex-1 flex-wrap items-center justify-between gap-x-4">
                        <span className="font-semibold">
                          Halaman {page.page}
                        </span>
                        <span className="text-sm text-[var(--muted)]">
                          {page.misses} dari {page.attempts} belum lancar
                          {page.hints > 0 ? `, ${page.hints} petunjuk` : ""}
                        </span>
                      </span>
                      <ChevronRight
                        aria-hidden
                        className="size-4 shrink-0 text-[var(--muted)]"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {data.hintUsage.length > 0 ? (
            <section>
              <h2 className="text-lg font-bold">Penggunaan petunjuk</h2>
              <ul className="mt-3 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-white">
                {data.hintUsage.map((item) => (
                  <li
                    key={item.type}
                    className="flex min-h-12 items-center justify-between px-4"
                  >
                    <span>{hintLabel(item.type)}</span>
                    <span className="font-semibold tabular-nums">
                      {item.count}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function FluencyBar({
  label,
  fluent,
  total
}: {
  label: string;
  fluent: number;
  total: number;
}) {
  const percent = total > 0 ? Math.round((fluent / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-medium">{label}</span>
        <span className="text-sm tabular-nums text-[var(--muted)]">
          {fluent} dari {total} soal lancar ({percent}%)
        </span>
      </div>
      <div
        aria-hidden
        className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--border)]"
      >
        <div
          className="h-full bg-[var(--primary)]"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function hintLabel(value: string) {
  if (value === "JUZ") return "Juz";
  if (value === "SURAH") return "Surah";
  if (value === "EXTEND_FRAGMENT") return "Tambah fragmen";
  return "Ayat berikutnya";
}
