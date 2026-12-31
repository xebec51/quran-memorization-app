"use client";

import { useId, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/alert";

/**
 * Objective MHQ-style scoring instead of a subjective three-way choice:
 * the user reports how many bel (bell rings) and tuntun (prompts) the
 * recitation needed. Zero of both derives to CORRECT server-side (see
 * lib/memorization/assessment.ts's deriveAssessment); anything else
 * derives to MISSED and the question becomes eligible for evaluation
 * practice - there is no separate "grade" choice to make here.
 *
 * Shared by the main memorization flow (components/memorization/
 * memorization-app.tsx) and evaluation practice mode
 * (components/evaluation/evaluation-app.tsx) so the two grading UIs can
 * never drift apart the way the old three-button grading form and this
 * bel/tuntun form once did.
 */
export function AssessmentForm({
  onAssess,
  pending = false
}: {
  onAssess: (belCount: number, tuntunCount: number) => void;
  pending?: boolean;
}) {
  const [belCount, setBelCount] = useState("0");
  const [tuntunCount, setTuntunCount] = useState("0");
  const [validationError, setValidationError] = useState<string | null>(null);

  function submit() {
    const parsedBel = Number.parseInt(belCount, 10);
    const parsedTuntun = Number.parseInt(tuntunCount, 10);
    if (!Number.isInteger(parsedBel) || parsedBel < 0) {
      setValidationError("Jumlah bel harus bilangan bulat 0 atau lebih.");
      return;
    }
    if (!Number.isInteger(parsedTuntun) || parsedTuntun < 0) {
      setValidationError("Jumlah tuntun harus bilangan bulat 0 atau lebih.");
      return;
    }
    setValidationError(null);
    onAssess(parsedBel, parsedTuntun);
  }

  const fluent = Number(belCount) === 0 && Number(tuntunCount) === 0;

  return (
    <div className="grid gap-4">
      {validationError ? <ErrorAlert>{validationError}</ErrorAlert> : null}
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <Counter
          name="bel"
          value={belCount}
          invalid={Boolean(validationError)}
          onChange={setBelCount}
        />
        <Counter
          name="tuntun"
          value={tuntunCount}
          invalid={Boolean(validationError)}
          onChange={setTuntunCount}
        />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button onClick={submit} disabled={pending} className="sm:min-w-44">
          {pending ? "Menyimpan..." : "Simpan evaluasi"}
        </Button>
        <p aria-live="polite" className="text-sm text-[var(--muted)]">
          {fluent
            ? "Tanpa bel dan tuntun: dinilai lancar."
            : "Dinilai belum lancar, untuk dilatih lagi di Evaluasi."}
        </p>
      </div>
    </div>
  );
}

function Counter({
  name,
  value,
  invalid,
  onChange
}: {
  name: "bel" | "tuntun";
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const current = Math.max(0, Number.parseInt(value, 10) || 0);
  const stepClass =
    "flex w-11 shrink-0 items-center justify-center text-[var(--primary)] transition-colors enabled:hover:bg-[var(--primary-soft)] disabled:text-[var(--border)]";
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        Jumlah {name}
      </label>
      <div className="flex h-12 overflow-hidden rounded-md border border-[var(--border)] bg-white">
        <button
          type="button"
          aria-label={`Kurangi ${name}`}
          disabled={current === 0}
          onClick={() => onChange(String(current - 1))}
          className={stepClass}
        >
          <Minus aria-hidden className="size-4" />
        </button>
        <input
          id={id}
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onFocus={(event) => event.target.select()}
          aria-invalid={invalid ? true : undefined}
          className="w-full min-w-0 bg-transparent text-center text-lg font-bold tabular-nums [appearance:textfield] focus-visible:outline-offset-[-3px] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <button
          type="button"
          aria-label={`Tambah ${name}`}
          onClick={() => onChange(String(current + 1))}
          className={stepClass}
        >
          <Plus aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}

/**
 * Shown the instant a reveal click fires (pending state flips
 * synchronously before the network call even starts), right where the
 * incoming ayah will render - the real content still only ever arrives
 * from the server (it cannot be shown before the server confirms it,
 * without leaking the hidden answer to the client early), but this makes
 * the click itself feel immediate instead of doing nothing until the
 * round trip resolves.
 */
export function RevealSkeletonRow() {
  return (
    <div className="grid gap-2 motion-safe:animate-pulse" aria-hidden>
      <div className="h-3 w-40 rounded bg-[var(--border)]" />
      <div className="ml-auto h-8 w-4/5 rounded bg-[var(--border)]" />
    </div>
  );
}
