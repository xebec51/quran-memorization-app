import { cn } from "@/lib/utils";

/** Western digits to the Arabic-Indic digits used for ayah numbers. */
export function toArabicDigits(value: number | string) {
  return String(value).replace(/\d/g, (digit) =>
    String.fromCharCode(0x0660 + Number(digit))
  );
}

/** U+06DD encloses the digits that follow it, as in a printed mushaf. */
function AyahMark({ verseKey }: { verseKey: string }) {
  return (
    <span className="ayah-mark">
      {"\u06DD"}
      {toArabicDigits(verseKey.split(":")[1] ?? "")}
    </span>
  );
}

export type FlowAyah = { verseKey: string; text: string };

/** Ayat set as continuous text, the way they sit on a mushaf page. */
export function AyahFlow({
  verses,
  newFrom = null,
  className
}: {
  verses: readonly FlowAyah[];
  /** Ayat from this index on were just opened and get a fading highlight. */
  newFrom?: number | null;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "quran-text ayah-flow text-[1.75rem] md:text-4xl",
        className
      )}
      style={{ lineHeight: 2.25 }}
      translate="no"
      lang="ar"
      dir="rtl"
    >
      {verses.map((verse, index) => (
        <span key={verse.verseKey} data-ayah={verse.verseKey}>
          <span
            className={
              newFrom !== null && index >= newFrom ? "ayah-new" : undefined
            }
          >
            {verse.text} <AyahMark verseKey={verse.verseKey} />
          </span>{" "}
        </span>
      ))}
    </p>
  );
}

/** The opening words of a question, trailing off where the reciter goes on. */
export function PromptText({
  text,
  className
}: {
  text: string;
  className?: string;
}) {
  return (
    <p
      className={cn("quran-text text-right text-3xl md:text-4xl", className)}
      style={{ lineHeight: 2.25 }}
      translate="no"
      lang="ar"
      dir="rtl"
    >
      {text}
      <span aria-hidden className="text-[var(--accent)]">
        {"\u00A0..."}
      </span>
    </p>
  );
}
