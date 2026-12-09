import { createHash, createHmac } from "node:crypto";

export interface S3Config {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicUrl: string | null;
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function getS3Config(): S3Config | null {
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const bucket = process.env.S3_BUCKET?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }

  const region = process.env.S3_REGION?.trim() || "auto";
  const rawPublicUrl = process.env.S3_PUBLIC_URL?.trim();

  return {
    endpoint: normalizeUrl(endpoint),
    bucket,
    region,
    accessKeyId,
    secretAccessKey,
    publicUrl: rawPublicUrl ? normalizeUrl(rawPublicUrl) : null,
  };
}

export function buildS3PublicUrl(key: string): string | null {
  const config = getS3Config();
  if (!config?.publicUrl) return null;
  return `${config.publicUrl}/${key.replace(/^\/+/, "")}`;
}

function sha256Hex(data: Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

function getSigningKey(secretAccessKey: string, dateStamp: string, region: string): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, "s3");
  return hmacSha256(kService, "aws4_request");
}

function signS3Request(
  config: S3Config,
  method: "GET" | "PUT",
  key: string,
  body?: Uint8Array,
): { url: string; headers: Record<string, string> } {
  const encodedKey = key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const url = `${config.endpoint}/${encodeURIComponent(config.bucket)}/${encodedKey}`;
  const parsed = new URL(url);

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body ?? "");

  const canonicalHeaders =
    `host:${parsed.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    method,
    parsed.pathname,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = getSigningKey(config.secretAccessKey, dateStamp, config.region);
  const signature = createHmac("sha256", signingKey).update(stringToSign).digest("hex");

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    url,
    headers: {
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: authorization,
    },
  };
}

export async function uploadToS3(
  key: string,
  body: Uint8Array,
  contentType: string,
): Promise<void> {
  const config = getS3Config();
  if (!config) {
    throw new Error("S3 is not configured");
  }

  const { url, headers } = signS3Request(config, "PUT", key, body);
  const res = await fetch(url, {
    method: "PUT",
    headers: {
      ...headers,
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
    body: Buffer.from(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`S3 upload failed (${res.status}): ${text}`);
  }
}

export async function downloadFromS3(key: string): Promise<Uint8Array> {
  const config = getS3Config();
  if (!config) {
    throw new Error("S3 is not configured");
  }

  const { url, headers } = signS3Request(config, "GET", key);
  const res = await fetch(url, {
    method: "GET",
    headers,
  });

  if (!res.ok) {
    throw new Error(`S3 download failed (${res.status})`);
  }

  return new Uint8Array(await res.arrayBuffer());
}
