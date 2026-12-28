import { ButtonLink } from "@/components/ui/button";

export function SignInPrompt({
  title,
  description
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="mx-auto max-w-md py-8 md:py-16">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-[var(--muted)]">{description}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <ButtonLink href="/login">Masuk</ButtonLink>
        <ButtonLink href="/register" variant="secondary">
          Buat akun
        </ButtonLink>
      </div>
    </div>
  );
}
