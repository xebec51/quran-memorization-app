"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { AyahFlow } from "@/components/quran/ayah-text";
import { apiFetch } from "@/lib/client/api";

type Mode = "page" | "surah" | "juz";

type Verse = {
  verseKey: string;
  textUthmani: string;
  chapter: string;
  chapterArabic: string;
  verseNumber: number;
  juzNumber: number;
  pageNumber: number;
};

type ReaderData = { mode: Mode; value: number; verses: Verse[] };

type Chapter = { id: number; nameTransliterated: string; nameArabic: string };

const LIMITS: Record<Mode, number> = { page: 604, surah: 114, juz: 30 };
const MODE_LABELS: Record<Mode, string> = {
  page: "Halaman",
  surah: "Surah",
  juz: "Juz"
};
const STORAGE_KEY = "tasmiq:mushaf";

// Printed above every surah except Al-Fatihah (where it is ayah 1) and
// At-Taubah. Same Uthmani text as ayah 1:1; not part of the ayah data.
const BASMALAH = "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ";

function readPosition(): { mode: Mode; value: number } {
  // A link such as /reader?page=77 wins over the last page read.
  const linked = Number(new URLSearchParams(location.search).get("page"));
  if (Number.isInteger(linked) && linked >= 1 && linked <= LIMITS.page) {
    return { mode: "page", value: linked };
  }
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (
      saved &&
      saved.mode in LIMITS &&
      Number.isInteger(saved.value) &&
      saved.value >= 1 &&
      saved.value <= LIMITS[saved.mode as Mode]
    ) {
      return { mode: saved.mode, value: saved.value };
    }
  } catch {
    // Storage can be blocked or hold something unreadable: start at page 1.
  }
  return { mode: "page", value: 1 };
}

/** Splits the ayat wherever a surah starts or, in long views, a page does. */
function splitSections(data: ReaderData) {
  const sections: { key: string; first: Verse; verses: Verse[] }[] = [];
  for (const verse of data.verses) {
    const last = sections[sections.length - 1];
    const previous = last?.verses[last.verses.length - 1];
    const pageBreak =
      data.mode !== "page" && previous?.pageNumber !== verse.pageNumber;
    if (!last || verse.verseNumber === 1 || pageBreak) {
      sections.push({ key: verse.verseKey, first: verse, verses: [verse] });
    } else {
      last.verses.push(verse);
    }
  }
  return sections;
}

