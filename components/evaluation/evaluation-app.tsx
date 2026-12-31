"use client";

import { useEffect, useRef, useState } from "react";
import { Shuffle, X } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorAlert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { ResultBadge } from "@/components/ui/result-badge";
import { StatRow } from "@/components/ui/stat-row";
import { PromptText } from "@/components/quran/ayah-text";
import { AnswerPanel } from "@/components/memorization/answer-panel";
import { apiFetch } from "@/lib/client/api";
import { formatAssessmentPerformance } from "@/lib/memorization/assessment";

type Assessment = "CORRECT" | "PARTIAL" | "MISSED";

type BankItem = {
  questionId: string;
  fragmentText: string;
  lastResult: Assessment;
  lastAttemptAt: string | null;
};

type BankPage = {
  items: BankItem[];
  nextCursor: string | null;
  totalCount: number;
};

type RevealedAyah = {
  verseKey: string;
  text: string;
  surah: string;
  juz: number;
  page: number;
};

type SessionDto = {
  questionId: string;
  fragmentText: string;
  revealedAyahCount: number;
  totalAyahCount: number;
  isComplete: boolean;
  verses: RevealedAyah[];
};

type AttemptDto = {
  id: string;
  questionId: string;
  result: Assessment;
  belCount: number;
  tuntunCount: number;
  createdAt: string;
};

type HistoryItem = AttemptDto & { fragmentText: string };

type HistoryPage = {
  items: HistoryItem[];
  nextCursor: string | null;
};

type Summary = {
  totalAttempts: number;
  totalBelCount: number;
  totalTuntunCount: number;
  resultCounts: Record<Assessment, number>;
};

type JustSaved = { result: Assessment; belCount: number; tuntunCount: number };

