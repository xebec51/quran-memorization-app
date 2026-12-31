import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Profil" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <PageHeader title="Profil" />
      <Card>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-[var(--muted)]">Nama</dt>
            <dd className="font-semibold">{user.name ?? "-"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-sm text-[var(--muted)]">Email</dt>
            <dd className="break-words font-semibold">{user.email}</dd>
          </div>
        </dl>
      </Card>
      <form action="/api/auth/logout" method="post">
        <Button variant="secondary" type="submit">
          <LogOut aria-hidden className="size-4" /> Keluar
        </Button>
      </form>
    </div>
  );
}
