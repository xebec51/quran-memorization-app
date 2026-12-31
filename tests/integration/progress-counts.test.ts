import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

/**
 * A package creates its four questions before any is answered. Proves the
 * progress figures (practice header and Analitik) only count questions the
 * user has assessed, and that "Halaman yang perlu perhatian" leaves out
 * pages that were always fluent.
 *
 * Requires a real Postgres with the full canonical Quran dataset loaded -
 * see tests/integration/setup-env.ts for how the URL is guarded.
 */
const connectionString =
  process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

const run = connectionString ? describe : describe.skip;

run("progress figures count assessed questions only", () => {
  const userId = `test-progress-${randomUUID().slice(0, 8)}`;

  afterAll(async () => {
    const { prisma } = await import("../../lib/db/prisma");
    await prisma.memorizationQuestion.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
  });

  it("ignores unanswered questions and always-fluent pages", async () => {
    const { prisma } = await import("../../lib/db/prisma");
    const { getCurrentPackage, getOrAllocateNextPackage, submitAssessment } =
      await import("../../lib/memorization/service");
    const { revealAllRemainingAyahs } =
      await import("../../lib/memorization/reveal/service");
    const { getAnalytics } =
      await import("../../lib/memorization/analytics/service");

    await prisma.user.create({
      data: {
        id: userId,
        email: `${userId}@example.test`,
        passwordHash: "x",
        name: "Progress Test User"
      }
    });
    const assess = async (questionId: string, bel: number) => {
      await revealAllRemainingAyahs(userId, questionId);
      await submitAssessment(userId, questionId, bel, 0);
    };
    const attempts = (data: Awaited<ReturnType<typeof getAnalytics>>) =>
      data.bandPerformance.reduce((sum, band) => sum + band.attempts, 0);

    // Freshly allocated: four questions exist, nothing has been tested.
    const pkg = await getOrAllocateNextPackage(userId);
    expect(pkg.questions).toHaveLength(4);
    expect(pkg.cycle.pagesTested).toBe(0);
    expect((await getCurrentPackage(userId))?.cycle.pagesTested).toBe(0);
    const untouched = await getAnalytics(userId);
    expect(untouched.pagesTested).toBe(0);
    expect(untouched.totalQuestions).toBe(0);
    expect(attempts(untouched)).toBe(0);

    // One missed, one fluent, two still open.
    await assess(pkg.questions[0].id, 1);
    await assess(pkg.questions[1].id, 0);
    expect((await getCurrentPackage(userId))?.cycle.pagesTested).toBe(2);
    const partial = await getAnalytics(userId);
    expect(partial.pagesTested).toBe(2);
    expect(partial.totalQuestions).toBe(2);
    expect(attempts(partial)).toBe(2);
    // A single miss lists the page; the fluent one stays out.
    expect(partial.weakestPages.map((page) => page.misses)).toEqual([1]);

    // The next package starts from what was assessed, not from its own four.
    await assess(pkg.questions[2].id, 0);
    await assess(pkg.questions[3].id, 1);
    const second = await getOrAllocateNextPackage(userId);
    expect(second.packageNumber).toBe(2);
    expect(second.cycle.pagesTested).toBe(4);

    // Test the same four pages again in a later cycle: the first two are
    // fluent this time, the last two are never answered.
    const rows = await prisma.memorizationQuestion.findMany({
      where: { packageId: pkg.id },
      orderBy: { orderInPackage: "asc" }
    });
    const { plan, seed } = await prisma.memorizationCycle.findFirstOrThrow({
      where: { userId }
    });
    const laterCycle = await prisma.memorizationCycle.create({
      data: { userId, cycleNumber: 2, seed, plan: plan as object }
    });
    for (const [index, row] of rows.entries()) {
      const copy = await prisma.memorizationQuestion.create({
        data: {
          ...row,
          id: randomUUID(),
          cycleId: laterCycle.id,
          packageId: null,
          orderInPackage: null,
          revealedVersesJson: row.revealedVersesJson as object
        }
      });
      if (index < 2) {
        await prisma.questionAssessment.create({
          data: { userId, questionId: copy.id, assessment: "CORRECT" }
        });
      }
    }

    // Page 1 was missed once in two tries. Page 2 was fluent twice, page 3
    // once. Page 4 was missed, and its unanswered second question is not a
    // try. Equal misses, so the page assessed last comes first.
    expect((await getAnalytics(userId)).weakestPages).toEqual([
      { page: rows[0].primaryPageNumber, attempts: 2, hints: 0, misses: 1 },
      { page: rows[3].primaryPageNumber, attempts: 1, hints: 0, misses: 1 }
    ]);
  });
});
