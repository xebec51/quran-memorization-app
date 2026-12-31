import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { productConfig } from "@/lib/config";
import { prisma } from "@/lib/db/prisma";
import { measureServerTiming } from "@/lib/performance/timing";
import { deriveAssessment } from "./assessment";
import { createCyclePlan, scopeLabel } from "./cycle/plan";
import { CryptoRandomSource, SeededRandomSource } from "./random";
import { generateQuestionSource, nextBucket } from "./question/generator";
import { computeRevealBoundariesBulk } from "./reveal/service";
import {
  alreadyAssessedError,
  hintLimitError,
  notFoundError,
  revealIncompleteError
} from "./errors";
import { retrySerialization } from "./persistence-retry";
import type {
  AssessmentMutationResult,
  CyclePlan,
  HintCounts,
  HintMutationResult,
  HintType,
  MemorizationScope,
  PublicHint,
  PublicQuestion,
  QuranWordRef,
  RevealedAyah
} from "./types";
import {
  assertHintLimit,
  projectExtensionHint,
  projectJuzHint,
  projectNextVerseHint,
  projectSurahHint
} from "./hint/service";

const publicQuestionSelect = {
  id: true,
  orderInPackage: true,
  visibleFragmentText: true,
  maxExtensionCount: true,
  maxNextVerseCount: true,
  revealedAyahCount: true,
  revealTotalAyahCount: true,
  revealedVersesJson: true,
  hintEvents: {
    select: { type: true, payload: true },
    orderBy: { createdAt: "asc" }
  },
  assessment: {
    select: { assessment: true, belCount: true, tuntunCount: true }
  }
} satisfies Prisma.MemorizationQuestionSelect;

const packageDtoSelect = {
  id: true,
  packageNumber: true,
  state: true,
  cycleId: true,
  cycle: {
    select: {
      id: true,
      cycleNumber: true,
      scope: true,
      plan: true,
      state: true,
      _count: {
        select: {
          // Assessed only: a package's questions exist before any is answered.
          questions: { where: { assessment: { isNot: null } } }
        }
      }
    }
  },
  questions: {
    orderBy: { orderInPackage: "asc" },
    select: publicQuestionSelect
  }
} satisfies Prisma.MemorizationPackageSelect;

const cycleForAllocationSelect = {
  id: true,
  cycleNumber: true,
  scope: true,
  state: true,
  plan: true,
  nextPackageNo: true
} satisfies Prisma.MemorizationCycleSelect;

const hintQuestionSelect = {
  id: true,
  state: true,
  juzNumber: true,
  surahId: true,
  anchorVerseId: true,
  visibleWordCount: true,
  maxExtensionCount: true,
  maxNextVerseCount: true,
  hintEvents: {
    select: {
      type: true,
      ordinal: true,
      payload: true
    }
  }
} satisfies Prisma.MemorizationQuestionSelect;

const quranWordRefSelect = {
  id: true,
  verseId: true,
  verseKey: true,
  position: true,
  globalOrder: true,
  pageNumber: true,
  lineNumber: true,
  textUthmani: true,
  verse: {
    select: {
      chapterId: true,
      verseNumber: true,
      juzNumber: true
    }
  }
} satisfies Prisma.QuranWordSelect;

const extensionWordSelect = {
  position: true,
  textUthmani: true
} satisfies Prisma.QuranWordSelect;

