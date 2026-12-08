import { createHash } from "node:crypto";

/** Hash a bot token using SHA-256 hex digest for storage and lookup. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
