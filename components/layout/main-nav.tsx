"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Ellipsis,
  Headphones,
  History,
  ListChecks,
  Trophy,
  UserRound
} from "lucide-react";

type NavItem = {
  href: Route;
  label: string;
  short?: string;
  icon: typeof BookOpen;
};

const primaryNav: NavItem[] = [
  { href: "/memorization", label: "Latihan", icon: Headphones },
  { href: "/evaluation", label: "Evaluasi", icon: ListChecks },
  { href: "/stqhn", label: "STQHN 2025", short: "STQHN", icon: Trophy },
  { href: "/reader", label: "Mushaf", icon: BookOpen }
];

const secondaryNav: NavItem[] = [
  { href: "/analytics", label: "Analitik", icon: BarChart3 },
  { href: "/history", label: "Riwayat", icon: History },
  { href: "/settings", label: "Profil", icon: UserRound }
];

export function DesktopNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigasi utama"
      className="hidden items-stretch gap-1 md:flex"
    >
      {[...primaryNav, ...secondaryNav].map((item) => {
        const active = pathname === item.href;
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

const tabClass = (active: boolean) =>
  `flex h-[3.75rem] w-full flex-col items-center justify-center gap-1 text-xs font-medium ${
    active ? "text-[var(--primary)]" : "text-[var(--muted)]"
  }`;

export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const moreActive = secondaryNav.some((item) => item.href === pathname);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <nav
      aria-label="Navigasi bawah"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div ref={rootRef} className="grid grid-cols-5">
        {primaryNav.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={tabClass(active)}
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
        <button
          ref={toggleRef}
          type="button"
          aria-expanded={open}
          aria-controls="menu-lainnya"
          onClick={() => setOpen((current) => !current)}
          className={tabClass(moreActive || open)}
        >
          <Ellipsis aria-hidden className="size-5" />
          Lainnya
        </button>
        {open ? (
          <div
            id="menu-lainnya"
            className="absolute bottom-full right-2 mb-2 w-48 overflow-hidden rounded-lg border border-[var(--border)] bg-white py-1 shadow-lg"
          >
            {secondaryNav.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`flex min-h-12 items-center gap-3 px-4 text-sm font-medium ${
                    active
                      ? "bg-[var(--primary-soft)] text-[var(--primary)]"
                      : ""
                  }`}
                >
                  <item.icon aria-hidden className="size-5" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        ) : null}
      </div>
    </nav>
  );
}
