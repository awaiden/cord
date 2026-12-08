const ID_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const INVITE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const TOKEN_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";

function randomChars(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}

/** Generate a 24-character lexicographically time-sortable ID. */
export function generateId(): string {
  const timestamp = Date.now().toString(36).padStart(10, "0");
  return `${timestamp}${randomChars(14, ID_ALPHABET)}`;
}

/** Generate an 8-character URL-safe invite code. */
export function generateInviteCode(length = 8): string {
  return randomChars(length, INVITE_ALPHABET);
}

/** Generate a secret bot token string. */
export function generateBotToken(): string {
  return `cord_${randomChars(48, TOKEN_ALPHABET)}`;
}
