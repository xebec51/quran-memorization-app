"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, Eye, FastForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AyahFlow } from "@/components/quran/ayah-text";
import { AssessmentForm, RevealSkeletonRow } from "./assessment-form";

type RevealedAyah = {
  verseKey: string;
  text: string;
  surah: string;
  juz: number;
  page: number;
};

type Reveal = {
  revealedAyahCount: number;
  totalAyahCount: number;
  isComplete: boolean;
  verses: RevealedAyah[];
};

const ASSESSMENT_ID = "penilaian";

/** Consecutive ayat on the same page of the same surah share one heading. */
function groupByPage(verses: RevealedAyah[]) {
  const groups: {
    key: string;
    start: number;
    head: RevealedAyah;
    verses: RevealedAyah[];
  }[] = [];
  verses.forEach((verse, index) => {
    const last = groups[groups.length - 1];
    if (
      last &&
      last.head.surah === verse.surah &&
      last.head.page === verse.page &&
      last.head.juz === verse.juz
    ) {
      last.verses.push(verse);
    } else {
      groups.push({
        key: verse.verseKey,
        start: index,
        head: verse,
        verses: [verse]
      });
    }
  });
  return groups;
}

/**
 * The part every practice mode shares: open the answer ayah by ayah (or all
 * at once), then grade it. Mount it with key={questionId} so the highlight
 * and scroll state never carry over to another question.
 */
export function AnswerPanel({
  reveal,
  pending,
  disabled,
  assessed,
  assessPending = false,
  onRevealNext,
  onRevealAll,
  onAssess
}: {
  reveal: Reveal;
  pending: "reveal" | "reveal-all" | null;
  disabled: boolean;
  assessed: boolean;
  assessPending?: boolean;
  onRevealNext: () => void;
  onRevealAll: () => void;
  onAssess: (belCount: number, tuntunCount: number) => void;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const count = reveal.verses.length;
  // Remember where the latest batch of ayat starts. Adjusted during render
  // (not in an effect) so the highlight is right on the first paint.
  const [seen, setSeen] = useState<{ count: number; newFrom: number | null }>({
    count,
    newFrom: null
  });
  if (seen.count !== count) setSeen({ count, newFrom: seen.count });
  const newFrom = seen.newFrom;

  // The action bar is sticky, so a newly opened ayah can land behind it.
  // Bring it into view; "nearest" leaves the page alone if it already is.
  useEffect(() => {
    if (newFrom === null) return;
    const target =
      sheetRef.current?.querySelectorAll<HTMLElement>("[data-ayah]")[newFrom];
    if (!target) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    target.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: count - newFrom > 1 ? "start" : "nearest"
    });
  }, [count, newFrom]);

  return (
    <div className="grid gap-4">
      {count > 0 || pending === "reveal" ? (
        <div className="grid gap-2">
          <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[var(--muted)]">
              Ayat {reveal.revealedAyahCount}/{reveal.totalAyahCount} terbuka
              {reveal.isComplete ? " - halaman ini selesai" : ""}
            </p>
            {reveal.isComplete && !assessed ? (
              <a
                href={`#${ASSESSMENT_ID}`}
                className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--primary)] hover:underline"
              >
                Langsung nilai <ArrowDown aria-hidden className="size-4" />
              </a>
            ) : null}
          </div>
          <div ref={sheetRef} className="mushaf-sheet grid gap-5">
            {groupByPage(reveal.verses).map((group) => (
              <div key={group.key}>
                <p className="mb-1 flex flex-wrap justify-between gap-x-4 text-xs text-[var(--muted)]">
                  <span className="font-semibold text-[var(--sheet-mark)]">
                    {group.head.surah}
                  </span>
                  <span>
                    Juz {group.head.juz}, halaman {group.head.page}
                  </span>
                </p>
                <AyahFlow
                  verses={group.verses}
                  newFrom={
                    newFrom === null ? null : Math.max(0, newFrom - group.start)
                  }
                  className="[&_[data-ayah]]:scroll-mb-40 [&_[data-ayah]]:scroll-mt-32"
                />
              </div>
            ))}
            {pending === "reveal" ? <RevealSkeletonRow /> : null}
          </div>
        </div>
      ) : null}

      {/* In the flow right after the last opened ayah, and sticky while that
          spot is still below the fold, so the next reveal never needs a
          scroll first. */}
      {!reveal.isComplete ? (
        <div className="sticky bottom-[var(--nav-height)] z-10 -mx-4 grid grid-cols-2 gap-2 border-t border-[var(--border)] bg-white px-4 py-3 md:mx-0 md:rounded-md md:border">
          <Button
            onClick={onRevealNext}
            disabled={disabled}
            className="px-2 sm:px-4"
          >
            <Eye aria-hidden className="hidden size-4 min-[420px]:block" />
            {pending === "reveal"
              ? "Membuka..."
              : reveal.revealedAyahCount === 0
                ? "Lihat Ayat Pertama"
                : "Lihat Ayat Berikutnya"}
          </Button>
          <Button
            variant="secondary"
            onClick={onRevealAll}
            disabled={disabled}
            title="Buka seluruh ayat sekaligus, lalu nilai"
            className="px-2 sm:px-4"
          >
            <FastForward
              aria-hidden
              className="hidden size-4 min-[420px]:block"
            />
            {pending === "reveal-all"
              ? "Membuka semua ayat..."
              : "Soal selesai dijawab"}
          </Button>
        </div>
      ) : null}

      {reveal.isComplete && !assessed ? (
        <div
          id={ASSESSMENT_ID}
          className="scroll-mb-24 scroll-mt-24 rounded-md bg-[var(--subtle)] p-4"
        >
          <h2 className="font-semibold">Evaluasi jawaban</h2>
          <p className="mb-4 mt-1 text-sm text-[var(--muted)]">
            Hitung bel dan tuntun selama Anda membaca tadi.
          </p>
          <AssessmentForm onAssess={onAssess} pending={assessPending} />
        </div>
      ) : null}
    </div>
  );
}