export function Reader({ chapters }: { chapters: Chapter[] }) {
  const [mode, setMode] = useState<Mode>("page");
  const [value, setValue] = useState("1");
  const [data, setData] = useState<ReaderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);
  const topRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (nextMode: Mode, nextValue: number) => {
    const request = ++requestRef.current;
    setMode(nextMode);
    setValue(String(nextValue));
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<ReaderData>(
        `/api/reader?mode=${nextMode}&value=${nextValue}`,
        undefined,
        { method: "GET" }
      );
      // A slower earlier request must not replace the page opened after it.
      if (request !== requestRef.current) return;
      setData(result);
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ mode: nextMode, value: nextValue })
        );
        // The position is remembered now, so drop ?page=: otherwise a reload
        // would jump back to the linked page after reading on from it.
        if (location.search) history.replaceState(null, "", location.pathname);
      } catch {
        // Remembering the last page is a convenience, not a requirement.
      }
    } catch (err) {
      if (request !== requestRef.current) return;
      setError(err instanceof Error ? err.message : "Gagal memuat mushaf.");
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Deferred a tick: localStorage is only readable after hydration.
    const timer = setTimeout(() => {
      const position = readPosition();
      void load(position.mode, position.value);
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  function submit() {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > LIMITS[mode]) {
      setError(`${MODE_LABELS[mode]} harus antara 1 dan ${LIMITS[mode]}.`);
      return;
    }
    void load(mode, parsed);
  }

  function step(delta: number) {
    if (!data) return;
    void load(data.mode, data.value + delta);
    topRef.current?.scrollIntoView({ block: "start" });
  }

  function nameOf(target: Mode, number: number) {
    if (target === "surah") {
      return chapters[number - 1]?.nameTransliterated ?? `Surah ${number}`;
    }
    return `${MODE_LABELS[target]} ${number}`;
  }

  const fieldClass =
    "h-12 w-full rounded-md border border-[var(--border)] bg-white px-3 text-base";
  const first = data?.verses[0];
  const surahNames = data
    ? [...new Set(data.verses.map((verse) => verse.chapter))].join(", ")
    : "";

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <PageHeader title="Mushaf" />
      <form
        className="grid grid-cols-[1.2fr_1.3fr_auto] items-end gap-2 sm:gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label className="grid gap-1 text-sm font-medium">
          Menurut
          <select
            value={mode}
            onChange={(event) => {
              setMode(event.target.value as Mode);
              setValue("1");
            }}
            className={fieldClass}
          >
            <option value="page">Halaman</option>
            <option value="surah">Surah</option>
            <option value="juz">Juz</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">
          {mode === "surah" ? "Nama surah" : `Nomor (1-${LIMITS[mode]})`}
          {mode === "surah" ? (
            <select
              value={value}
              onChange={(event) => setValue(event.target.value)}
              className={fieldClass}
            >
              {chapters.map((chapter) => (
                <option key={chapter.id} value={chapter.id}>
                  {chapter.id}. {chapter.nameTransliterated}
                </option>
              ))}
            </select>
          ) : (
            <input
              value={value}
              min={1}
              max={LIMITS[mode]}
              type="number"
              inputMode="numeric"
              onChange={(event) => setValue(event.target.value)}
              onFocus={(event) => event.target.select()}
              className={fieldClass}
            />
          )}
        </label>
        <Button type="submit" className="min-h-12">
          Buka
        </Button>
      </form>
      {error ? <ErrorAlert>{error}</ErrorAlert> : null}
      <div ref={topRef} className="scroll-mt-20" aria-busy={loading}>
        {data && first ? (
          <div
            className={`transition-opacity ${loading ? "opacity-50" : "opacity-100"}`}
          >
            <p className="mb-2 flex flex-wrap justify-between gap-x-4 text-sm text-[var(--muted)]">
              <span className="font-semibold text-[var(--foreground)]">
                {data.mode === "juz" ? `Juz ${data.value}` : surahNames}
              </span>
              <span>
                {data.mode === "page"
                  ? `Juz ${first.juzNumber}, halaman ${data.value}`
                  : `Mulai halaman ${first.pageNumber}`}
              </span>
            </p>
            <div className="mushaf-sheet">
              {splitSections(data).map((section, index) => (
                <ReaderSection
                  key={section.key}
                  first={section.first}
                  verses={section.verses}
                  showPage={data.mode !== "page" && index > 0}
                />
              ))}
            </div>
          </div>
        ) : data ? (
          <p className="text-[var(--muted)]">
            Data Quran belum tersedia. Jalankan `npm run quran:sync`.
          </p>
        ) : loading ? (
          <div role="status" className="mushaf-sheet min-h-96">
            <span className="text-sm text-[var(--muted)]">
              Memuat mushaf...
            </span>
          </div>
        ) : null}
      </div>
      {data && first ? (
        // Reading runs right to left, so the next page sits on the left,
        // where the thumb turns it in a printed mushaf.
        <nav
          aria-label="Pindah bacaan"
          className="grid grid-cols-2 gap-2 sm:gap-3"
        >
          <Button
            variant="secondary"
            className="justify-start px-3"
            aria-label={
              data.value < LIMITS[data.mode]
                ? `Berikutnya: ${nameOf(data.mode, data.value + 1)}`
                : "Sudah di akhir mushaf"
            }
            disabled={loading || data.value >= LIMITS[data.mode]}
            onClick={() => step(1)}
          >
            <ChevronLeft aria-hidden className="size-4 shrink-0" />
            <span className="truncate">
              {data.value < LIMITS[data.mode]
                ? nameOf(data.mode, data.value + 1)
                : "Akhir mushaf"}
            </span>
          </Button>
          <Button
            variant="secondary"
            className="justify-end px-3"
            aria-label={
              data.value > 1
                ? `Sebelumnya: ${nameOf(data.mode, data.value - 1)}`
                : "Sudah di awal mushaf"
            }
            disabled={loading || data.value <= 1}
            onClick={() => step(-1)}
          >
            <span className="truncate">
              {data.value > 1
                ? nameOf(data.mode, data.value - 1)
                : "Awal mushaf"}
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0" />
          </Button>
        </nav>
      ) : null}
    </div>
  );
}

function ReaderSection({
  first,
  verses,
  showPage
}: {
  first: Verse;
  verses: Verse[];
  showPage: boolean;
}) {
  const surahStart = first.verseNumber === 1;
  const chapterId = Number(first.verseKey.split(":")[0]);
  return (
    <div>
      {showPage ? (
        <p className="my-3 flex items-center gap-3 text-xs text-[var(--muted)] before:h-px before:flex-1 before:bg-[var(--border)] after:h-px after:flex-1 after:bg-[var(--border)]">
          Halaman {first.pageNumber}
        </p>
      ) : null}
      {surahStart ? (
        <div className="my-3 text-center first:mt-0">
          <h2 className="border-y border-[var(--sheet-rule)] py-1 text-[var(--sheet-mark)]">
            <span className="sr-only">Surah {first.chapter}</span>
            <span
              aria-hidden
              lang="ar"
              dir="rtl"
              className="quran-text block text-2xl"
              style={{ lineHeight: 1.9 }}
            >
              {first.chapterArabic}
            </span>
          </h2>
          {chapterId !== 1 && chapterId !== 9 ? (
            <p
              className="quran-text mt-2 text-2xl"
              translate="no"
              lang="ar"
              dir="rtl"
            >
              {BASMALAH}
            </p>
          ) : null}
        </div>
      ) : null}
      <AyahFlow
        verses={verses.map((verse) => ({
          verseKey: verse.verseKey,
          text: verse.textUthmani
        }))}
      />
    </div>
  );
}
