import { z } from "zod";

export const uploadIdParamSchema = z.object({
  id: z.string().trim().min(1),
});
