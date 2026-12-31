import Link from "next/link";
import { LogIn, UserRound } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";

/** Header link to the profile, or to the sign-in page for a guest. */
export async function AccountLink() {
  const user = await getCurrentUser();
  const Icon = user ? UserRound : LogIn;
  return (
    <Link
      href={user ? "/settings" : "/login"}
      className="flex items-center gap-2 px-2 text-sm font-semibold text-[var(--primary)] hover:underline hover:underline-offset-4"
    >
      <Icon aria-hidden className="size-5" />
      {user ? "Profil" : "Masuk"}
    </Link>
  );
}
