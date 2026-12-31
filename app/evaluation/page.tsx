import type { Metadata } from "next";
import { SignInPrompt } from "@/components/auth/sign-in-prompt";
import { getCurrentUser } from "@/lib/auth/session";
import {
  getEvaluationBank,
  getEvaluationHistory,
  getEvaluationSummary
} from "@/lib/memorization/evaluation/service";
import { EvaluationApp } from "@/components/evaluation/evaluation-app";

export const metadata: Metadata = { title: "Evaluasi" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export default async function EvaluationPage() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <SignInPrompt
        title="Latihan Evaluasi"
        description="Masuk untuk melatih ulang soal yang belum lancar."
      />
    );
  }

  const [bank, history, summary] = await Promise.all([
    getEvaluationBank(user.id, null, PAGE_SIZE),
    getEvaluationHistory(user.id, null, PAGE_SIZE),
    getEvaluationSummary(user.id)
  ]);

  return (
    <EvaluationApp
      initialBank={bank}
      initialHistory={history}
      initialSummary={summary}
    />
  );
}
