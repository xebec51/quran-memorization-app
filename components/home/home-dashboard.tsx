import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CycleProgress } from "@/components/ui/cycle-progress";
import { PageHeader } from "@/components/ui/page-header";
import { countEvaluationBank } from "@/lib/memorization/evaluation/service";
import { getPracticeOverview } from "@/lib/memorization/service";

/** Home for a signed-in user: where they left off and what is waiting. */
export async function HomeDashboard({
  userId,
  name
}: {
  userId: string;
  name: string | null;
}) {
  const [practice, evaluationCount] = await Promise.all([
    getPracticeOverview(userId),
    countEvaluationBank(userId)
  ]);

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <PageHeader title={name ? `Assalamu'alaikum, ${name}` : "Beranda"} />
      <Card className="grid gap-4">
        <div>
          <h2 className="text-lg font-bold">Latihan hafalan</h2>
          <p className="mt-1 text-[var(--muted)]">
            {practice
              ? `${practice.scopeLabel}, Siklus ${practice.cycleNumber}, Paket ${practice.packageNumber}: ${
                  practice.inProgress
                    ? `${practice.assessedCount} dari ${practice.questionCount} soal dinilai`
                    : "selesai"
                }`
              : "Empat soal per paket, dari cakupan 10, 20, atau 30 juz."}
          </p>
        </div>
        {practice ? (
          <CycleProgress
            pagesTested={practice.pagesTested}
            targetPages={practice.targetPages}
          />
        ) : null}
        <ButtonLink
          href="/memorization"
          className="min-h-12 text-base sm:justify-self-start sm:px-6"
        >
          {practice ? "Lanjutkan latihan" : "Mulai latihan"}
        </ButtonLink>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="text-lg font-bold">Evaluasi</h2>
          <p className="mt-1 text-[var(--muted)]">
            {evaluationCount > 0
              ? `${evaluationCount} soal belum lancar menunggu dilatih ulang.`
              : "Tidak ada soal yang perlu dilatih ulang."}
          </p>
        </div>
        {evaluationCount > 0 ? (
          <ButtonLink href="/evaluation" variant="secondary">
            Latih evaluasi
          </ButtonLink>
        ) : null}
      </Card>
    </div>
  );
}
