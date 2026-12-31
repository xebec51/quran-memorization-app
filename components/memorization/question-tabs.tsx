import { Check, RotateCcw } from "lucide-react";
import { assessmentClassificationLabel } from "@/lib/memorization/assessment";
import type { RecallAssessment } from "@/lib/memorization/types";

/**
 * Question switcher shared by the main practice and STQHN. A question must
 * be fully revealed (or assessed) before another one can be opened, so
 * locked tabs say why in their accessible name.
 */
export function QuestionTabs({
  questions,
  activeIndex,
  busy,
  canSwitch,
  onSelect
}: {
  questions: {
    id: string;
    order: number;
    assessment: RecallAssessment | null;
  }[];
  activeIndex: number;
  busy: boolean;
  canSwitch: boolean;
  onSelect: (index: number) => void;
}) {
  return (
    <div
      role="group"
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${questions.length}, 1fr)` }}
      aria-label="Pertanyaan"
    >
      {questions.map((item, index) => {
        const active = index === activeIndex;
        const locked = !active && !canSwitch;
        const status = item.assessment
          ? `, ${assessmentClassificationLabel(item.assessment)}`
          : "";
        const Icon = item.assessment === "CORRECT" ? Check : RotateCcw;
        return (
          <button
            key={item.id}
            type="button"
            disabled={busy || locked}
            aria-current={active ? "step" : undefined}
            aria-label={
              locked
                ? `Soal ${item.order}${status} - buka seluruh ayat soal saat ini dahulu`
                : `Soal ${item.order}${status}`
            }
            onClick={() => onSelect(index)}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-md border text-sm font-semibold transition-colors disabled:cursor-not-allowed ${
              active
                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                : item.assessment === "CORRECT"
                  ? "border-transparent bg-[var(--fluent-soft)] text-[var(--fluent)]"
                  : item.assessment
                    ? "border-transparent bg-[var(--review-soft)] text-[var(--review)]"
                    : "border-[var(--border)] bg-white text-[var(--muted)] enabled:hover:border-[var(--sheet-rule)]"
            }`}
          >
            {item.assessment ? <Icon aria-hidden className="size-4" /> : null}
            <span>Soal {item.order}</span>
          </button>
        );
      })}
    </div>
  );
}
