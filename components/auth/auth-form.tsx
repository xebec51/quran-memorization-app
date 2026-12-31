import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/alert";
import { PasswordField } from "./password-field";

const inputClass =
  "h-12 w-full rounded-md border border-[var(--border)] bg-white px-3 text-base";

export function AuthForm({
  mode,
  error
}: {
  mode: "login" | "register";
  error?: string | null;
}) {
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
        {mode === "login" ? "Masuk" : "Buat Akun"}
      </h1>
      <p className="mb-6 mt-1 text-[var(--muted)]">
        {mode === "login"
          ? "Lanjutkan siklus hafalan Anda."
          : "Akun menyimpan siklus, hasil, dan riwayat latihan Anda."}
      </p>
      {error ? <ErrorAlert>{error}</ErrorAlert> : null}
      <form
        action={`/api/auth/${mode}`}
        method="post"
        className="mt-5 grid gap-5"
      >
        {mode === "register" ? (
          <label className="grid gap-1.5 text-sm font-medium">
            Nama
            <input name="name" className={inputClass} autoComplete="name" />
          </label>
        ) : null}
        <label className="grid gap-1.5 text-sm font-medium">
          Email
          <input
            name="email"
            type="email"
            required
            className={inputClass}
            autoComplete="email"
          />
        </label>
        <PasswordField isNew={mode === "register"} />
        <Button type="submit" className="min-h-12 text-base">
          {mode === "login" ? "Masuk" : "Daftar"}
        </Button>
      </form>
    </>
  );
}