export async function getOrAllocateNextPackage(
  userId: string,
  scope: MemorizationScope = "THIRTY_JUZ"
) {
  return measureServerTiming("next_package", async () => {
    const existing = await findExistingPackage(prisma, userId, scope);
    if (existing) return packageDtoFromRecord(existing);

    return retrySerialization(async () =>
      prisma.$transaction(
        async (tx) => {
          const existingInsideTransaction = await findExistingPackage(
            tx,
            userId,
            scope
          );
          if (existingInsideTransaction)
            return packageDtoFromRecord(existingInsideTransaction);

          let cycle = await tx.memorizationCycle.findFirst({
            where: { userId, scope, state: "ACTIVE" },
            orderBy: { cycleNumber: "desc" },
            select: cycleForAllocationSelect
          });

          if (!cycle) {
            const lastCycle = await tx.memorizationCycle.findFirst({
              where: { userId, scope },
              orderBy: { cycleNumber: "desc" },
              select: { cycleNumber: true }
            });
            cycle = await createCycle(
              tx,
              userId,
              scope,
              (lastCycle?.cycleNumber ?? 0) + 1
            );
          }

          if (cycle.nextPackageNo > packagesInPlan(cycle.plan)) {
            await tx.memorizationCycle.update({
              where: { id: cycle.id },
              data: { state: "COMPLETED", completedAt: new Date() },
              select: { id: true }
            });
            cycle = await createCycle(tx, userId, scope, cycle.cycleNumber + 1);
          }

          return allocatePackage(tx, userId, cycle);
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          timeout: 20_000
        }
      )
    );
  });
}

export async function getCurrentPackage(
  userId: string,
  scope?: MemorizationScope
) {
  return measureServerTiming("current_package", async () => {
    const pkg = await findExistingPackage(prisma, userId, scope);
    return pkg ? packageDtoFromRecord(pkg) : null;
  });
}

export async function requestQuestionHint(
  userId: string,
  questionId: string,
  type: HintType
): Promise<HintMutationResult> {
  return measureServerTiming("hint_request", async () =>
    retrySerialization(async () =>
      prisma.$transaction(
        async (tx) => {
          const question = await tx.memorizationQuestion.findFirst({
            where: { id: questionId, userId },
            select: hintQuestionSelect
          });
          if (!question) throw notFoundError();
          if (question.state === "ASSESSED") throw alreadyAssessedError();

          const counts = hintCountsFromEvents(question.hintEvents);
          const existingOfType = question.hintEvents.find(
            (event) => event.type === type
          );
          if ((type === "JUZ" || type === "SURAH") && existingOfType) {
            return hintMutationResult(
              question,
              counts,
              publicHintFromPayload(existingOfType.payload)
            );
          }

          assertHintLimit(type, counts[type]);
          const ordinal = counts[type] + 1;

          if (type === "JUZ") {
            const payload = projectJuzHint(question.juzNumber);
            await createHintEvent(
              tx,
              userId,
              questionId,
              type,
              ordinal,
              payload
            );
            const nextCounts = incrementHintCount(counts, type);
            return hintMutationResult(question, nextCounts, payload);
          }

          if (type === "SURAH") {
            const chapter = await tx.quranChapter.findUniqueOrThrow({
              where: { id: question.surahId },
              select: { nameTransliterated: true, nameArabic: true }
            });
            const payload = projectSurahHint(
              `${chapter.nameTransliterated} (${chapter.nameArabic})`
            );
            await createHintEvent(
              tx,
              userId,
              questionId,
              type,
              ordinal,
              payload
            );
            const nextCounts = incrementHintCount(counts, type);
            return hintMutationResult(question, nextCounts, payload);
          }

          if (type === "EXTEND_FRAGMENT") {
            const verseWords = await wordsForExtension(
              tx,
              question.anchorVerseId
            );
            const safeVisibleCount = Math.min(
              question.visibleWordCount + 2,
              verseWords.length
            );
            const payload = projectExtensionHint({
              ordinal,
              visibleWords: verseWords.slice(0, safeVisibleCount)
            });
            await tx.memorizationQuestion.update({
              where: { id: question.id },
              data: {
                visibleWordCount: safeVisibleCount,
                visibleFragmentText: payload.text
              },
              select: { id: true }
            });
            await createHintEvent(
              tx,
              userId,
              questionId,
              type,
              ordinal,
              payload
            );
            const nextCounts = incrementHintCount(counts, type);
            return hintMutationResult(
              question,
              nextCounts,
              payload,
              payload.text
            );
          }

          const anchor = await tx.quranVerse.findUniqueOrThrow({
            where: { id: question.anchorVerseId },
            select: { globalOrder: true }
          });
          const nextVerse = await tx.quranVerse.findFirst({
            where: { globalOrder: anchor.globalOrder + ordinal },
            orderBy: { globalOrder: "asc" },
            select: { verseKey: true, textUthmani: true }
          });
          if (!nextVerse)
            throw hintLimitError(
              "Tidak ada ayat berikutnya untuk ditampilkan."
            );
          const payload = projectNextVerseHint({
            ordinal,
            verseKey: nextVerse.verseKey,
            textUthmani: nextVerse.textUthmani
          });
          await createHintEvent(tx, userId, questionId, type, ordinal, payload);
          const nextCounts = incrementHintCount(counts, type);
          return hintMutationResult(question, nextCounts, payload);
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          timeout: 15_000
        }
      )
    )
  );
}

