"use client";

import { useRef, useState } from "react";
import { ExternalLink, FileText, RotateCcw } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorAlert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { ResultBadge } from "@/components/ui/result-badge";
import { StatRow } from "@/components/ui/stat-row";
import { PromptText } from "@/components/quran/ayah-text";
import { AnswerPanel } from "@/components/memorization/answer-panel";
import { PackageResults } from "@/components/memorization/package-results";
import { QuestionTabs } from "@/components/memorization/question-tabs";
import { apiFetch } from "@/lib/client/api";
import { formatAssessmentPerformance } from "@/lib/memorization/assessment";
import { mergeLatestHistoryPackage } from "@/lib/memorization/stqhn/history";

type Assessment = "CORRECT" | "PARTIAL" | "MISSED";
type CompetitionBranch = "HIFZH_30_JUZ_INDEPENDENT" | "TAFSIR_ARABIC";

type RevealedAyah = {
  verseKey: string;
  text: string;
  surah: string;
  juz: number;
  page: number;
};

type RevealProgress = {
  revealedAyahCount: number;
  totalAyahCount: number;
  isComplete: boolean;
  verses: RevealedAyah[];
};

type PackageQuestion = {
  id: string;
  order: number;
  fragmentText: string;
  audio: {
    videoId: string;
    startSeconds: number;
    endSeconds: number;
  };
  reveal: RevealProgress;
  assessment: Assessment | null;
  belCount: number | null;
  tuntunCount: number | null;
};

type PackageDto = {
  id: string;
  competitionDay: number;
  competitionBranch: CompetitionBranch;
  participantDisplayNo: number;
  state: "IN_PROGRESS" | "COMPLETED";
  questions: PackageQuestion[];
  activeQuestionId: string | null;
};

type HistoryItem = {
  questionId: string;
  stqhnQuestionId: string;
  questionCode: string;
  questionOrder: number;
  competitionBranch: CompetitionBranch;
  competitionDay: number;
  passageRange: string;
  assessment: Assessment;
  belCount: number;
  tuntunCount: number;
  fragmentText: string;
  revealedVerses: RevealedAyah[];
  sourceVideoUrl: string;
  assessedAt: string;
};

type HistoryPackage = {
  packageId: string;
  competitionBranch: CompetitionBranch;
  competitionDay: number;
  participantDisplayNo: number;
  latestAssessedAt: string;
  questions: HistoryItem[];
};

type HistoryPage = { items: HistoryPackage[]; nextCursor: string | null };

type Summary = {
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  missedCount: number;
};

type PendingAction = "package" | "reveal" | "reveal-all" | null;

type RevealMutation = RevealProgress & { questionId: string };

type AssessmentMutation = {
  questionId: string;
  assessment: Assessment;
  belCount: number;
  tuntunCount: number;
};

function branchLabel(branch: CompetitionBranch) {
  return branch === "HIFZH_30_JUZ_INDEPENDENT" ? "30 Juz" : "Tafsir";
}

function firstActiveIndex(pkg: PackageDto) {
  if (pkg.activeQuestionId) {
    const index = pkg.questions.findIndex(
      (item) => item.id === pkg.activeQuestionId
    );
    if (index >= 0) return index;
  }
  return 0;
}

