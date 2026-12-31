import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { authFormErrorMessage } from "@/lib/auth/form-error";

export const metadata: Metadata = { title: "Buat Akun" };

export default async function RegisterPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <div className="mx-auto max-w-md md:py-6">
      <AuthForm mode="register" error={authFormErrorMessage(error)} />
      <p className="mt-6 text-center text-sm text-[var(--muted)]">
        Sudah punya akun?{" "}
        <Link
          className="font-semibold text-[var(--primary)] underline underline-offset-4"
          href="/login"
        >
          Masuk
        </Link>
      </p>
    </div>
  );
}
