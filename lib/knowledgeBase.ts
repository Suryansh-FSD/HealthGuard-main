// Static imports work in the Next.js server bundle without runtime filesystem access.
import { z } from 'zod'
import nutrition from '../data/knowledge/nutrition.json'
import backPain from '../data/knowledge/back_pain.json'
import hospitalTiming from '../data/knowledge/hospital_timing.json'
import safeExercises from '../data/knowledge/safe_exercises.json'
import generalAdvice from '../data/knowledge/general_advice.json'

const categories = ['nutrition', 'back_pain', 'hospital_timing', 'safe_exercises', 'general_advice'] as const
const categorySchema = z.enum(categories)
type Category = z.infer<typeof categorySchema>

const week = z.number().int().min(1).max(42)
const weekRange = z.tuple([week, week]).refine(([start, end]) => start <= end, {
  message: 'Week range start must not exceed end',
})
const reviewDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD').refine((date) => {
  const parsed = new Date(date + 'T00:00:00Z')
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
}, 'Invalid calendar date')
const sourceSchema = z.object({
  name: z.string().trim().min(1),
  url: z.string().url().refine((url) => /^https?:\/\//i.test(url), 'Expected an HTTP(S) URL'),
}).strict()

export const knowledgeEntrySchema = z.object({
  id: z.string().trim().min(1),
  category: categorySchema,
  weekRange: weekRange.nullable(),
  content: z.string().refine((content) => content.trim().length > 0, 'Content is required'),
  sources: z.array(sourceSchema),
  lastReviewed: reviewDate.nullable(),
}).strict()

type KnowledgeEntry = z.infer<typeof knowledgeEntrySchema>
export type KnowledgeBase = Readonly<Record<Category, readonly KnowledgeEntry[]>>

const bundledData: Record<Category, unknown> = {
  nutrition,
  back_pain: backPain,
  hospital_timing: hospitalTiming,
  safe_exercises: safeExercises,
  general_advice: generalAdvice,
}

/** Validate the complete dataset before it is used. Missing or malformed entries never silently disappear. */
export function loadKnowledgeBase(data: Record<Category, unknown> = bundledData): KnowledgeBase {
  const ids = new Set<string>()
  const result = {} as Record<Category, KnowledgeEntry[]>
  for (const category of categories) {
    const file = `data/knowledge/${category}.json`
    const parsed = z.array(knowledgeEntrySchema).nonempty().safeParse(data[category])
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) =>
        `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ')
      throw new Error(`Invalid knowledge base in ${file}: ${details}`)
    }
    for (const [index, entry] of parsed.data.entries()) {
      if (entry.category !== category) {
        throw new Error(`Invalid knowledge base in ${file}: entry ${index} category must be ${category}`)
      }
      if (ids.has(entry.id)) {
        throw new Error(`Invalid knowledge base in ${file}: entry ${index} duplicate id "${entry.id}"`)
      }
      ids.add(entry.id)
    }
    result[category] = parsed.data
  }
  return result
}

/** Keep the JSON entry order; general entries apply even if the week is unknown. */
export function knowledgeForCategory(base: KnowledgeBase, category: Category, pregnancyWeek?: number): string[] {
  return base[category]
    .filter(({ weekRange }) => weekRange === null ||
      (pregnancyWeek !== undefined && pregnancyWeek >= weekRange[0] && pregnancyWeek <= weekRange[1]))
    .map(({ content }) => content)
}
