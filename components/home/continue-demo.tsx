"use client";

import { useState } from "react";
import { Eye, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AyahFlow, PromptText } from "@/components/quran/ayah-text";

// Al-Qamar 54:17, copied verbatim from the synchronized Uthmani text.
const AYAH =
  "وَلَقَدْ يَسَّرْنَا ٱلْقُرْءَانَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ";
const PROMPT = AYAH.split(" ").slice(0, 3).join(" ");

/** One real question, playable before signing in. */
export function ContinueDemo() {
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="demo-heading">
      <h2 id="demo-heading" className="mb-3 font-semibold">
        Lanjutkan ayat ini
      </h2>
      <div className="mushaf-sheet flex min-h-56 items-center md:min-h-64">
        <div className="w-full" aria-live="polite">
          {open ? (
            <AyahFlow
              verses={[{ verseKey: "54:17", text: AYAH }]}
              newFrom={0}
            />
          ) : (
            <PromptText text={PROMPT} />
          )}
        </div>
      </div>
      <div className="mt-3 flex min-h-11 items-center justify-between gap-3">
        <p className="text-sm text-[var(--muted)]">
          {open ? "Al-Qamar ayat 17" : "Baca lanjutannya, lalu periksa."}
        </p>
        <Button variant="secondary" onClick={() => setOpen(!open)}>
          {open ? (
            <RotateCcw aria-hidden className="size-4" />
          ) : (
            <Eye aria-hidden className="size-4" />
          )}
          {open ? "Ulangi" : "Periksa"}
        </Button>
      </div>
    </section>
  );
}
