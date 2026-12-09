import { afterEach, describe, expect, it, vi } from "vitest";
import { turnstileSiteKey, verifyTurnstile } from "@/lib/turnstile";

describe("Turnstile", () => {
  afterEach(() => {
    delete process.env.TURNSTILE_SITE_KEY;
    delete process.env.TURNSTILE_SECRET_KEY;
    vi.restoreAllMocks();
  });

  it("is off, and passes everything, unless both keys are set", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(turnstileSiteKey()).toBeNull();
    process.env.TURNSTILE_SECRET_KEY = "secret";
    // The page shows no widget without a site key, so a missing token mustn't be refused.
    expect(turnstileSiteKey()).toBeNull();
    expect(await verifyTurnstile(null)).toBe(true);
  });

  it("gives the site key and requires a token when both are set", async () => {
    process.env.TURNSTILE_SITE_KEY = "site";
    process.env.TURNSTILE_SECRET_KEY = "secret";
    expect(turnstileSiteKey()).toBe("site");
    expect(await verifyTurnstile(null)).toBe(false);
  });
});
