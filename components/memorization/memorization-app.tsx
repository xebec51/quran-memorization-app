"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, FileText, Play, RotateCcw, Square } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorAlert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { ResultBadge } from "@/components/ui/result-badge";
import { PromptText } from "@/components/quran/ayah-text";
import { apiFetch } from "@/lib/client/api";
import {
  assessmentClassificationLabel,
  deriveAssessment
} from "@/lib/memorization/assessment";
import { AnswerPanel } from "./answer-panel";
import { QuestionTabs } from "./question-tabs";

type Assessment = "CORRECT" | "PARTIAL" | "MISSED";
type MemorizationScope = "THIRTY_JUZ" | "TWENTY_JUZ" | "TEN_JUZ";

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

type Question = {
  id: string;
  order: number;
  totalQuestions: number;
  fragmentText: string;
  reveal: RevealProgress;
  assessment: Assessment | null;
};

type PromptAudioClip = {
  questionId: string;
  reciterName: string;
  audioUrl: string;
  startMs: number;
  endMs: number;
  format: string;
};

type PackageDto = {
  id: string;
  packageNumber: number;
  state: string;
  cycle: {
    cycleNumber: number;
    scope: MemorizationScope;
    state: string;
    pagesTested: number;
    targetPages: number;
  };
  questions: Question[];
  activeQuestionId: string | null;
};

type PendingAction = "package" | "reveal" | "reveal-all" | null;

type RevealMutation = RevealProgress & { questionId: string };

type AssessmentMutation = {
  questionId: string;
  assessment: Assessment;
  belCount: number;
  tuntunCount: number;
  packageCompleted: boolean;
};

type PendingAssessment = {
  assessment: Assessment;
  belCount: number;
  tuntunCount: number;
};

const scopeOptions = [
  {
    value: "THIRTY_JUZ",
    label: "30 Juz",
    description: "Juz 1-30",
    distribution: "Satu soal dari tiap 10 juz, ditambah satu soal acak"
  },
  {
    value: "TWENTY_JUZ",
    label: "20 Juz",
    description: "Juz 1-20",
    distribution: "Dua soal dari Juz 1-10 dan dua dari Juz 11-20"
  },
  {
    value: "TEN_JUZ",
    label: "10 Juz",
    description: "Juz 1-10",
    distribution: "Satu soal dari tiap seperempat bagian"
  }
] as const satisfies readonly {
  value: MemorizationScope;
  label: string;
  description: string;
  distribution: string;
}[];

function firstActiveIndex(pkg: PackageDto) {
  if (pkg.activeQuestionId) {
    const index = pkg.questions.findIndex(
      (item) => item.id === pkg.activeQuestionId
    );
    if (index >= 0) return index;
  }
  return 0;
}

