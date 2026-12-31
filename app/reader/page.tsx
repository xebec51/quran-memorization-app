import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { Reader } from "@/components/reader/reader";
import { prisma } from "@/lib/db/prisma";

export const metadata: Metadata = { title: "Mushaf" };
export const dynamic = "force-dynamic";

const getChapters = unstable_cache(
  () =>
    prisma.quranChapter.findMany({
      orderBy: { id: "asc" },
      select: { id: true, nameTransliterated: true, nameArabic: true }
    }),
  ["quran-reader-chapters-v1"],
  { revalidate: 86_400, tags: ["quran-reader"] }
);

export default async function ReaderPage() {
  return <Reader chapters={await getChapters()} />;
}
