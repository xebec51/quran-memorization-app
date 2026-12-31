import type { Metadata } from "next";
import { ChevronDown } from "lucide-react";
import { AyahFlow, PromptText } from "@/components/quran/ayah-text";
import { ButtonLink } from "@/components/ui/button";
import { ProgressHeader } from "@/components/progress/progress-header";
import { ResultBadge } from "@/components/ui/result-badge";
import { SignInPrompt } from "@/components/auth/sign-in-prompt";
import { getCurrentUser } from "@/lib/auth/session";
import { getPackageHistory } from "@/lib/memorization/history/service";
import { Card } from "@/components/ui/card";
import { formatAssessmentPerformance } from "@/lib/memorization/assessment";

export const metadata: Metadata = { title: "Riwayat Latihan" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export default async function HistoryPage({
  searchParams
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <SignInPrompt
        title="Riwayat Latihan"
        description="Masuk untuk melihat paket yang sudah Anda kerjakan."
      />
    );
  }

  const { cursor } = await searchParams;
  const history = await getPackageHistory(user.id, cursor ?? null, PAGE_SIZE);

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <ProgressHeader
        view="history"
        description="Buka satu soal untuk melihat kembali ayatnya."
      />
      {history.items.length === 0 ? (
        <Card>
          <p className="text-[var(--muted)]">
            Belum ada riwayat. Paket yang Anda kerjakan akan tercatat di sini.
          </p>
          <ButtonLink href="/memorization" className="mt-4">
            Buka latihan
          </ButtonLink>
        </Card>
      ) : null}
      {history.items.map((pkg) => (
        <Card key={pkg.id} className="p-0 md:p-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-[var(--border)] px-4 py-3">
            <h2 className="font-bold">
              {pkg.scopeLabel}, Siklus {pkg.cycleNumber}, Paket{" "}
              {pkg.packageNumber}
            </h2>
            <span className="text-sm text-[var(--muted)]">
              {pkg.state === "COMPLETED" ? "Selesai" : "Berjalan"}
            </span>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {pkg.questions.map((question) => (
              <details key={question.id} className="group">
                <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm hover:bg-[var(--subtle)] focus-visible:-outline-offset-3 [&::-webkit-details-marker]:hidden">
                  <span className="font-semibold">Soal {question.order}:</span>
                  {question.assessment ? (
                    <ResultBadge assessment={question.assessment} />
                  ) : (
                    <span className="text-[var(--muted)]">Belum dinilai</span>
                  )}
                  <span className="text-xs text-[var(--muted)]">
                    {[
                      question.assessment && question.assessment !== "CORRECT"
                        ? formatAssessmentPerformance(
                            question.belCount,
                            question.tuntunCount
                          )
                        : null,
                      question.hints > 0 ? `${question.hints} petunjuk` : null
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                  <ChevronDown
                    aria-hidden
                    className="ml-auto size-4 text-[var(--muted)] transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="grid gap-4 px-4 pb-5 pt-2">
                  {question.fragmentText ? (
                    <>
                      <div>
                        <p className="text-sm text-[var(--muted)]">Soal:</p>
                        <PromptText
                          text={question.fragmentText}
                          className="text-2xl md:text-3xl"
                        />
                      </div>
                      {question.revealedVerses?.length ? (
                        <div className="grid gap-2">
                          <p className="text-sm text-[var(--muted)]">
                            Jawaban ({question.revealedVerses.length} ayat):{" "}
                            {question.revealedVerses[0].surah}, halaman{" "}
                            {question.revealedVerses[0].page}
                          </p>
                          <div className="mushaf-sheet">
                            <AyahFlow
                              verses={question.revealedVerses}
                              className="text-2xl md:text-3xl"
                            />
                          </div>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <p className="text-sm text-[var(--muted)]">
                      Ayatnya bisa dibuka di sini setelah soal dinilai.
                    </p>
                  )}
                </div>
              </details>
            ))}
          </div>
        </Card>
      ))}
      {history.nextCursor ? (
        // This is a plain server-rendered navigation (no client JS), so it
        // replaces the list rather than appending to it - "Halaman
        // berikutnya" describes that correctly. Do not relabel this
        // "Muat lebih banyak" (load more): that label belongs to an
        // appending list, like components/evaluation/evaluation-app.tsx's
        // loadMoreHistory, which this page deliberately is not.
        <ButtonLink
          href={`/progress/history?cursor=${encodeURIComponent(history.nextCursor)}`}
          variant="secondary"
          className="justify-self-start"
        >
          Halaman berikutnya
        </ButtonLink>
      ) : null}
    </div>
  );
}