export function MemorizationApp({
  initialPackage = null
}: {
  initialPackage?: PackageDto | null;
}) {
  const [pkg, setPkg] = useState<PackageDto | null>(initialPackage);
  const [selectedScope, setSelectedScope] = useState<MemorizationScope>(
    initialPackage?.cycle.scope ?? "THIRTY_JUZ"
  );
  const [activeIndex, setActiveIndex] = useState(() =>
    initialPackage ? firstActiveIndex(initialPackage) : 0
  );
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [pendingAssessments, setPendingAssessments] = useState<
    Record<string, PendingAssessment>
  >({});
  const [error, setError] = useState<string | null>(null);
  const actionLockRef = useRef(false);
  const inFlightAssessmentsRef = useRef(new Set<string>());
  const revealAnnounceRef = useRef<HTMLDivElement>(null);

  const question = pkg?.questions[activeIndex] ?? null;
  const pendingAssessmentCount = Object.keys(pendingAssessments).length;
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
  // The active question must be fully revealed (or already assessed)
  // before the user can navigate away to a different question in the
  // package - grading, switching questions, and advancing are all gated
  // on reveal completeness, enforced here and again server-side in
  // submitAssessment.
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
    await loadPackageForScope(selectedScope);
  }

  async function loadPackageForScope(
    scope: MemorizationScope,
    resetScopeOnError?: MemorizationScope
  ) {
    if (pendingAssessmentCount > 0 || !beginAction("package")) return;
    try {
      const data = await apiFetch<PackageDto>(
        "/api/memorization/next-package",
        {
          scope
        }
      );
      setPkg(data);
      setSelectedScope(data.cycle.scope);
      setActiveIndex(firstActiveIndex(data));
    } catch (err) {
      if (resetScopeOnError) setSelectedScope(resetScopeOnError);
      setError(err instanceof Error ? err.message : "Gagal memuat paket.");
    } finally {
      endAction();
    }
  }

  async function switchScope(scope: MemorizationScope) {
    if (scope === pkg?.cycle.scope) {
      setSelectedScope(scope);
      return;
    }
    const previousScope = pkg?.cycle.scope;
    setSelectedScope(scope);
    await loadPackageForScope(scope, previousScope);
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
    const expectedRevealedCount = question.reveal.revealedAyahCount;
    try {
      const data = await apiFetch<RevealMutation>("/api/memorization/reveal", {
        questionId: question.id,
        expectedRevealedCount
      });
      applyRevealMutation(data);
      if (revealAnnounceRef.current) {
        const last = data.verses[data.verses.length - 1];
        revealAnnounceRef.current.textContent = last
          ? `Ayat ${data.revealedAyahCount} dari ${data.totalAyahCount} terbuka: ${last.verseKey}`
          : "";
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal membuka ayat berikutnya."
      );
    } finally {
      endAction();
    }
  }

  /**
   * "Soal selesai dijawab" - lets a user who already answered from memory
   * (on paper, out loud, in their head) skip clicking through one ayah at
   * a time. This does NOT bypass the reveal-completion gate on grading -
   * it calls /api/memorization/reveal-all, which reveals every remaining
   * ayah in one server round trip instead of looping the single-ayah
   * reveal endpoint N times (previously the real source of the long wait
   * on questions spanning many ayat - N sequential network round trips,
   * not server-side slowness). The answer still only ever arrives after
   * this explicit request, exactly as a single reveal click only sends
   * the next ayah after being clicked; only how many ayat one authorized
   * request returns changed, not any access without a request. The
   * server-side requirement that grading only follows a fully-revealed
   * question (submitAssessment's revealIncompleteError) is untouched.
   */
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
      if (revealAnnounceRef.current) {
        revealAnnounceRef.current.textContent = `Seluruh ${data.totalAyahCount} ayat telah terbuka.`;
      }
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
    const assessment = deriveAssessment(belCount, tuntunCount);
    const previousPackage = pkg;
    const previousIndex = activeIndex;
    const nextQuestions = pkg.questions.map((item) =>
      item.id === assessedQuestion.id ? { ...item, assessment } : item
    );
    const nextPackageCompleted = nextQuestions.every((item) => item.assessment);
    const nextActiveId =
      nextQuestions.find((item) => !item.assessment)?.id ?? assessedQuestion.id;

    inFlightAssessmentsRef.current.add(assessedQuestion.id);
    setPendingAssessments((current) => ({
      ...current,
      [assessedQuestion.id]: { assessment, belCount, tuntunCount }
    }));
    setError(null);
    setPkg({
      ...pkg,
      state: nextPackageCompleted ? "COMPLETED" : pkg.state,
      questions: nextQuestions,
      activeQuestionId: nextActiveId
    });
    if (!nextPackageCompleted) {
      const nextIndex = nextQuestions.findIndex(
        (item) => item.id === nextActiveId
      );
      if (nextIndex >= 0) setActiveIndex(nextIndex);
    }

    try {
      const data = await apiFetch<AssessmentMutation>(
        "/api/memorization/assessment",
        {
          questionId: assessedQuestion.id,
          belCount,
          tuntunCount
        },
        { keepalive: true }
      );
      setPkg((current) =>
        current
          ? {
              ...current,
              state: data.packageCompleted ? "COMPLETED" : current.state,
              questions: current.questions.map((item) =>
                item.id === data.questionId
                  ? { ...item, assessment: data.assessment }
                  : item
              )
            }
          : current
      );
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
      setPendingAssessments((current) => {
        const rest = { ...current };
        delete rest[assessedQuestion.id];
        return rest;
      });
    }
  }

  if (!pkg || !question) {
    return (
      <div className="mx-auto grid max-w-2xl gap-6">
        <PageHeader
          title="Latihan hafalan"
          description="Empat soal per paket. Dengarkan potongan ayat, lanjutkan dari hafalan, lalu nilai sendiri."
        />
        <ScopePicker
          value={selectedScope}
          disabled={pendingAction !== null}
          onChange={setSelectedScope}
        />
        {error ? <ErrorAlert>{error}</ErrorAlert> : null}
        <div className="grid gap-3">
          <Button
            className="min-h-12 w-full text-base"
            onClick={loadPackage}
            disabled={pendingAction === "package"}
          >
            {pendingAction === "package" ? "Menyiapkan..." : "Mulai latihan"}
          </Button>
          <p className="text-center text-sm text-[var(--muted)]">
            Setiap halaman muncul satu kali sebelum siklus berulang.
          </p>
        </div>
      </div>
    );
  }

  const header = (
    <MemorizationHeader
      pkg={pkg}
      saving={pendingAssessmentCount > 0}
      loadingScope={pendingAction === "package" ? selectedScope : null}
      disabled={pendingAction !== null || pendingAssessmentCount > 0}
      onScopeChange={switchScope}
    />
  );

  if (packageComplete) {
    const fluentCount = pkg.questions.filter(
      (item) => item.assessment === "CORRECT"
    ).length;
    const allFluent = fluentCount === pkg.questions.length;
    return (
      <div className="mx-auto grid max-w-3xl gap-5">
        {header}
        {error ? <ErrorAlert>{error}</ErrorAlert> : null}
        <Card className="grid gap-5 tasmiq-panel-enter">
          <div>
            <h2 className="text-xl font-bold">Paket selesai</h2>
            <p className="mt-1 text-[var(--muted)]">
              {fluentCount} dari {pkg.questions.length} soal lancar.
              {allFluent
                ? ""
                : " Sisanya tersimpan di Evaluasi untuk dilatih lagi."}
            </p>
          </div>
          <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {pkg.questions.map((item) => (
              <li
                key={item.id}
                className="flex min-h-12 items-center justify-between gap-4"
              >
                <span className="shrink-0 text-sm font-medium">
                  Soal {item.order}
                </span>
                {item.assessment ? (
                  <ResultBadge assessment={item.assessment} />
                ) : null}
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              onClick={loadPackage}
              disabled={
                pendingAction === "package" || pendingAssessmentCount > 0
              }
            >
              {pendingAction === "package" ? "Memuat..." : "Paket berikutnya"}
            </Button>
            {allFluent ? null : (
              <ButtonLink href="/evaluation" variant="secondary">
                Latih yang belum lancar
              </ButtonLink>
            )}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-3xl gap-4">
      {header}
      <QuestionTabs
        questions={pkg.questions}
        activeIndex={activeIndex}
        busy={questionActionsBusy}
        canSwitch={canSwitchQuestion}
        onSelect={setActiveIndex}
      />
      {error ? <ErrorAlert>{error}</ErrorAlert> : null}
      <div aria-live="polite" className="sr-only" ref={revealAnnounceRef} />
      <QuestionPanel
        key={question.id}
        question={question}
        pendingAction={pendingAction}
        canUseQuestionActions={canUseQuestionActions}
        pendingAssessment={pendingAssessments[question.id] ?? null}
        onRevealNext={revealNext}
        onRevealAll={revealAll}
        onAssess={assess}
      />
    </div>
  );
}

function ScopePicker({
  value,
  disabled,
  onChange
}: {
  value: MemorizationScope;
  disabled: boolean;
  onChange: (scope: MemorizationScope) => void;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 font-semibold">Cakupan hafalan</legend>
      <div className="divide-y divide-[var(--border)] overflow-hidden rounded-lg border border-[var(--border)] bg-white">
        {scopeOptions.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-center gap-4 px-4 py-4 transition-colors hover:bg-[var(--subtle)] has-checked:bg-[var(--primary-soft)] has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-[var(--accent)]"
          >
            <input
              type="radio"
              name="scope"
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="size-5 shrink-0 accent-[var(--primary)] outline-none"
            />
            <span>
              <span className="block font-bold">{option.label}</span>
              <span className="block text-sm text-[var(--muted)]">
                {option.distribution}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function MemorizationHeader({
  pkg,
  saving,
  loadingScope,
  disabled,
  onScopeChange
}: {
  pkg: PackageDto;
  saving: boolean;
  loadingScope: MemorizationScope | null;
  disabled: boolean;
  onScopeChange: (scope: MemorizationScope) => void;
}) {
  const pagesTested = finiteNonNegative(pkg.cycle.pagesTested);
  const targetPages = finiteNonNegative(pkg.cycle.targetPages);
  const progress =
    targetPages > 0 ? Math.min(100, (pagesTested / targetPages) * 100) : 0;

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight md:text-2xl">
            Latihan hafalan
          </h1>
          <p className="text-sm text-[var(--muted)]" aria-live="polite">
            {saving
              ? "Menyimpan evaluasi..."
              : loadingScope
                ? "Memuat cakupan..."
                : `Siklus ${pkg.cycle.cycleNumber}, Paket ${pkg.packageNumber}`}
          </p>
        </div>
        <label className="relative shrink-0">
          <span className="sr-only">Cakupan hafalan</span>
          <select
            value={loadingScope ?? pkg.cycle.scope}
            disabled={disabled}
            onChange={(event) =>
              onScopeChange(event.target.value as MemorizationScope)
            }
            className="h-11 appearance-none rounded-md border border-[var(--border)] bg-white pl-3 pr-9 text-base font-semibold disabled:cursor-not-allowed disabled:opacity-60"
          >
            {scopeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]"
          />
        </label>
      </div>
      {targetPages > 0 ? (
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
      ) : null}
    </div>
  );
}

function finiteNonNegative(value: number) {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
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
  question: Question;
  pendingAction: PendingAction;
  canUseQuestionActions: boolean;
  pendingAssessment: PendingAssessment | null;
  onRevealNext: () => void;
  onRevealAll: () => void;
  onAssess: (belCount: number, tuntunCount: number) => void;
}) {
  const questionComplete = question.assessment !== null;
  const [showVisualPrompt, setShowVisualPrompt] = useState(false);
  const [isPlayingPrompt, setIsPlayingPrompt] = useState(false);
  const [isLoadingPrompt, setIsLoadingPrompt] = useState(false);
  const [promptAudio, setPromptAudio] = useState<PromptAudioClip | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioFrameRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      stopPrompt();
    };
  }, [question.id]);

  async function playPrompt() {
    stopPrompt();
    setAudioError(null);
    setIsLoadingPrompt(true);
    try {
      const clip = await apiFetch<PromptAudioClip>(
        "/api/memorization/audio",
        { questionId: question.id },
        { timeoutMs: 20_000 }
      );
      setPromptAudio(clip);
      await playClip(clip);
    } catch (err) {
      setIsPlayingPrompt(false);
      setAudioError(
        err instanceof Error ? err.message : "Audio soal gagal diputar."
      );
      setShowVisualPrompt(true);
    } finally {
      setIsLoadingPrompt(false);
    }
  }

  async function playClip(clip: PromptAudioClip) {
    const audio = new Audio(clip.audioUrl);
    audio.preload = "auto";
    audioRef.current = audio;
    const startSeconds = clip.startMs / 1000;
    const endSeconds = clip.endMs / 1000;

    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        audio.removeEventListener("loadedmetadata", onReady);
        audio.removeEventListener("canplay", onReady);
        audio.removeEventListener("error", onError);
      };
      const onReady = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error("Audio syeikh gagal dimuat."));
      };
      audio.addEventListener("loadedmetadata", onReady, { once: true });
      audio.addEventListener("canplay", onReady, { once: true });
      audio.addEventListener("error", onError, { once: true });
      audio.load();
    });

    audio.currentTime = startSeconds;
    audio.onended = () => setIsPlayingPrompt(false);
    await audio.play();
    setIsPlayingPrompt(true);

    const stopAtEnd = () => {
      if (audioRef.current !== audio) return;
      if (audio.currentTime >= endSeconds) {
        stopPrompt();
        return;
      }
      audioFrameRef.current = window.requestAnimationFrame(stopAtEnd);
    };
    audioFrameRef.current = window.requestAnimationFrame(stopAtEnd);
  }

  function stopPrompt() {
    if (audioFrameRef.current !== null) {
      window.cancelAnimationFrame(audioFrameRef.current);
      audioFrameRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    setIsPlayingPrompt(false);
  }

  const audioStatus = isLoadingPrompt
    ? "Memuat audio..."
    : isPlayingPrompt
      ? "Sedang diputar"
      : promptAudio
        ? promptAudio.reciterName
        : "Dengarkan, lalu lanjutkan bacaannya";
  const PromptIcon = isPlayingPrompt ? Square : promptAudio ? RotateCcw : Play;

  return (
    <div className="grid gap-4 tasmiq-panel-enter">
      <section className="overflow-hidden rounded-lg bg-[#123f32] text-white">
        <div className="flex items-center gap-4 p-4 md:p-6">
          <button
            type="button"
            onClick={isPlayingPrompt ? stopPrompt : playPrompt}
            disabled={isLoadingPrompt}
            aria-label={
              isPlayingPrompt
                ? "Hentikan audio"
                : promptAudio
                  ? "Putar ulang soal"
                  : "Putar soal"
            }
            className={`flex size-16 shrink-0 items-center justify-center rounded-full bg-white text-[#123f32] transition-colors hover:bg-[#e2f0ea] disabled:opacity-60 ${isPlayingPrompt ? "tasmiq-audio-active" : ""}`}
          >
            <PromptIcon aria-hidden className="size-6 fill-current" />
          </button>
          <div className="min-w-0">
            <h2 className="text-lg font-bold">
              Soal {question.order} dari {question.totalQuestions}
            </h2>
            <p className="text-sm text-[#c5ded4]" aria-live="polite">
              {audioStatus}
            </p>
          </div>
        </div>
        {audioError ? (
          <p
            role="alert"
            className="border-t border-white/15 bg-[#5a1d17] px-4 py-3 text-sm md:px-6"
          >
            {audioError} Gunakan teks soal di bawah.
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => setShowVisualPrompt((current) => !current)}
          aria-expanded={showVisualPrompt}
          className="flex min-h-11 w-full items-center gap-2 border-t border-white/15 px-4 text-sm font-semibold text-[#e2f0ea] transition-colors hover:bg-white/10 focus-visible:-outline-offset-3 md:px-6"
        >
          <FileText aria-hidden className="size-4" />
          {showVisualPrompt ? "Sembunyikan teks" : "Lihat teks soal"}
        </button>
      </section>
      {showVisualPrompt ? (
        <div className="mushaf-sheet tasmiq-panel-enter">
          <PromptText text={question.fragmentText} />
        </div>
      ) : null}
      {pendingAssessment ? (
        <p role="status" className="text-sm text-[var(--muted)]">
          Menyimpan:{" "}
          {assessmentClassificationLabel(pendingAssessment.assessment)} (bel{" "}
          {pendingAssessment.belCount}, tuntun {pendingAssessment.tuntunCount})
        </p>
      ) : question.assessment ? (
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
        assessed={questionComplete}
        onRevealNext={onRevealNext}
        onRevealAll={onRevealAll}
        onAssess={onAssess}
      />
    </div>
  );
}
