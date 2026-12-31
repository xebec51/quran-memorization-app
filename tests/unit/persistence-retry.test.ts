import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { retrySerialization } from "@/lib/memorization/persistence-retry";

vi.mock("server-only", () => ({}));

/** The shape Prisma 7 + adapter-pg throws when a $queryRaw fails. */
function rawQueryError(originalCode: string) {
  const driverAdapterError = Object.assign(new Error("DriverAdapterError"), {
    cause: { originalCode }
  });
  return new Prisma.PrismaClientKnownRequestError("Raw query failed.", {
    code: "P2010",
    clientVersion: "test",
    meta: { driverAdapterError }
  });
}

describe("retrySerialization", () => {
  it.each(["40001", "40P01"])(
    "retries a raw query that failed with %s",
    async (code) => {
      const fn = vi
        .fn<() => Promise<string>>()
        .mockRejectedValueOnce(rawQueryError(code))
        .mockResolvedValue("ok");
      await expect(retrySerialization(fn)).resolves.toBe("ok");
      expect(fn).toHaveBeenCalledTimes(2);
    }
  );

  it("does not retry a raw query that failed for another reason", async () => {
    const error = rawQueryError("42P01");
    const fn = vi.fn<() => Promise<string>>().mockRejectedValue(error);
    await expect(retrySerialization(fn)).rejects.toBe(error);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
