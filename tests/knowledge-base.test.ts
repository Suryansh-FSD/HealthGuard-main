import { describe, expect, it } from 'vitest'
import { knowledgeEntrySchema, loadKnowledgeBase, knowledgeForCategory } from '../lib/knowledgeBase'

const original = loadKnowledgeBase()
const sample = original.nutrition[0]

describe('knowledge base validation', () => {
  it('loads all five files and the migrated legacy entries', () => {
    expect(Object.keys(original)).toEqual(['nutrition', 'back_pain', 'hospital_timing', 'safe_exercises', 'general_advice'])
    expect(Object.values(original).flat()).toHaveLength(15)
    expect(sample.sources.length).toBeGreaterThan(0)
    expect(sample.lastReviewed).toBeNull()
  })

  it.each([
    { weekRange: [12, 1] },
    { weekRange: [0, 12] },
    { weekRange: [1, 43] },
    { weekRange: [1, 12.5] },
    { content: '  ' },
    { id: '' },
    { sources: [{ name: 'example', url: 'file:///local' }] },
    { sources: [{ name: '', url: 'https://example.org' }] },
    { lastReviewed: '2026-02-30' },
    { lastReviewed: '2026-2-1' },
    { category: 'unknown' },
    { unexpected: true },
  ])('rejects malformed entry fields: %j', (patch) => {
    expect(knowledgeEntrySchema.safeParse({ ...sample, ...patch }).success).toBe(false)
  })

  it('identifies the file and failing field in validation errors', () => {
    expect(() => loadKnowledgeBase({ ...original, nutrition: [{ ...sample, content: '' }] }))
      .toThrow(/data\/knowledge\/nutrition\.json: 0\.content/)
  })

  it('rejects missing or empty category data', () => {
    expect(() => loadKnowledgeBase({ ...original, nutrition: undefined })).toThrow(/nutrition\.json/)
    expect(() => loadKnowledgeBase({ ...original, nutrition: [] })).toThrow(/nutrition\.json/)
  })

  it('rejects duplicate IDs across category files', () => {
    expect(() => loadKnowledgeBase({ ...original, back_pain: [{ ...original.back_pain[0], id: sample.id }] }))
      .toThrow(/back_pain\.json.*duplicate id/)
  })

  it('rejects entries belonging to another category', () => {
    expect(() => loadKnowledgeBase({ ...original, back_pain: [sample] })).toThrow(/back_pain\.json.*category must be back_pain/)
  })

  it('retrieves newly appended entries without changing TypeScript', () => {
    const added = { ...sample, id: 'nutrition.test', content: 'Synthetic test entry', weekRange: [5, 6] }
    const loaded = loadKnowledgeBase({ ...original, nutrition: [...original.nutrition, added] })
    expect(knowledgeForCategory(loaded, 'nutrition', 5)).toContain(added.content)
    expect(knowledgeForCategory(loaded, 'nutrition', 6)).toContain(added.content)
    expect(knowledgeForCategory(loaded, 'nutrition', 7)).not.toContain(added.content)
    expect(knowledgeForCategory(loaded, 'nutrition')).not.toContain(added.content)
    expect(knowledgeForCategory(loaded, 'nutrition')).toEqual([original.nutrition[3].content])
  })
})
