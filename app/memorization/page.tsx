import type { Metadata } from "next";
import { SignInPrompt } from "@/components/auth/sign-in-prompt";
import { getCurrentUser } from "@/lib/auth/session";
import { getCurrentPackage } from "@/lib/memorization/service";
import { MemorizationApp } from "@/components/memorization/memorization-app";

export const metadata: Metadata = { title: "Latihan" };
export const dynamic = "force-dynamic";

export default async function MemorizationPage() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <SignInPrompt
        title="Latihan hafalan"
        description="Masuk untuk mulai berlatih. Siklus dan hasil latihan tersimpan di akun Anda."
      />
    );
  }
  const initialPackage = await getCurrentPackage(user.id);
  return <MemorizationApp initialPackage={initialPackage} />;
}
