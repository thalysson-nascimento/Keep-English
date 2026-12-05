import { z } from "zod";

export const activityMonthSchema = z
  .string()
  .length(7)
  .regex(/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/);

export const homeActivitySchema = z.object({
  month: activityMonthSchema,
  today: z.iso.date(),
  activeDays: z.array(z.iso.date()),
});

export type HomeActivityData = z.infer<typeof homeActivitySchema>;
