import { eq } from "drizzle-orm";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateId } from "@cord/shared/id";
import { BadRequestError, NotFoundError } from "../../common/errors";
import { db, messageAttachments } from "../../db";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB

const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "text/plain": ".txt",
  "application/pdf": ".pdf",
  "application/json": ".json",
  "application/zip": ".zip",
};

function getUploadsDir() {
  if (process.env.UPLOADS_DIR) {
    return path.resolve(process.env.UPLOADS_DIR);
  }
  return path.resolve(import.meta.dirname, "../../../../data/uploads");
}

export const uploadsService = {
  async saveUpload(uploaderId: string, file: File) {
    if (file.size === 0) {
      throw new BadRequestError("Uploaded file is empty");
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestError("File exceeds 10MB maximum upload size");
    }

    const normalizedType = file.type.split(";")[0]?.trim().toLowerCase() || "";
    const ext = ALLOWED_MIME_TYPES[normalizedType];
    if (!ext) {
      throw new BadRequestError(
        "Unsupported file type. Allowed: png, jpg, webp, gif, txt, pdf, json, zip",
      );
    }

    const id = generateId();
    const safeFilename = path.basename(file.name || `upload${ext}`).slice(0, 120);
    const uploadsDir = getUploadsDir();
    await mkdir(uploadsDir, { recursive: true });

    const diskName = `${id}${ext}`;
    const storagePath = path.join(uploadsDir, diskName);
    const bytes = new Uint8Array(await file.arrayBuffer());
    await writeFile(storagePath, bytes);

    const url = `/api/uploads/${id}`;
    const [attachment] = await db
      .insert(messageAttachments)
      .values({
        id,
        messageId: null,
        uploaderId,
        filename: safeFilename,
        contentType: normalizedType,
        size: file.size,
        storagePath: diskName,
        url,
      })
      .returning({
        id: messageAttachments.id,
        filename: messageAttachments.filename,
        contentType: messageAttachments.contentType,
        size: messageAttachments.size,
        url: messageAttachments.url,
        createdAt: messageAttachments.createdAt,
      });

    return attachment;
  },

  async getUpload(id: string) {
    const [record] = await db
      .select()
      .from(messageAttachments)
      .where(eq(messageAttachments.id, id))
      .limit(1);

    if (!record) {
      throw new NotFoundError("Attachment not found");
    }

    const uploadsDir = getUploadsDir();
    const fullPath = path.resolve(uploadsDir, path.basename(record.storagePath));
    if (!fullPath.startsWith(uploadsDir)) {
      throw new NotFoundError("Attachment not found");
    }

    try {
      const data = await readFile(fullPath);
      return {
        record,
        data,
      };
    } catch {
      throw new NotFoundError("Attachment file missing on disk");
    }
  },
};
