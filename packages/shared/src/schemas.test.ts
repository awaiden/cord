import { describe, expect, it } from "vite-plus/test";
import {
  createBotCommandSchema,
  createChannelSchema,
  createGuildSchema,
  createMessageSchema,
  createRoleSchema,
  usernameSchema,
} from "./schemas";

describe("shared Zod schemas", () => {
  it("validates normalized usernames", () => {
    expect(usernameSchema.parse("  Alice_99 ")).toBe("alice_99");
    expect(usernameSchema.safeParse("a").success).toBe(false);
    expect(usernameSchema.safeParse("bad-name!").success).toBe(false);
  });

  it("validates guild creation", () => {
    expect(createGuildSchema.parse({ name: "Cord HQ" })).toEqual({ name: "Cord HQ" });
    expect(createGuildSchema.safeParse({ name: "x" }).success).toBe(false);
  });

  it("requires message text or attachmentIds", () => {
    expect(createMessageSchema.safeParse({ content: "   " }).success).toBe(false);
    expect(createMessageSchema.safeParse({ content: "Hello" }).success).toBe(true);
    expect(createMessageSchema.safeParse({ content: "", attachmentIds: ["att-1"] }).success).toBe(
      true,
    );
  });

  it("validates role hex color and command names", () => {
    expect(createRoleSchema.parse({ name: "Mod", color: "#5865f2" }).color).toBe("#5865f2");
    expect(createRoleSchema.safeParse({ name: "Mod", color: "red" }).success).toBe(false);
    expect(createBotCommandSchema.parse({ name: "PING", description: "Ping bot" }).name).toBe(
      "ping",
    );
  });

  it("validates voice channel creation", () => {
    const parsed = createChannelSchema.parse({ name: "Lounge", type: "voice" });
    expect(parsed.type).toBe("voice");
    expect(parsed.name).toBe("Lounge");
  });
});
