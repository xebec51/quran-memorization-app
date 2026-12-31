type HistoryPage<Package> = { items: Package[]; nextCursor: string | null };

type PackageLike = { packageId: string; questions: readonly unknown[] };

/**
 * Puts the package that was just assessed on top of the loaded history,
 * the order the server returns, without dropping older pages the user has
 * already loaded.
 */
export function mergeLatestHistoryPackage<Package extends PackageLike>(
  history: HistoryPage<Package>,
  latest: Package
): HistoryPage<Package> {
  const existing = history.items.find(
    (item) => item.packageId === latest.packageId
  );
  // Responses can arrive out of order; assessments are never removed, so
  // fewer questions means an older answer.
  if (existing && existing.questions.length > latest.questions.length) {
    return history;
  }

  const items = [
    latest,
    ...history.items.filter((item) => item.packageId !== latest.packageId)
  ];
  return {
    items,
    // The cursor names the last loaded package. If that one just moved to
    // the top, continue after the package that is now last.
    nextCursor:
      history.nextCursor === latest.packageId
        ? items[items.length - 1].packageId
        : history.nextCursor
  };
}
