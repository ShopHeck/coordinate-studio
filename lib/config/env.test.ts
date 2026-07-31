import { afterEach, describe, expect, it } from "vitest";

import { applicationBaseUrl, isDeployedAppEnv } from "@/lib/config/env";

const originalAppEnv = process.env.APP_ENV;
const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

afterEach(() => {
  if (originalAppEnv === undefined) delete process.env.APP_ENV;
  else process.env.APP_ENV = originalAppEnv;
  if (originalAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
  else process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
});

describe("deployed environment boundaries", () => {
  it("treats staging and production as secure deployed environments", () => {
    expect(isDeployedAppEnv("development")).toBe(false);
    expect(isDeployedAppEnv("test")).toBe(false);
    expect(isDeployedAppEnv("staging")).toBe(true);
    expect(isDeployedAppEnv("production")).toBe(true);
  });

  it("requires an explicit canonical origin in staging", () => {
    process.env.APP_ENV = "staging";
    delete process.env.NEXT_PUBLIC_APP_URL;

    expect(() => applicationBaseUrl("https://untrusted-preview.example.com/path"))
      .toThrow("NEXT_PUBLIC_APP_URL is required in staging.");
  });

  it("uses the configured staging origin instead of a request host", () => {
    process.env.APP_ENV = "staging";
    process.env.NEXT_PUBLIC_APP_URL = "https://staging-studio.ourcoordinates.com/path";

    expect(applicationBaseUrl("https://untrusted-preview.example.com/path"))
      .toBe("https://staging-studio.ourcoordinates.com");
  });
});
