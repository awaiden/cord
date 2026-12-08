import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { BadRequestError } from "../../common/errors";
import { type AuthVariables, requireAuth } from "../../middleware/auth";
import { uploadIdParamSchema } from "./uploads.schema";
import { uploadsService } from "./uploads.service";

export const uploadRoutes = new Hono<{ Variables: AuthVariables }>()
  .post("/", requireAuth, async (c) => {
    const user = c.get("user");
    const formData = await c.req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new BadRequestError("Form field 'file' is required");
    }
    const attachment = await uploadsService.saveUpload(user.id, file);
    return c.json({ attachment }, 201);
  })
  .get("/:id", zValidator("param", uploadIdParamSchema), async (c) => {
    const { id } = c.req.valid("param");
    const { record, data } = await uploadsService.getUpload(id);

    const isImage = record.contentType.startsWith("image/");
    const disposition = isImage
      ? `inline; filename="${record.filename.replace(/"/g, "")}"`
      : `attachment; filename="${record.filename.replace(/"/g, "")}"`;

    return new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": record.contentType,
        "Content-Disposition": disposition,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=86400",
      },
    });
  });
