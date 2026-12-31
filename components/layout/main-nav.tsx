"use client";

import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Headphones,
  ListChecks,
  Trophy
} from "lucide-react";

type NavItem = {
  href: Route;
  label: string;
  short?: string;
  icon: typeof BookOpen;
};

const navItems: NavItem[] = [
  { href: "/memorization", label: "Latihan", icon: Headphones },
  { href: "/evaluation", label: "Evaluasi", icon: ListChecks },
  { href: "/stqhn", label: "STQHN 2025", short: "STQHN", icon: Trophy },
  { href: "/reader", label: "Mushaf", icon: BookOpen },
  { href: "/progress", label: "Progres", icon: BarChart3 }
];

/** A section stays marked on the pages below it, such as /progress/history. */
function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DesktopNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigasi utama"
      className="hidden items-stretch gap-1 md:flex"
    >
      {navItems.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center border-b-2 px-2.5 pt-0.5 text-sm font-medium transition-colors lg:px-3 ${
              active
                ? "border-[var(--primary)] text-[var(--primary)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigasi bawah"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border)] bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {navItems.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex h-[3.75rem] w-full flex-col items-center justify-center gap-1 text-xs font-medium ${
              active ? "text-[var(--primary)]" : "text-[var(--muted)]"
            }`}
          >
            <item.icon
              aria-hidden
              className="size-5"
              strokeWidth={active ? 2.5 : 2}
            />
            {item.short ?? item.label}
          </Link>
        );
      })}
    </nav>
  );
}
