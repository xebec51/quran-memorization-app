import "server-only";
import { prisma } from "@/lib/db/prisma";
import { measureServerTiming } from "@/lib/performance/timing";
import { scopeLabel } from "../cycle/plan";
import type { CyclePlan } from "../types";

type BandPerformanceRow = {
  band: "A" | "B" | "C";
  attempts: number;
  hints: number;
  correct: number;
};

type WeakestPageRow = {
  page: number;
  attempts: number;
  hints: number;
  misses: number;
};

export async function getAnalytics(userId: string) {
  return measureServerTiming("analytics_query", async () => {
    const cycle = await prisma.memorizationCycle.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { id: true, cycleNumber: true, scope: true, plan: true }
    });

    const [
      pagesTested,
      packagesCompleted,
      assessments,
      hints,
      bandRows,
      weakestRows,
      recentPackages
    ] = await Promise.all([
      cycle
        ? prisma.memorizationQuestion.count({
            where: { cycleId: cycle.id, assessment: { isNot: null } }
          })
        : Promise.resolve(0),
      cycle
        ? prisma.memorizationPackage.count({
            where: { cycleId: cycle.id, state: "COMPLETED" }
          })
        : Promise.resolve(0),
      // This whole page tells the story of 604-page cycle progress, and a
      // question sourced from an external bank (STQHN 2025 - see
      // stqhnQuestionId on MemorizationQuestion) was never part of that
      // cycle. Mixing it in would silently skew every metric below with
      // attempts/hints that don't belong to the rotation these views
      // describe - STQHN gets its own summary on its own page instead
      // (lib/memorization/stqhn/service.ts) - so every query in this
      // Promise.all that reads MemorizationQuestion, directly or via a
      // relation, is scoped to cycleId IS NOT NULL, same as
      // pagesTested/packagesCompleted above.
      //
      // A package creates its four questions up front, so a question row on
      // its own says nothing about the user. Only assessed questions count
      // here (inner join on QuestionAssessment); including unanswered ones
      // would inflate progress and drag every fluency percentage down.
      prisma.questionAssessment.groupBy({
        by: ["assessment"],
        where: { userId, question: { cycleId: { not: null } } },
        _count: { assessment: true }
      }),
      prisma.hintEvent.groupBy({
        by: ["type"],
        where: { userId, question: { cycleId: { not: null } } },
        _count: { type: true }
      }),
      prisma.$queryRaw<BandPerformanceRow[]>`
        SELECT
          question."juzBand"::text AS "band",
          COUNT(DISTINCT question."id")::int AS "attempts",
          COUNT(hint."id")::int AS "hints",
          COUNT(DISTINCT CASE WHEN assessment."assessment" = 'CORRECT' THEN question."id" END)::int AS "correct"
        FROM "MemorizationQuestion" AS question
        INNER JOIN "QuestionAssessment" AS assessment ON assessment."questionId" = question."id"
        LEFT JOIN "HintEvent" AS hint ON hint."questionId" = question."id"
        WHERE question."userId" = ${userId} AND question."cycleId" IS NOT NULL
        GROUP BY question."juzBand"
      `,
      // One miss is enough to list a page: a cycle tests each page only once,
      // so asking for more would leave this empty until the next cycle. Ties
      // are therefore common, and the latest result goes first.
      prisma.$queryRaw<WeakestPageRow[]>`
        SELECT
          question."primaryPageNumber"::int AS "page",
          COUNT(DISTINCT question."id")::int AS "attempts",
          COUNT(hint."id")::int AS "hints",
          COUNT(DISTINCT CASE WHEN assessment."assessment" IN ('MISSED', 'PARTIAL') THEN question."id" END)::int AS "misses"
        FROM "MemorizationQuestion" AS question
        INNER JOIN "QuestionAssessment" AS assessment ON assessment."questionId" = question."id"
        LEFT JOIN "HintEvent" AS hint ON hint."questionId" = question."id"
        WHERE question."userId" = ${userId} AND question."cycleId" IS NOT NULL
        GROUP BY question."primaryPageNumber"
        HAVING COUNT(DISTINCT CASE WHEN assessment."assessment" IN ('MISSED', 'PARTIAL') THEN question."id" END) > 0
        ORDER BY (
          COUNT(DISTINCT CASE WHEN assessment."assessment" IN ('MISSED', 'PARTIAL') THEN question."id" END) + COUNT(hint."id")
        ) DESC, MAX(assessment."createdAt") DESC
        LIMIT 8
      `,
      prisma.memorizationPackage.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          packageNumber: true,
          state: true,
          createdAt: true,
          questions: {
            select: {
              assessment: { select: { assessment: true } },
              _count: { select: { hintEvents: true } }
            }
          }
        }
      })
    ]);

    const bandPerformance = (["A", "B", "C"] as const).map((band) => {
      const row = bandRows.find((item) => item.band === band);
      return {
        band,
        attempts: row?.attempts ?? 0,
        hints: row?.hints ?? 0,
        correct: row?.correct ?? 0
      };
    });

    const plan = cycle?.plan as unknown as CyclePlan | undefined;

    return {
      cycleNumber: cycle?.cycleNumber ?? 1,
      scopeLabel: cycle ? scopeLabel(cycle.scope) : "30 Juz",
      pagesTested,
      targetPages: plan?.targetPageCount ?? 604,
      packagesCompleted,
      packagesPerCycle: plan?.packages.length ?? 151,
      totalQuestions: assessments.reduce(
        (sum, item) => sum + item._count.assessment,
        0
      ),
      assessmentDistribution: [
        {
          assessment: "CORRECT",
          count:
            assessments.find((item) => item.assessment === "CORRECT")?._count
              .assessment ?? 0
        },
        {
          // PARTIAL only exists on legacy rows. It belongs to the same
          // user-facing "Belum Lancar" classification as MISSED.
          assessment: "MISSED",
          count: assessments
            .filter((item) => item.assessment !== "CORRECT")
            .reduce((sum, item) => sum + item._count.assessment, 0)
        }
      ].filter((item) => item.count > 0),
      hintUsage: hints.map((item) => ({
        type: item.type,
        count: item._count.type
      })),
      bandPerformance,
      weakestPages: weakestRows.map((row) => ({
        page: row.page,
        attempts: row.attempts,
        hints: row.hints,
        misses: row.misses
      })),
      recentPackages: recentPackages.map((pkg) => ({
        id: pkg.id,
        packageNumber: pkg.packageNumber,
        state: pkg.state,
        createdAt: pkg.createdAt,
        questions: pkg.questions.length,
        assessed: pkg.questions.filter((question) => question.assessment)
          .length,
        hints: pkg.questions.reduce(
          (sum, question) => sum + question._count.hintEvents,
          0
        )
      }))
    };
  });
}