export async function submitAssessment(
  userId: string,
  questionId: string,
  belCount: number,
  tuntunCount: number
): Promise<AssessmentMutationResult> {
  const assessment = deriveAssessment(belCount, tuntunCount);
  return measureServerTiming("assessment_request", async () =>
    retrySerialization(async () =>
      prisma.$transaction(
        async (tx) => {
          const question = await tx.memorizationQuestion.findFirst({
            where: { id: questionId, userId },
            select: {
              id: true,
              packageId: true,
              revealedAyahCount: true,
              revealTotalAyahCount: true,
              assessment: {
                select: { assessment: true, belCount: true, tuntunCount: true }
              }
            }
          });
          if (!question) throw notFoundError();
          // Self-assessment is only meaningful once the user has actually
          // seen the whole answer - never allow grading, or (by extension,
          // enforced client-side) moving on to another question, before
          // the full reveal for this question has completed.
          if (question.revealedAyahCount < question.revealTotalAyahCount) {
            throw revealIncompleteError();
          }

          // Once assessed, immutable: a retry with the SAME bel/tuntun
          // pair is a no-op idempotent replay (double-click, network
          // retry), but a DIFFERENT pair means the caller's own record of
          // what it submitted disagrees with what is already saved - that
          // is a conflict, not a silent overwrite of graded history.
          if (question.assessment) {
            if (
              question.assessment.belCount === belCount &&
              question.assessment.tuntunCount === tuntunCount
            ) {
              const packageCompleted = await completePackageIfReady(
                tx,
                question.packageId
              );
              return {
                questionId,
                assessment: question.assessment.assessment,
                belCount,
                tuntunCount,
                packageCompleted
              };
            }
            throw alreadyAssessedError();
          }

          await tx.questionAssessment.create({
            data: { userId, questionId, assessment, belCount, tuntunCount },
            select: { id: true }
          });
          await tx.memorizationQuestion.update({
            where: { id: questionId },
            data: { state: "ASSESSED" },
            select: { id: true }
          });

          const packageCompleted = await completePackageIfReady(
            tx,
            question.packageId
          );
          return {
            questionId,
            assessment,
            belCount,
            tuntunCount,
            packageCompleted
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          timeout: 15_000
        }
      )
    )
  );
}

/**
 * Where the user left off, for the signed-in home page: the open package that
 * /memorization would resume, or else the last one finished. Null before the
 * first package.
 */
export async function getPracticeOverview(userId: string) {
  return measureServerTiming("practice_overview", async () => {
    const pkg = await prisma.memorizationPackage.findFirst({
      where: { userId },
      // IN_PROGRESS is declared before COMPLETED, so an open package wins.
      orderBy: [{ state: "asc" }, { createdAt: "desc" }],
      select: {
        packageNumber: true,
        state: true,
        cycle: packageDtoSelect.cycle,
        questions: { select: { assessment: { select: { id: true } } } }
      }
    });
    if (!pkg) return null;
    return {
      scopeLabel: scopeLabel(pkg.cycle.scope),
      cycleNumber: pkg.cycle.cycleNumber,
      packageNumber: pkg.packageNumber,
      inProgress: pkg.state === "IN_PROGRESS",
      assessedCount: pkg.questions.filter((question) => question.assessment)
        .length,
      questionCount: pkg.questions.length,
      pagesTested: pkg.cycle._count.questions,
      targetPages: targetPageCountFromPlan(pkg.cycle.plan)
    };
  });
}

async function findExistingPackage(
  tx: Prisma.TransactionClient | typeof prisma,
  userId: string,
  scope?: MemorizationScope
) {
  return tx.memorizationPackage.findFirst({
    where: {
      userId,
      state: "IN_PROGRESS",
      ...(scope ? { cycle: { scope } } : {})
    },
    orderBy: { createdAt: "desc" },
    select: packageDtoSelect
  });
}

async function createCycle(
  tx: Prisma.TransactionClient,
  userId: string,
  scope: MemorizationScope,
  cycleNumber: number
) {
  const pages = await tx.quranPage.findMany({
    select: { pageNumber: true, juzBand: true },
    orderBy: { pageNumber: "asc" }
  });
  if (pages.length !== productConfig.mushafPages) {
    throw new Error(
      "Data Quran belum lengkap. Jalankan sinkronisasi terlebih dahulu."
    );
  }
  const seed = randomBytes(16).toString("hex");
  const plan = createCyclePlan(
    pages,
    seed,
    new SeededRandomSource(seed),
    scope
  );
  return tx.memorizationCycle.create({
    data: {
      userId,
      cycleNumber,
      scope,
      seed,
      plan: plan as unknown as Prisma.InputJsonValue
    },
    select: cycleForAllocationSelect
  });
}

async function allocatePackage(
  tx: Prisma.TransactionClient,
  userId: string,
  cycle: CycleForAllocation
) {
  return measureServerTiming("package_allocate", async () => {
    const plan = cycle.plan as unknown as CyclePlan;
    const planPackage = plan.packages[cycle.nextPackageNo - 1];
    if (!planPackage) throw new Error("Paket siklus tidak ditemukan.");

    const pkg = await tx.memorizationPackage.create({
      data: {
        userId,
        cycleId: cycle.id,
        packageNumber: cycle.nextPackageNo
      },
      select: { id: true, packageNumber: true, state: true }
    });

    const wordsByPage = await wordRefsForPackagePages(
      tx,
      planPackage.questions.map((question) => question.pageNumber)
    );
    const previouslyTestedAnchorVerseIds =
      await anchorVerseIdsAlreadyTestedByUser(
        tx,
        userId,
        planPackage.questions.map((question) => question.pageNumber)
      );

    const sources = planPackage.questions.map((planned, index) => {
      const words = wordsByPage.get(planned.pageNumber);
      if (!words)
        throw new Error(`Words for page ${planned.pageNumber} were not loaded`);
      return generateQuestionSource({
        primaryPageNumber: planned.pageNumber,
        assignedBand: planned.juzBand,
        words,
        preferredBucket: nextBucket(index),
        previouslyTestedAnchorVerseIds,
        rng: new CryptoRandomSource()
      });
    });

    // One batched call (2 queries total) instead of looping a
    // per-question lookup (up to 3 queries each, up to 12 for a
    // 4-question package) - see computeRevealBoundariesBulk.
    const boundaries = await computeRevealBoundariesBulk(tx, sources);

    const questionRows: GeneratedQuestionRow[] = sources.map(
      (source, index) => ({
        id: randomUUID(),
        userId,
        cycleId: cycle.id,
        packageId: pkg.id,
        orderInPackage: index + 1,
        primaryPageNumber: source.primaryPageNumber,
        juzNumber: source.juzNumber,
        juzBand: source.juzBand,
        surahId: source.surahId,
        anchorVerseId: source.anchorVerseId,
        anchorVerseKey: source.anchorVerseKey,
        pagePositionBucket: source.pagePositionBucket,
        fragmentStartWordId: source.fragmentStartWordId,
        initialWordCount: source.initialWordCount,
        visibleWordCount: source.visibleWordCount,
        visibleFragmentText: source.fragmentText,
        maxExtensionCount: productConfig.extensionLimit,
        maxNextVerseCount: productConfig.nextVerseLimit,
        revealBoundaryVerseId: boundaries[index].boundaryVerseId,
        revealTotalAyahCount: boundaries[index].totalAyahCount,
        revealedVersesJson: [] as unknown as Prisma.InputJsonValue
      })
    );
    await tx.memorizationQuestion.createMany({ data: questionRows });

    await tx.memorizationCycle.update({
      where: { id: cycle.id },
      data: { nextPackageNo: cycle.nextPackageNo + 1 },
      select: { id: true }
    });

    return {
      id: pkg.id,
      packageNumber: pkg.packageNumber,
      state: pkg.state,
      cycle: {
        id: cycle.id,
        cycleNumber: cycle.cycleNumber,
        scope: cycle.scope,
        state: cycle.state,
        // A package is only allocated once every earlier one in its cycle is
        // fully assessed, and none of its own questions are yet.
        pagesTested: pagesTestedThroughPackage(plan, cycle.nextPackageNo - 1),
        targetPages: plan.targetPageCount
      },
      questions: questionRows.map((question) =>
        publicQuestionFromGeneratedRow(question, questionRows.length)
      ),
      activeQuestionId: questionRows[0]?.id ?? null
    };
  });
}

function packageDtoFromRecord(pkg: PackageForDto) {
  const questions = pkg.questions.map((question) =>
    publicQuestionFromRecord(question, pkg.questions.length)
  );
  return {
    id: pkg.id,
    packageNumber: pkg.packageNumber,
    state: pkg.state,
    cycle: {
      id: pkg.cycle.id,
      cycleNumber: pkg.cycle.cycleNumber,
      scope: pkg.cycle.scope,
      state: pkg.cycle.state,
      pagesTested: pkg.cycle._count.questions,
      targetPages: targetPageCountFromPlan(pkg.cycle.plan)
    },
    questions,
    activeQuestionId:
      questions.find((question) => question.assessment === null)?.id ?? null
  };
}

function publicQuestionFromRecord(
  question: QuestionForPublicDto,
  totalQuestions: number
): PublicQuestion {
  const counts = hintCountsFromEvents(question.hintEvents);
  const revealedAyahCount = question.revealedAyahCount;
  const totalAyahCount = question.revealTotalAyahCount;
  // orderInPackage is only nullable at the schema level to accommodate
  // questions with no package at all (STQHN 2025 - see stqhnQuestionId);
  // this function only ever runs on questions fetched as part of a real
  // package's own questions relation, which always have one.
  if (question.orderInPackage === null) {
    throw new Error(
      `Package question ${question.id} is missing orderInPackage - data integrity problem, not a user error.`
    );
  }
  return {
    id: question.id,
    order: question.orderInPackage,
    totalQuestions,
    fragmentText: question.visibleFragmentText,
    availableHints: availableHintsFromCounts(question, counts),
    hints: question.hintEvents.map((event) => ({
      type: event.type,
      text: (event.payload as unknown as PublicHint).text
    })),
    reveal: {
      revealedAyahCount,
      totalAyahCount,
      isComplete: revealedAyahCount >= totalAyahCount,
      verses: question.revealedVersesJson as unknown as RevealedAyah[]
    },
    assessment: question.assessment?.assessment ?? null,
    belCount: question.assessment?.belCount ?? null,
    tuntunCount: question.assessment?.tuntunCount ?? null
  };
}

function publicQuestionFromGeneratedRow(
  question: GeneratedQuestionRow,
  totalQuestions: number
): PublicQuestion {
  return {
    id: question.id,
    order: question.orderInPackage,
    totalQuestions,
    fragmentText: question.visibleFragmentText,
    availableHints: availableHintsFromCounts(question, emptyHintCounts()),
    hints: [],
    reveal: {
      revealedAyahCount: 0,
      totalAyahCount: question.revealTotalAyahCount,
      isComplete: false,
      verses: []
    },
    assessment: null,
    belCount: null,
    tuntunCount: null
  };
}

async function wordRefsForPackagePages(
  tx: Prisma.TransactionClient,
  pageNumbers: readonly number[]
): Promise<Map<number, QuranWordRef[]>> {
  const uniquePageNumbers = [...new Set(pageNumbers)];
  const pageWords = await tx.quranWord.findMany({
    where: { pageNumber: { in: uniquePageNumbers }, charTypeName: "word" },
    orderBy: [{ pageNumber: "asc" }, { globalOrder: "asc" }],
    select: quranWordRefSelect
  });

  const verseIdsByPage = new Map<number, Set<number>>();
  for (const word of pageWords) {
    const verseIds = verseIdsByPage.get(word.pageNumber) ?? new Set<number>();
    verseIds.add(word.verseId);
    verseIdsByPage.set(word.pageNumber, verseIds);
  }

  const allVerseIds = [...new Set(pageWords.map((word) => word.verseId))];
  const fullVerseWords = await tx.quranWord.findMany({
    where: { verseId: { in: allVerseIds }, charTypeName: "word" },
    orderBy: [{ verseId: "asc" }, { position: "asc" }],
    select: quranWordRefSelect
  });

  const result = new Map<number, QuranWordRef[]>();
  for (const pageNumber of uniquePageNumbers) {
    const verseIds = verseIdsByPage.get(pageNumber) ?? new Set<number>();
    result.set(
      pageNumber,
      fullVerseWords.filter((word) => verseIds.has(word.verseId)).map(toWordRef)
    );
  }
  return result;
}

async function anchorVerseIdsAlreadyTestedByUser(
  tx: Prisma.TransactionClient,
  userId: string,
  pageNumbers: readonly number[]
) {
  const rows = await tx.memorizationQuestion.findMany({
    where: {
      userId,
      primaryPageNumber: { in: [...new Set(pageNumbers)] }
    },
    select: { anchorVerseId: true }
  });
  return new Set(rows.map((row) => row.anchorVerseId));
}

async function wordsForExtension(
  tx: Prisma.TransactionClient,
  verseId: number
) {
  return tx.quranWord.findMany({
    where: { verseId, charTypeName: "word" },
    orderBy: { position: "asc" },
    select: extensionWordSelect
  });
}

function toWordRef(word: QuranWordWithVerse): QuranWordRef {
  return {
    id: word.id,
    verseId: word.verseId,
    verseKey: word.verseKey,
    chapterId: word.verse.chapterId,
    verseNumber: word.verse.verseNumber,
    juzNumber: word.verse.juzNumber,
    pageNumber: word.pageNumber,
    position: word.position,
    globalOrder: word.globalOrder,
    lineNumber: word.lineNumber,
    textUthmani: word.textUthmani
  };
}

async function createHintEvent(
  tx: Prisma.TransactionClient,
  userId: string,
  questionId: string,
  type: HintType,
  ordinal: number,
  payload: PublicHint
) {
  await tx.hintEvent.create({
    data: { userId, questionId, type, ordinal, payload },
    select: { id: true }
  });
}

function hintMutationResult(
  question: HintQuestion,
  hintCounts: HintCounts,
  hint: PublicHint,
  fragmentText?: string
) {
  return {
    questionId: question.id,
    hint,
    availableHints: availableHintsFromCounts(question, hintCounts),
    hintCounts,
    ...(fragmentText ? { fragmentText } : {})
  } satisfies HintMutationResult;
}

function availableHintsFromCounts(
  question: { maxExtensionCount: number; maxNextVerseCount: number },
  counts: HintCounts
) {
  return {
    juz: counts.JUZ < 1,
    surah: counts.SURAH < 1,
    extendFragment: counts.EXTEND_FRAGMENT < question.maxExtensionCount,
    nextVerse: counts.NEXT_VERSE < question.maxNextVerseCount
  };
}

function hintCountsFromEvents(events: readonly { type: HintType }[]) {
  const counts = emptyHintCounts();
  for (const event of events) counts[event.type] += 1;
  return counts;
}

function emptyHintCounts(): HintCounts {
  return {
    JUZ: 0,
    SURAH: 0,
    EXTEND_FRAGMENT: 0,
    NEXT_VERSE: 0
  };
}

function incrementHintCount(counts: HintCounts, type: HintType) {
  return { ...counts, [type]: counts[type] + 1 };
}

function publicHintFromPayload(payload: Prisma.JsonValue) {
  return payload as unknown as PublicHint;
}

/**
 * A question sourced from an external bank (STQHN 2025 - see
 * stqhnQuestionId on MemorizationQuestion) has no packageId at all, since
 * it is not part of the 604-page cycle plan - there is no package to
 * possibly complete, so a null packageId is a no-op rather than a lookup
 * error.
 */
async function completePackageIfReady(
  tx: Prisma.TransactionClient,
  packageId: string | null
) {
  if (!packageId) return false;
  // Single round trip instead of 3 (two counts + a separate package fetch):
  // a package is tiny (normally 4 questions, with a possible shorter final
  // scope-cycle package), so pulling assessment presence inline is cheap on
  // the hot assessment path.
  const pkg = await tx.memorizationPackage.findUniqueOrThrow({
    where: { id: packageId },
    select: {
      state: true,
      cycleId: true,
      packageNumber: true,
      cycle: { select: { plan: true } },
      questions: { select: { assessment: { select: { id: true } } } }
    }
  });
  const questionCount = pkg.questions.length;
  const assessedCount = pkg.questions.filter(
    (question) => question.assessment
  ).length;
  if (questionCount === 0 || assessedCount !== questionCount) return false;
  if (pkg.state === "COMPLETED") return true;

  await tx.memorizationPackage.update({
    where: { id: packageId },
    data: { state: "COMPLETED", completedAt: new Date() },
    select: { id: true }
  });

  if (pkg.packageNumber === packagesInPlan(pkg.cycle.plan)) {
    const inProgressPackages = await tx.memorizationPackage.count({
      where: { cycleId: pkg.cycleId, state: "IN_PROGRESS" }
    });
    if (inProgressPackages === 0) {
      await tx.memorizationCycle.update({
        where: { id: pkg.cycleId },
        data: { state: "COMPLETED", completedAt: new Date() },
        select: { id: true }
      });
    }
  }

  return true;
}

type QuestionForPublicDto = Prisma.MemorizationQuestionGetPayload<{
  select: typeof publicQuestionSelect;
}>;

type PackageForDto = Prisma.MemorizationPackageGetPayload<{
  select: typeof packageDtoSelect;
}>;

type CycleForAllocation = Prisma.MemorizationCycleGetPayload<{
  select: typeof cycleForAllocationSelect;
}>;

type HintQuestion = Prisma.MemorizationQuestionGetPayload<{
  select: typeof hintQuestionSelect;
}>;

type QuranWordWithVerse = Prisma.QuranWordGetPayload<{
  select: typeof quranWordRefSelect;
}>;

type GeneratedQuestionRow = Prisma.MemorizationQuestionCreateManyInput & {
  id: string;
  orderInPackage: number;
  visibleFragmentText: string;
  maxExtensionCount: number;
  maxNextVerseCount: number;
  revealBoundaryVerseId: number;
  revealTotalAyahCount: number;
};

function packagesInPlan(planValue: Prisma.JsonValue) {
  return (planValue as unknown as CyclePlan).packages.length;
}

function targetPageCountFromPlan(planValue: Prisma.JsonValue) {
  return (planValue as unknown as CyclePlan).targetPageCount;
}

function pagesTestedThroughPackage(plan: CyclePlan, packageNumber: number) {
  return plan.packages
    .slice(0, packageNumber)
    .reduce((sum, pkg) => sum + pkg.questions.length, 0);
}
