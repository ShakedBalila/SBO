import { z } from 'zod';

export const checklistLimit = 30;
export const checklistTextLimit = 160;

export const checklistSchema = z.array(z.object({
  id: z.string().uuid(),
  text: z.string().trim().min(1).max(checklistTextLimit),
  done: z.boolean(),
}).strict()).max(checklistLimit).refine(items => new Set(items.map(item => item.id)).size === items.length);

export type ChecklistItem = z.infer<typeof checklistSchema>[number];

export function readChecklist(value: unknown): ChecklistItem[] {
  const result = checklistSchema.safeParse(value);
  return result.success ? result.data : [];
}
