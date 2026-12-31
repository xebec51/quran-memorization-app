"use client";

import { useId, useState } from "react";
import { Check, CheckCircle2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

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

  const isClean = belCount.trim() === "0" && tuntunCount.trim() === "0";

  return (
    <div className="grid gap-3">
      {validationError ? (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {validationError}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <CountStepper
          label="Jumlah bel"
          unit="bel"
          value={belCount}
          invalid={validationError !== null}
          disabled={pending}
          onChange={setBelCount}
        />
        <CountStepper
          label="Jumlah tuntun"
          unit="tuntun"
          value={tuntunCount}
          invalid={validationError !== null}
          disabled={pending}
          onChange={setTuntunCount}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {/* Only offered while both counters are zero, so it can never
            silently discard a count the user already entered. */}
        <Button
          variant="secondary"
          className="min-h-11 px-2"
          onClick={() => onAssess(0, 0)}
          disabled={pending || !isClean}
        >
          <Check aria-hidden className="h-4 w-4" /> Lancar
        </Button>
        <Button className="min-h-11 px-2" onClick={submit} disabled={pending}>
          <CheckCircle2 aria-hidden className="h-4 w-4" />{" "}
          {pending ? "Menyimpan..." : "Simpan evaluasi"}
        </Button>
      </div>
    </div>
  );
}

function CountStepper({
  label,
  unit,
  value,
  invalid,
  disabled,
  onChange
}: {
  label: string;
  unit: string;
  value: string;
  invalid: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const parsed = Number.parseInt(value, 10);
  const count = Number.isInteger(parsed) ? Math.max(0, parsed) : 0;
  const stepClass =
    "flex size-11 shrink-0 items-center justify-center transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="grid min-w-0 gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex overflow-hidden rounded-md border border-[var(--border)] bg-white">
        <button
          type="button"
          aria-label={`Kurangi ${unit}`}
          disabled={disabled || count === 0}
          onClick={() => onChange(String(count - 1))}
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
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={invalid ? true : undefined}
          className="tasmiq-count min-h-11 w-full min-w-0 border-x border-[var(--border)] text-center text-lg font-semibold"
        />
        <button
          type="button"
          aria-label={`Tambah ${unit}`}
          disabled={disabled}
          onClick={() => onChange(String(count + 1))}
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
    <div className="grid animate-pulse gap-2" aria-hidden>
      <div className="h-3 w-40 rounded bg-slate-200" />
      <div className="ml-auto h-8 w-4/5 rounded bg-slate-200" />
    </div>
  );
}
