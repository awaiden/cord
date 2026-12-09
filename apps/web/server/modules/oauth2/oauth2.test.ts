import { describe, expect, it } from "vite-plus/test";

process.env.DATABASE_URL ??= "postgres://postgres:postgres@127.0.0.1:5432/cord_test";

const { parseScopes } = await import("./oauth2.service");

describe("oauth2.service", () => {
  it("parses and deduplicates valid scopes", () => {
    expect(parseScopes("identify guilds identify")).toEqual(["identify", "guilds"]);
    expect(parseScopes("bot,identify+guilds")).toEqual(["bot", "identify", "guilds"]);
  });

  it("rejects empty or unknown-only scopes", () => {
    expect(() => parseScopes("unknown_scope")).toThrow();
  });
});
