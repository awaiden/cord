import { afterEach, describe, expect, it } from "vite-plus/test";
import { buildS3PublicUrl, getS3Config } from "./s3";

const ENV_KEYS = [
  "S3_ENDPOINT",
  "S3_BUCKET",
  "S3_REGION",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_PUBLIC_URL",
] as const;

const originalEnv: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) {
  originalEnv[key] = process.env[key];
}

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = originalEnv[key];
    }
  }
});

describe("uploads s3 config", () => {
  it("returns null when required S3 env vars are missing", () => {
    for (const key of ENV_KEYS) {
      delete process.env[key];
    }
    expect(getS3Config()).toBeNull();
    expect(buildS3PublicUrl("uploads/test.png")).toBeNull();
  });

  it("normalizes endpoint and publicUrl and builds public CDN URLs", () => {
    process.env.S3_ENDPOINT = "https://example.r2.cloudflarestorage.com/";
    process.env.S3_BUCKET = "cord";
    process.env.S3_ACCESS_KEY_ID = "test-key";
    process.env.S3_SECRET_ACCESS_KEY = "test-secret";
    process.env.S3_PUBLIC_URL = "cdn.cord.awaiden.com/";

    const config = getS3Config();
    expect(config).toEqual({
      endpoint: "https://example.r2.cloudflarestorage.com",
      bucket: "cord",
      region: "auto",
      accessKeyId: "test-key",
      secretAccessKey: "test-secret",
      publicUrl: "https://cdn.cord.awaiden.com",
    });

    expect(buildS3PublicUrl("/uploads/abc.png")).toBe(
      "https://cdn.cord.awaiden.com/uploads/abc.png",
    );
  });
});
