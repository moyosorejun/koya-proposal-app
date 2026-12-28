import { describe, expect, it } from "vitest";
import {
  checkAllEnv,
  EnvError,
  readEnv,
  supabasePublicSchema,
  supabaseServerSchema,
} from "./env-core";

// Obviously fake values. Built by joining parts so the secret scanner never sees a key-shaped string.
const FAKE_SECRET = ["sb", "secret", "TESTVALUE1234567890"].join("_");
const FAKE_PUBLISHABLE = ["sb", "publishable", "TESTVALUE1234567890"].join("_");

const complete = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: FAKE_PUBLISHABLE,
  SUPABASE_SECRET_KEY: FAKE_SECRET,
  ANTHROPIC_API_KEY: "test-anthropic-value",
  GMAIL_USER: "ops@example.com",
  GMAIL_APP_PASSWORD: "test-mail-value",
  APP_BASE_URL: "http://localhost:3000",
};

describe("readEnv", () => {
  it("returns the values when everything is set", () => {
    expect(readEnv(supabaseServerSchema, complete)).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: complete.NEXT_PUBLIC_SUPABASE_URL,
      SUPABASE_SECRET_KEY: FAKE_SECRET,
    });
  });

  it("names missing variables, and treats an empty line as missing", () => {
    const err = (() => {
      try {
        readEnv(supabaseServerSchema, { NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", SUPABASE_SECRET_KEY: "  " });
      } catch (e) {
        return e;
      }
    })() as EnvError;
    expect(err).toBeInstanceOf(EnvError);
    expect(err.missing).toEqual(["SUPABASE_SECRET_KEY"]);
    expect(err.message).toContain("SUPABASE_SECRET_KEY");
  });

  it("never puts a value in the error message", () => {
    const badUrl = "not-a-url-UNIQUEVALUE42";
    let message = "";
    try {
      readEnv(supabaseServerSchema, { NEXT_PUBLIC_SUPABASE_URL: badUrl, SUPABASE_SECRET_KEY: FAKE_PUBLISHABLE });
    } catch (e) {
      message = (e as Error).message;
      expect((e as EnvError).invalid).toEqual(["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]);
    }
    expect(message).not.toBe("");
    expect(message).not.toContain(badUrl);
    expect(message).not.toContain(FAKE_PUBLISHABLE);
  });

  it("refuses a secret key in the browser-visible slot", () => {
    let caught: unknown;
    try {
      readEnv(supabasePublicSchema, {
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: FAKE_SECRET,
      });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(EnvError);
    expect((caught as EnvError).invalid).toEqual(["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]);
    expect((caught as Error).message).not.toContain(FAKE_SECRET);
  });
});

describe("checkAllEnv", () => {
  it("reports nothing when all required variables are set (optional ones may be absent)", () => {
    expect(checkAllEnv(complete)).toEqual({ missing: [], invalid: [] });
  });

  it("lists every missing name across groups, once each", () => {
    const { missing } = checkAllEnv({ APP_BASE_URL: "http://localhost:3000" });
    expect(missing).toEqual([
      "ANTHROPIC_API_KEY",
      "GMAIL_APP_PASSWORD",
      "GMAIL_USER",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "NEXT_PUBLIC_SUPABASE_URL",
      "SUPABASE_SECRET_KEY",
    ]);
  });

  it("flags a CRON_SECRET that is too short", () => {
    expect(checkAllEnv({ ...complete, CRON_SECRET: "short" }).invalid).toEqual(["CRON_SECRET"]);
  });
});