export function StqhnApp({
  initialPackage,
  initialHistory,
  initialSummary
}: {
  initialPackage: PackageDto | null;
  initialHistory: HistoryPage;
  initialSummary: Summary;
}) {
  const [pkg, setPkg] = useState<PackageDto | null>(initialPackage);
  const [activeIndex, setActiveIndex] = useState(() =>
    initialPackage ? firstActiveIndex(initialPackage) : 0
  );
  const [history, setHistory] = useState(initialHistory);
  const [summary, setSummary] = useState(initialSummary);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [pendingAssessmentIds, setPendingAssessmentIds] = useState<Set<string>>(
    new Set()
  );
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const actionLockRef = useRef(false);
  const inFlightAssessmentsRef = useRef(new Set<string>());
  // Tracks which question the user is currently looking at, independent
  // of React re-renders, so a slow assessment response landing after the
  // user has already switched to a different question doesn't yank their
  // view back to "the next unassessed one" out from under them.
  const activeQuestionIdRef = useRef<string | null>(
    initialPackage
      ? (initialPackage.questions[firstActiveIndex(initialPackage)]?.id ?? null)
      : null
  );

  const question = pkg?.questions[activeIndex] ?? null;
  const pendingAssessmentCount = pendingAssessmentIds.size;
  const packageComplete = Boolean(
    pkg &&
    (pkg.state === "COMPLETED" ||
      pkg.questions.every((item) => item.assessment))
  );
  const questionComplete = question?.assessment !== null;
  const questionActionsBusy = pendingAction !== null;
  const canUseQuestionActions = Boolean(
    question && !questionActionsBusy && !questionComplete && !packageComplete
  );
  const canSwitchQuestion = Boolean(
    question && (question.reveal.isComplete || questionComplete)
  );

  function beginAction(action: Exclude<PendingAction, null>) {
    if (actionLockRef.current) return false;
    actionLockRef.current = true;
    setPendingAction(action);
    setError(null);
    return true;
  }

  function endAction() {
    actionLockRef.current = false;
    setPendingAction(null);
  }

  async function loadPackage() {
    if (pendingAssessmentCount > 0 || !beginAction("package")) return;
    try {
      const data = await apiFetch<PackageDto>("/api/stqhn/package");
      const nextIndex = firstActiveIndex(data);
      setPkg(data);
      setActiveIndex(nextIndex);
      activeQuestionIdRef.current = data.questions[nextIndex]?.id ?? null;
      // loadPackage is only ever called with no active package (initial
      // "Mulai latihan") or after the current one just completed ("Paket
      // berikutnya") - getOrAllocateStqhnPackage never resumes in either
      // case, so this response is always a freshly allocated package,
      // and every one of its questions is newly "attempted" server-side.
      setSummary((current) => ({
        ...current,
        attemptedCount: current.attemptedCount + data.questions.length
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat paket.");
    } finally {
      endAction();
    }
  }

  function applyRevealMutation(data: RevealMutation) {
    setPkg((current) =>
      current
        ? {
            ...current,
            questions: current.questions.map((item) =>
              item.id === data.questionId
                ? {
                    ...item,
                    reveal: {
                      revealedAyahCount: data.revealedAyahCount,
                      totalAyahCount: data.totalAyahCount,
                      isComplete: data.isComplete,
                      verses: data.verses
                    }
                  }
                : item
            )
          }
        : current
    );
  }

  async function revealNext() {
    if (!question || !canUseQuestionActions) return;
    if (!beginAction("reveal")) return;
    try {
      const data = await apiFetch<RevealMutation>("/api/memorization/reveal", {
        questionId: question.id,
        expectedRevealedCount: question.reveal.revealedAyahCount
      });
      applyRevealMutation(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal membuka ayat berikutnya."
      );
    } finally {
      endAction();
    }
  }

  async function revealAll() {
    if (!question || !canUseQuestionActions) return;
    if (!beginAction("reveal-all")) return;
    const questionId = question.id;
    try {
      const data = await apiFetch<RevealMutation>(
        "/api/memorization/reveal-all",
        { questionId }
      );
      applyRevealMutation(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal membuka seluruh ayat."
      );
    } finally {
      endAction();
    }
  }

  async function assess(belCount: number, tuntunCount: number) {
    if (!pkg || !question || inFlightAssessmentsRef.current.has(question.id))
      return;

    const assessedQuestion = question;
    const previousPackage = pkg;
    const previousIndex = activeIndex;
    // Re-selecting an already-assessed question and resubmitting is a
    // valid, server-side idempotent replay (see submitAssessment in
    // lib/memorization/service.ts) - it must not double-count locally.
    const wasAlreadyAssessed = assessedQuestion.assessment !== null;

    inFlightAssessmentsRef.current.add(assessedQuestion.id);
    setPendingAssessmentIds((current) => {
      const next = new Set(current);
      next.add(assessedQuestion.id);
      return next;
    });
    setError(null);

    try {
      const data = await apiFetch<AssessmentMutation>(
        "/api/memorization/assessment",
        { questionId: assessedQuestion.id, belCount, tuntunCount },
        { keepalive: true }
      );
      setPkg((current) => {
        if (!current) return current;
        const nextQuestions = current.questions.map((item) =>
          item.id === data.questionId
            ? {
                ...item,
                assessment: data.assessment,
                belCount: data.belCount,
                tuntunCount: data.tuntunCount
              }
            : item
        );
        const nextComplete = nextQuestions.every((item) => item.assessment);
        const nextActiveId =
          nextQuestions.find((item) => !item.assessment)?.id ?? data.questionId;
        // Only auto-advance if the user is still looking at the question
        // they just graded - if they've since switched to another
        // question in the package while this request was in flight, jump
        // straight there instead of yanking them back to "the next
        // unassessed one" out from under a request they didn't make.
        if (!nextComplete && activeQuestionIdRef.current === data.questionId) {
          const nextIndex = nextQuestions.findIndex(
            (item) => item.id === nextActiveId
          );
          if (nextIndex >= 0) {
            activeQuestionIdRef.current = nextActiveId;
            setActiveIndex(nextIndex);
          }
        }
        return {
          ...current,
          state: nextComplete ? "COMPLETED" : current.state,
          questions: nextQuestions,
          activeQuestionId: nextActiveId
        };
      });
      if (!wasAlreadyAssessed) {
        setSummary((current) => ({
          ...current,
          correctCount:
            current.correctCount + (data.assessment === "CORRECT" ? 1 : 0),
          missedCount:
            current.missedCount + (data.assessment !== "CORRECT" ? 1 : 0)
        }));
      }
      void refreshHistory();
    } catch (err) {
      setPkg(previousPackage);
      setActiveIndex(previousIndex);
      setError(
        err instanceof Error
          ? `Evaluasi belum tersimpan: ${err.message}`
          : "Evaluasi belum tersimpan. Coba lagi."
      );
    } finally {
      inFlightAssessmentsRef.current.delete(assessedQuestion.id);
      setPendingAssessmentIds((current) => {
        const next = new Set(current);
        next.delete(assessedQuestion.id);
        return next;
      });
    }
  }

  // The history is ordered by latest assessment, so the package that was
  // just graded is always the first one.
  async function refreshHistory() {
    try {
      const page = await apiFetch<HistoryPage>(
        "/api/stqhn/history?limit=1",
        undefined,
        { method: "GET" }
      );
      const [latest] = page.items;
      if (latest) {
        setHistory((current) => mergeLatestHistoryPackage(current, latest));
      }
    } catch {
      // The assessment itself is saved, so this must not undo it.
      setError(
        "Evaluasi tersimpan, tetapi riwayat belum diperbarui. Muat ulang halaman untuk melihatnya."
      );
    }
  }

  async function loadMoreHistory() {
    if (!history.nextCursor || loadingMoreHistory) return;
    setLoadingMoreHistory(true);
    try {
      const page = await apiFetch<HistoryPage>(
        `/api/stqhn/history?cursor=${encodeURIComponent(history.nextCursor)}&limit=10`,
        undefined,
        { method: "GET" }
      );
      setHistory((current) => ({
        items: [
          ...current.items,
          ...page.items.filter(
            (item) =>
              !current.items.some(
                (existing) => existing.packageId === item.packageId
              )
          )
        ],
        nextCursor: page.nextCursor
      }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat riwayat STQHN."
      );
    } finally {
      setLoadingMoreHistory(false);
    }
  }

  const packageLabel = pkg
    ? `Peserta ${pkg.participantDisplayNo}, hari ${pkg.competitionDay}, ${branchLabel(pkg.competitionBranch)}`
    : "";
  const fluentCount =
    pkg?.questions.filter((item) => item.assessment === "CORRECT").length ?? 0;

  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <PageHeader
        title="STQHN 2025"
        description="Soal asli dari Seleksi Tilawatil Qur'an dan Hadis Nasional 2025. Tiap paket milik satu peserta dan tidak berulang sebelum semuanya dicoba."
      />

      {error ? <ErrorAlert>{error}</ErrorAlert> : null}

      {!pkg || !question ? (
        <Card className="grid gap-4">
          <p>
            Satu paket berisi empat soal dari satu peserta, dipilih secara acak.
          </p>
          <Button
            onClick={loadPackage}
            disabled={pendingAction === "package"}
            className="sm:justify-self-start"
          >
            {pendingAction === "package" ? "Memuat..." : "Mulai latihan"}
          </Button>
        </Card>
      ) : packageComplete ? (
        <Card className="grid gap-4 tasmiq-panel-enter">
          <div>
            <h2 className="text-xl font-bold">Paket selesai</h2>
            <p className="mt-1 text-[var(--muted)]">
              {packageLabel}: {fluentCount} dari {pkg.questions.length} soal
              lancar.
            </p>
          </div>
          <PackageResults results={pkg.questions} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              onClick={loadPackage}
              disabled={
                pendingAction === "package" || pendingAssessmentCount > 0
              }
            >
              {pendingAction === "package" ? "Memuat..." : "Paket berikutnya"}
            </Button>
            {fluentCount < pkg.questions.length ? (
              <ButtonLink href="/evaluation" variant="secondary">
                Latih yang belum lancar
              </ButtonLink>
            ) : null}
          </div>
        </Card>
      ) : (
        <div className="grid gap-4">
          <p className="text-sm font-medium text-[var(--muted)]">
            {packageLabel}
          </p>
          <QuestionTabs
            questions={pkg.questions}
            activeIndex={activeIndex}
            busy={questionActionsBusy}
            canSwitch={canSwitchQuestion}
            onSelect={(index) => {
              activeQuestionIdRef.current = pkg.questions[index]?.id ?? null;
              setActiveIndex(index);
            }}
          />
          <QuestionPanel
            key={question.id}
            question={question}
            pendingAction={pendingAction}
            canUseQuestionActions={canUseQuestionActions}
            pendingAssessment={pendingAssessmentIds.has(question.id)}
            onRevealNext={revealNext}
            onRevealAll={revealAll}
            onAssess={assess}
          />
        </div>
      )}

      <section className="grid gap-4 border-t border-[var(--border)] pt-6">
        <h2 className="text-lg font-bold">Riwayat STQHN 2025</h2>
        <StatRow
          items={[
            {
              label: "Sudah dicoba",
              value: `${summary.attemptedCount}/${summary.totalQuestions}`
            },
            { label: "Lancar", value: summary.correctCount },
            { label: "Belum lancar", value: summary.missedCount }
          ]}
        />
        {history.items.length === 0 ? (
          <p className="text-[var(--muted)]">
            Belum ada soal yang dinilai. Hasil latihan akan muncul di sini.
          </p>
        ) : (
          history.items.map((historyPackage) => (
            <Card key={historyPackage.packageId} className="p-0 md:p-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-[var(--border)] px-4 py-3">
                <h3 className="font-semibold">
                  Peserta {historyPackage.participantDisplayNo}, hari{" "}
                  {historyPackage.competitionDay},{" "}
                  {branchLabel(historyPackage.competitionBranch)}
                </h3>
                <p className="text-sm text-[var(--muted)]">
                  {historyPackage.questions.length}/4 soal dinilai
                </p>
              </div>
              <ul className="divide-y divide-[var(--border)]">
                {historyPackage.questions.map((item) => (
                  <li key={item.questionId} className="px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">
                        Soal {item.questionOrder}
                      </span>
                      <ResultBadge assessment={item.assessment} />
                      {item.assessment !== "CORRECT" ? (
                        <span className="text-xs text-[var(--muted)]">
                          {formatAssessmentPerformance(
                            item.belCount,
                            item.tuntunCount
                          )}
                        </span>
                      ) : null}
                    </div>
                    <p
                      className="quran-text mt-1 text-right text-2xl"
                      translate="no"
                      lang="ar"
                      dir="rtl"
                    >
                      {item.fragmentText}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 text-xs text-[var(--muted)]">
                      <span>
                        {item.passageRange} ({item.questionCode}), dinilai{" "}
                        {new Date(item.assessedAt).toLocaleString("id-ID", {
                          dateStyle: "medium",
                          timeStyle: "short"
                        })}
                      </span>
                      <a
                        href={item.sourceVideoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-1 font-semibold text-[var(--primary)] hover:underline"
                      >
                        Lihat video sumber
                        <ExternalLink aria-hidden className="size-3.5" />
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))
        )}
        {history.nextCursor ? (
          <Button
            variant="secondary"
            className="justify-self-start"
            disabled={loadingMoreHistory}
            onClick={loadMoreHistory}
          >
            {loadingMoreHistory ? "Memuat..." : "Muat lebih banyak"}
          </Button>
        ) : null}
      </section>
    </div>
  );
}

function QuestionPanel({
  question,
  pendingAction,
  canUseQuestionActions,
  pendingAssessment,
  onRevealNext,
  onRevealAll,
  onAssess
}: {
  question: PackageQuestion;
  pendingAction: PendingAction;
  canUseQuestionActions: boolean;
  pendingAssessment: boolean;
  onRevealNext: () => void;
  onRevealAll: () => void;
  onAssess: (belCount: number, tuntunCount: number) => void;
}) {
  const [audioReplayKey, setAudioReplayKey] = useState(0);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const barButtonClass =
    "flex min-h-11 flex-1 items-center justify-center gap-2 px-3 text-sm font-semibold text-[#e2f0ea] transition-colors hover:bg-white/10 focus-visible:-outline-offset-3 disabled:cursor-not-allowed disabled:opacity-55";

  return (
    <div className="grid gap-4 tasmiq-panel-enter">
      <section className="overflow-hidden rounded-lg bg-[#123f32] text-white">
        <iframe
          key={`${question.id}-${audioReplayKey}`}
          className="aspect-video min-h-[200px] w-full bg-black"
          src={youtubeEmbedUrl(question.audio)}
          title={`Rekaman soal STQHN nomor ${question.order}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
        <p className="px-4 py-3 text-sm text-[#c5ded4]">
          Putar rekaman soal, lalu lanjutkan bacaannya dari hafalan.
        </p>
        <div className="flex divide-x divide-white/15 border-t border-white/15">
          <button
            type="button"
            className={barButtonClass}
            onClick={() => setShowTextFallback((current) => !current)}
            aria-expanded={showTextFallback}
          >
            <FileText aria-hidden className="size-4" />
            {showTextFallback ? "Sembunyikan teks" : "Lihat teks soal"}
          </button>
          <button
            type="button"
            className={barButtonClass}
            onClick={() => setAudioReplayKey((current) => current + 1)}
            disabled={question.assessment !== null}
          >
            <RotateCcw aria-hidden className="size-4" /> Putar ulang
          </button>
        </div>
      </section>
      {showTextFallback ? (
        <div className="mushaf-sheet tasmiq-panel-enter">
          <PromptText text={question.fragmentText} />
        </div>
      ) : null}
      {question.assessment ? (
        <p className="flex items-center gap-2 text-sm">
          Sudah dinilai <ResultBadge assessment={question.assessment} />
        </p>
      ) : null}
      <AnswerPanel
        reveal={question.reveal}
        pending={
          pendingAction === "reveal" || pendingAction === "reveal-all"
            ? pendingAction
            : null
        }
        disabled={!canUseQuestionActions}
        assessed={question.assessment !== null}
        assessPending={pendingAssessment}
        onRevealNext={onRevealNext}
        onRevealAll={onRevealAll}
        onAssess={onAssess}
      />
    </div>
  );
}

function youtubeEmbedUrl(audio: PackageQuestion["audio"]): string {
  const params = new URLSearchParams({
    start: String(Math.max(0, Math.floor(audio.startSeconds))),
    end: String(Math.max(1, Math.ceil(audio.endSeconds))),
    playsinline: "1",
    rel: "0"
  });
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(audio.videoId)}?${params.toString()}`;
}
