import { Check, RotateCcw } from "lucide-react";
import { assessmentClassificationLabel } from "@/lib/memorization/assessment";
import type { RecallAssessment } from "@/lib/memorization/types";

/** Icon plus text, so the result never depends on color alone. */
export function ResultBadge({ assessment }: { assessment: RecallAssessment }) {
  const fluent = assessment === "CORRECT";
  const Icon = fluent ? Check : RotateCcw;
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${
        fluent
          ? "bg-[var(--fluent-soft)] text-[var(--fluent)]"
          : "bg-[var(--review-soft)] text-[var(--review)]"
      }`}
    >
      <Icon aria-hidden className="size-3.5" />
      {assessmentClassificationLabel(assessment)}
    </span>
  );
}
