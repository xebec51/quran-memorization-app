import { describe, expect, it } from "vitest";
import { mergeLatestHistoryPackage } from "@/lib/memorization/stqhn/history";

const pkg = (packageId: string, count = 4) => ({
  packageId,
  questions: Array.from({ length: count }, (_, index) => index)
});

describe("mergeLatestHistoryPackage", () => {
  it("adds the first package to an empty history", () => {
    expect(
      mergeLatestHistoryPackage({ items: [], nextCursor: null }, pkg("a", 1))
    ).toEqual({ items: [pkg("a", 1)], nextCursor: null });
  });

  it("updates a package in place of its older version", () => {
    const history = { items: [pkg("a", 1), pkg("b")], nextCursor: "b" };
    expect(mergeLatestHistoryPackage(history, pkg("a", 2))).toEqual({
      items: [pkg("a", 2), pkg("b")],
      nextCursor: "b"
    });
  });

  it("moves the cursor when the last loaded package goes to the top", () => {
    const history = {
      items: [pkg("a"), pkg("b"), pkg("c", 1)],
      nextCursor: "c"
    };
    expect(mergeLatestHistoryPackage(history, pkg("c", 2))).toEqual({
      items: [pkg("c", 2), pkg("a"), pkg("b")],
      nextCursor: "b"
    });
  });

  it("ignores an older response that arrives late", () => {
    const history = { items: [pkg("a", 3)], nextCursor: null };
    expect(mergeLatestHistoryPackage(history, pkg("a", 2))).toBe(history);
  });
});