export function EvaluationApp({
  initialBank,
  initialHistory,
  initialSummary
}: {
  initialBank: BankPage;
  initialHistory: HistoryPage;
  initialSummary: Summary;
}) {
  const [bank, setBank] = useState(initialBank);
  const [history, setHistory] = useState(initialHistory);
  const [summary, setSummary] = useState(initialSummary);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [session, setSession] = useState<SessionDto | null>(null);
  const [justSaved, setJustSaved] = useState<JustSaved | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [randomPending, setRandomPending] = useState(false);
  const [revealPending, setRevealPending] = useState(false);
  const [revealAllPending, setRevealAllPending] = useState(false);
  const [submitPending, setSubmitPending] = useState(false);
  const [loadingMoreBank, setLoadingMoreBank] = useState(false);
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const submitLockRef = useRef(false);
  const revealLockRef = useRef(false);
  const revealAllLockRef = useRef(false);
  const randomLockRef = useRef(false);
  const attemptKeyRef = useRef<string>(crypto.randomUUID());
  const activeQuestionIdRef = useRef<string | null>(null);
  const sessionFocusRef = useRef<HTMLDivElement>(null);
  const focusQuestionIdRef = useRef<string | null>(null);

  // Saving replaces a long answer with a short result, which can leave the
  // page scrolled past it.
  useEffect(() => {
    if (!justSaved) return;
    sessionFocusRef.current?.scrollIntoView({ block: "nearest" });
    sessionFocusRef.current?.focus({ preventScroll: true });
  }, [justSaved]);

  useEffect(() => {
    if (
      sessionLoading ||
      !session ||
      focusQuestionIdRef.current !== session.questionId
    ) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      const target = sessionFocusRef.current;
      if (!target) return;
      focusQuestionIdRef.current = null;
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      target.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start"
      });
      target.focus({ preventScroll: true });
    });

    return () => cancelAnimationFrame(frame);
  }, [session, sessionLoading]);

  async function selectQuestion(item: BankItem) {
    activeQuestionIdRef.current = item.questionId;
    revealLockRef.current = false;
    revealAllLockRef.current = false;
    submitLockRef.current = false;
    setRevealPending(false);
    setRevealAllPending(false);
    setSubmitPending(false);
    setSelectedId(item.questionId);
    setSession(null);
    setJustSaved(null);
    setListError(null);
    setSessionError(null);
    attemptKeyRef.current = crypto.randomUUID();
    setSessionLoading(true);
    try {
      const data = await apiFetch<SessionDto>("/api/evaluation/session", {
        questionId: item.questionId
      });
      if (activeQuestionIdRef.current !== item.questionId) return;
      setSession(data);
    } catch (err) {
      if (activeQuestionIdRef.current !== item.questionId) return;
      if (focusQuestionIdRef.current === item.questionId) {
        focusQuestionIdRef.current = null;
      }
      setListError(
        err instanceof Error ? err.message : "Gagal memuat sesi latihan."
      );
      setSelectedId(null);
    } finally {
      if (activeQuestionIdRef.current === item.questionId) {
        setSessionLoading(false);
      }
    }
  }

  async function selectRandomQuestion() {
    if (randomLockRef.current || sessionLoading || bank.totalCount === 0)
      return;
    randomLockRef.current = true;
    setRandomPending(true);
    setListError(null);
    try {
      const exclude = activeQuestionIdRef.current
        ? `?exclude=${encodeURIComponent(activeQuestionIdRef.current)}`
        : "";
      const item = await apiFetch<BankItem | null>(
        `/api/evaluation/random${exclude}`,
        undefined,
        { method: "GET" }
      );
      if (!item) {
        setListError("Belum ada soal yang dapat diacak di Bank Evaluasi.");
        return;
      }
      // Keep a randomly selected question visible in the bank even when it
      // came from a later cursor page, without disturbing pagination.
      setBank((current) =>
        current.items.some(
          (existing) => existing.questionId === item.questionId
        )
          ? current
          : { ...current, items: [item, ...current.items] }
      );
      focusQuestionIdRef.current = item.questionId;
      await selectQuestion(item);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Gagal mengacak soal evaluasi."
      );
    } finally {
      randomLockRef.current = false;
      setRandomPending(false);
    }
  }

  async function revealNext() {
    if (!session || revealLockRef.current || session.isComplete) return;
    const questionId = session.questionId;
    revealLockRef.current = true;
    setRevealPending(true);
    setSessionError(null);
    try {
      const data = await apiFetch<SessionDto>("/api/evaluation/reveal", {
        questionId,
        expectedRevealedCount: session.revealedAyahCount
      });
      if (activeQuestionIdRef.current !== questionId) return;
      setSession(data);
    } catch (err) {
      if (activeQuestionIdRef.current !== questionId) return;
      setSessionError(
        err instanceof Error ? err.message : "Gagal membuka ayat berikutnya."
      );
    } finally {
      revealLockRef.current = false;
      if (activeQuestionIdRef.current === questionId) setRevealPending(false);
    }
  }

  async function revealAll() {
    if (!session || revealAllLockRef.current || session.isComplete) return;
    const questionId = session.questionId;
    revealAllLockRef.current = true;
    setRevealAllPending(true);
    setSessionError(null);
    try {
      const data = await apiFetch<SessionDto>("/api/evaluation/reveal-all", {
        questionId
      });
      if (activeQuestionIdRef.current !== questionId) return;
      setSession(data);
    } catch (err) {
      if (activeQuestionIdRef.current !== questionId) return;
      setSessionError(
        err instanceof Error ? err.message : "Gagal membuka seluruh ayat."
      );
    } finally {
      revealAllLockRef.current = false;
      if (activeQuestionIdRef.current === questionId) {
        setRevealAllPending(false);
      }
    }
  }

  async function submitAttempt(belCount: number, tuntunCount: number) {
    if (!session || !session.isComplete || submitLockRef.current) return;
    const questionId = session.questionId;
    const fragmentText = session.fragmentText;
    submitLockRef.current = true;
    setSubmitPending(true);
    setSessionError(null);
    try {
      const attempt = await apiFetch<AttemptDto>("/api/evaluation/attempt", {
        questionId,
        belCount,
        tuntunCount,
        clientRequestId: attemptKeyRef.current
      });
      const alreadyRecorded = history.items.some(
        (item) => item.id === attempt.id
      );
      if (!alreadyRecorded) {
        setHistory((current) => ({
          items: [{ ...attempt, fragmentText }, ...current.items],
          nextCursor: current.nextCursor
        }));
        setSummary((current) => ({
          totalAttempts: current.totalAttempts + 1,
          totalBelCount: current.totalBelCount + attempt.belCount,
          totalTuntunCount: current.totalTuntunCount + attempt.tuntunCount,
          resultCounts: {
            ...current.resultCounts,
            [attempt.result]: current.resultCounts[attempt.result] + 1
          }
        }));
        setBank((current) =>
          attempt.result === "CORRECT"
            ? {
                ...current,
                items: current.items.filter(
                  (item) => item.questionId !== questionId
                ),
                totalCount: Math.max(0, current.totalCount - 1)
              }
            : {
                ...current,
                items: current.items.map((item) =>
                  item.questionId === questionId
                    ? { ...item, lastAttemptAt: attempt.createdAt }
                    : item
                )
              }
        );
      }
      if (activeQuestionIdRef.current === questionId) {
        setJustSaved({
          result: attempt.result,
          belCount: attempt.belCount,
          tuntunCount: attempt.tuntunCount
        });
      }
    } catch (err) {
      if (activeQuestionIdRef.current === questionId) {
        setSessionError(
          err instanceof Error
            ? err.message
            : "Gagal menyimpan percobaan evaluasi."
        );
      }
    } finally {
      submitLockRef.current = false;
      if (activeQuestionIdRef.current === questionId) setSubmitPending(false);
    }
  }

  async function loadMoreBank() {
    if (!bank.nextCursor || loadingMoreBank) return;
    setListError(null);
    setLoadingMoreBank(true);
    try {
      const page = await apiFetch<BankPage>(
        `/api/evaluation/bank?cursor=${encodeURIComponent(bank.nextCursor)}&limit=20`,
        undefined,
        { method: "GET" }
      );
      setBank((current) => ({
        items: [
          ...current.items,
          ...page.items.filter(
            (item) =>
              !current.items.some(
                (existing) => existing.questionId === item.questionId
              )
          )
        ],
        nextCursor: page.nextCursor,
        totalCount: page.totalCount
      }));
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Gagal memuat bank soal."
      );
    } finally {
      setLoadingMoreBank(false);
    }
  }

  async function loadMoreHistory() {
    if (!history.nextCursor || loadingMoreHistory) return;
    setListError(null);
    setLoadingMoreHistory(true);
    try {
      const page = await apiFetch<HistoryPage>(
        `/api/evaluation/history?cursor=${encodeURIComponent(history.nextCursor)}&limit=20`,
        undefined,
        { method: "GET" }
      );
      setHistory((current) => ({
        items: [...current.items, ...page.items],
        nextCursor: page.nextCursor
      }));
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Gagal memuat riwayat."
      );
    } finally {
      setLoadingMoreHistory(false);
    }
  }

  function closeSession() {
    activeQuestionIdRef.current = null;
    setSelectedId(null);
    setSession(null);
    setJustSaved(null);
    setSessionLoading(false);
    setSessionError(null);
  }

  // A question that is still not fluent stays in the bank, so it does not
  // count as a next one.
  const hasNextQuestion =
    bank.totalCount > (justSaved?.result === "CORRECT" ? 0 : 1);

  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <PageHeader
        title="Latihan Evaluasi"
        description="Latih ulang soal yang belum lancar. Siklus latihan utama tidak berubah."
        action={
          <Button
            onClick={selectRandomQuestion}
            disabled={randomPending || sessionLoading || bank.totalCount === 0}
          >
            <Shuffle aria-hidden className="size-4" />
            {randomPending ? "Mengacak..." : "Acak soal"}
          </Button>
        }
      />

      {listError ? <ErrorAlert>{listError}</ErrorAlert> : null}

      {/* Above the bank: with a full bank the session used to open dozens
          of rows below the question that was tapped. */}
      {selectedId && (sessionLoading || session) ? (
        <div
          ref={sessionFocusRef}
          tabIndex={-1}
          role="region"
          aria-labelledby="evaluation-question-heading"
          className="scroll-mt-20 outline-none"
        >
          <Card className="grid gap-4 border-[var(--sheet-rule)] tasmiq-panel-enter">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="evaluation-question-heading" className="font-bold">
                  Lanjutkan dari hafalan
                </h2>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Baca sampai selesai, buka ayatnya untuk memeriksa, lalu catat
                  hasilnya.
                </p>
              </div>
              <Button
                variant="ghost"
                aria-label="Tutup soal"
                className="-mr-2 -mt-2 w-11 shrink-0 px-0"
                disabled={submitPending}
                onClick={closeSession}
              >
                <X aria-hidden className="size-5" />
              </Button>
            </div>
            {sessionError ? <ErrorAlert>{sessionError}</ErrorAlert> : null}
            {sessionLoading || !session ? (
              <p className="text-sm text-[var(--muted)]">Memuat sesi...</p>
            ) : justSaved ? (
              <div className="grid gap-4">
                <p
                  role="status"
                  className="flex flex-wrap items-center gap-2 rounded-md bg-[var(--subtle)] p-4 text-sm"
                >
                  Tersimpan <ResultBadge assessment={justSaved.result} />
                  <span className="text-[var(--muted)]">
                    bel {justSaved.belCount}, tuntun {justSaved.tuntunCount}
                  </span>
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  {hasNextQuestion ? (
                    <Button
                      onClick={selectRandomQuestion}
                      disabled={randomPending}
                    >
                      {randomPending ? "Memuat..." : "Soal berikutnya"}
                    </Button>
                  ) : null}
                  <Button variant="secondary" onClick={closeSession}>
                    Selesai
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="mushaf-sheet">
                  <PromptText text={session.fragmentText} />
                </div>
                <AnswerPanel
                  key={session.questionId}
                  reveal={session}
                  pending={
                    revealPending
                      ? "reveal"
                      : revealAllPending
                        ? "reveal-all"
                        : null
                  }
                  disabled={revealPending || revealAllPending}
                  assessed={false}
                  assessPending={submitPending}
                  onRevealNext={revealNext}
                  onRevealAll={revealAll}
                  onAssess={submitAttempt}
                />
              </>
            )}
          </Card>
        </div>
      ) : null}

      <section className="grid gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-bold">Bank Evaluasi</h2>
          <p className="text-sm text-[var(--muted)]">{bank.totalCount} soal</p>
        </div>
        {bank.totalCount === 0 ? (
          <Card>
            <p className="text-[var(--muted)]">
              Belum ada soal yang perlu dilatih ulang. Soal akan muncul di sini
              setelah dinilai &quot;Belum Lancar&quot; pada latihan.
            </p>
            <ButtonLink
              href="/memorization"
              variant="secondary"
              className="mt-4"
            >
              Buka latihan
            </ButtonLink>
          </Card>
        ) : bank.items.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            Masih ada {bank.totalCount} soal evaluasi. Tekan &quot;Acak
            soal&quot; atau muat halaman berikutnya untuk melanjutkan.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-lg border border-[var(--border)] bg-white">
            {bank.items.map((item) => (
              <button
                key={item.questionId}
                type="button"
                onClick={() => {
                  if (sessionLoading) return;
                  focusQuestionIdRef.current = item.questionId;
                  selectQuestion(item);
                }}
                aria-disabled={sessionLoading || undefined}
                aria-label={`Latih soal belum lancar: ${item.fragmentText}`}
                className={`block w-full px-4 py-2 transition-colors focus-visible:-outline-offset-3 ${sessionLoading ? "pointer-events-none opacity-70" : ""} ${item.questionId === selectedId ? "bg-[var(--primary-soft)]" : "hover:bg-[var(--subtle)]"}`}
              >
                <span
                  className="quran-text block text-right text-2xl"
                  translate="no"
                  lang="ar"
                  dir="rtl"
                >
                  {item.fragmentText}
                </span>
                <span className="block text-left text-xs text-[var(--muted)]">
                  {item.lastAttemptAt
                    ? `Terakhir dicoba ${new Date(item.lastAttemptAt).toLocaleDateString("id-ID", { dateStyle: "medium" })}`
                    : "Belum dilatih ulang"}
                </span>
              </button>
            ))}
          </div>
        )}
        {bank.totalCount > 0 && bank.nextCursor ? (
          <Button
            variant="secondary"
            className="justify-self-start"
            disabled={loadingMoreBank}
            onClick={loadMoreBank}
          >
            {loadingMoreBank ? "Memuat..." : "Muat lebih banyak"}
          </Button>
        ) : null}
      </section>

      <section className="grid gap-4 border-t border-[var(--border)] pt-6">
        <h2 className="text-lg font-bold">Riwayat Evaluasi</h2>
        {history.items.length === 0 ? (
          <p className="text-[var(--muted)]">Belum ada percobaan evaluasi.</p>
        ) : (
          <>
            <StatRow
              items={[
                { label: "Percobaan", value: summary.totalAttempts },
                { label: "Lancar", value: summary.resultCounts.CORRECT },
                { label: "Total bel", value: summary.totalBelCount },
                { label: "Total tuntun", value: summary.totalTuntunCount }
              ]}
            />
            <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-white">
              {history.items.map((attempt) => (
                <li key={attempt.id} className="px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <ResultBadge assessment={attempt.result} />
                    {attempt.result !== "CORRECT" ? (
                      <span className="text-xs text-[var(--muted)]">
                        {formatAssessmentPerformance(
                          attempt.belCount,
                          attempt.tuntunCount
                        )}
                      </span>
                    ) : null}
                    <span className="ml-auto text-xs text-[var(--muted)]">
                      {new Date(attempt.createdAt).toLocaleString("id-ID", {
                        dateStyle: "medium",
                        timeStyle: "short"
                      })}
                    </span>
                  </div>
                  <p
                    className="quran-text mt-1 text-right text-2xl"
                    translate="no"
                    lang="ar"
                    dir="rtl"
                  >
                    {attempt.fragmentText}
                  </p>
                </li>
              ))}
            </ul>
          </>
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
