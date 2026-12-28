"use client";

import { useId, useState } from "react";

export function PasswordField({ isNew }: { isNew: boolean }) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <div className="grid gap-1.5 text-sm">
      <label htmlFor={id} className="font-medium">
        Kata sandi
      </label>
      <div className="relative">
        <input
          id={id}
          name="password"
          type={visible ? "text" : "password"}
          required
          minLength={10}
          aria-describedby={isNew ? `${id}-hint` : undefined}
          className="h-12 w-full rounded-md border border-[var(--border)] bg-white pl-3 pr-28 text-base"
          autoComplete={isNew ? "new-password" : "current-password"}
        />
        <button
          type="button"
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
          className="absolute inset-y-0 right-0 px-3 font-semibold text-[var(--primary)]"
        >
          {visible ? "Sembunyikan" : "Tampilkan"}
        </button>
      </div>
      {isNew ? (
        <p id={`${id}-hint`} className="text-[var(--muted)]">
          Minimal 10 karakter.
        </p>
      ) : null}
    </div>
  );
}
