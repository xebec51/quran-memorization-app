import type { Metadata } from "next";
import { SignInPrompt } from "@/components/auth/sign-in-prompt";
import { getCurrentUser } from "@/lib/auth/session";
import {
  getCurrentStqhnPackage,
  getStqhnHistory,
  getStqhnSummary
} from "@/lib/memorization/stqhn/service";
import { StqhnApp } from "@/components/stqhn/stqhn-app";

export const metadata: Metadata = { title: "STQHN 2025" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;

export default async function StqhnPage() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <SignInPrompt
        title="STQHN 2025"
        description="Masuk untuk berlatih dengan soal asli STQHN 2025."
      />
    );
  }

  const [initialPackage, history, summary] = await Promise.all([
    getCurrentStqhnPackage(user.id),
    getStqhnHistory(user.id, null, PAGE_SIZE),
    getStqhnSummary(user.id)
  ]);

  return (
    <StqhnApp
      initialPackage={initialPackage}
      initialHistory={history}
      initialSummary={summary}
    />
  );
}
