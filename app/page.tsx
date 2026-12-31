import { ButtonLink } from "@/components/ui/button";
import { HomeDashboard } from "@/components/home/home-dashboard";
import { ContinueDemo } from "@/components/home/continue-demo";
import { getCurrentUser } from "@/lib/auth/session";
import { productConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

const steps = [
  {
    title: "Dengarkan soal",
    text: "Putar potongan ayat dari qari, atau tampilkan teksnya."
  },
  {
    title: "Lanjutkan dari hafalan",
    text: "Baca sampai akhir halaman, lalu buka ayatnya untuk memeriksa."
  },
  {
    title: "Catat bel dan tuntun",
    text: "Soal yang belum lancar tersimpan di Evaluasi untuk dilatih lagi."
  }
];

export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) return <HomeDashboard userId={user.id} name={user.name} />;

  return (
    <div className="grid gap-12 md:gap-20">
      <div className="grid gap-10 md:grid-cols-2 md:items-center md:gap-14">
        <section>
          <h1 className="text-[2rem] font-extrabold leading-[1.15] tracking-tight text-balance md:text-5xl">
            {productConfig.fullTitle}
          </h1>
          <p className="mt-4 max-w-[52ch] text-[var(--muted)] md:text-lg md:leading-8">
            {productConfig.tagline} Pilih cakupan 10, 20, atau 30 juz. Setiap
            halaman diuji sekali sebelum ada yang berulang.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href="/memorization">Mulai Latihan</ButtonLink>
            <ButtonLink href="/reader" variant="secondary">
              Buka Mushaf
            </ButtonLink>
          </div>
        </section>
        <ContinueDemo />
      </div>
      <ol className="grid gap-6 border-t border-[var(--border)] pt-8 md:grid-cols-3 md:gap-10">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-3">
            <span
              aria-hidden
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-sm font-bold text-[var(--primary)]"
            >
              {index + 1}
            </span>
            <div>
              <h2 className="font-semibold">{step.title}</h2>
              <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
                {step.text}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
