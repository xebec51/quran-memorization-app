import Link from "next/link";
import { productConfig } from "@/lib/config";
import { DesktopNav, MobileNav } from "./main-nav";

export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col pb-[var(--nav-height)]">
      <a
        href="#konten"
        className="sr-only z-50 rounded-md bg-white px-4 py-3 font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Lewati ke konten
      </a>
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-stretch justify-between gap-4 px-4">
          <Link
            href="/"
            className="flex items-center text-lg font-extrabold tracking-tight text-[var(--primary)]"
          >
            {productConfig.name}
          </Link>
          <DesktopNav />
        </div>
      </header>
      <main
        id="konten"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 outline-none md:py-10"
      >
        {children}
      </main>
      <MobileNav />
    </div>
  );
}
