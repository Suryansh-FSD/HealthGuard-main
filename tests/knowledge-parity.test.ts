import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pregnancyChatAgent as chatAgent } from '../lib/chatAgent'

const captured = vi.hoisted(() => ({ prompts: [] as string[] }))
const mockText = 'Educational test response. Disclaimer: consult your healthcare provider.'

vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel(options: { systemInstruction: string }) {
      captured.prompts.push(options.systemInstruction)
      return {
        generateContent: async () => ({ response: { text: () => mockText } }),
        generateContentStream: async () => ({
          stream: (async function* () { yield { text: () => mockText } })(),
        }),
      }
    }
  },
}))

describe('knowledge retrieval compatibility with the pre-refactor agent', () => {
  beforeEach(() => {
    captured.prompts.length = 0
    vi.stubEnv('GEMINI_API_KEY', 'synthetic-test-key')
  })
  afterEach(() => vi.unstubAllEnvs())

  const samples = [
    ['What can I eat?', 10],
    ['What about back pain?', 20],
    ['When should I go to the hospital?', 39],
    ['Which exercise is suitable?', 24],
    ['Hello, how can you help?', undefined],
    ['Nutrition, back pain, exercise and hospital timing', 15],
  ] as const

  it.each(samples)('preserves prompt and response for %s (week %s)', async (message, pregnancyWeek) => {
    const context = { pregnancyWeek, conversationHistory: [] }
    const result = await chatAgent.processMessage(message, context)
    expect({ prompt: captured.prompts[0], result }).toMatchSnapshot()
  })

  it('preserves trimester boundaries and unspecified/out-of-range weeks', async () => {
    const knowledge: Record<string, string> = {}
    for (const pregnancyWeek of [undefined, 0, 1, 12, 13, 27, 28, 40, 41, 42]) {
      await chatAgent.processMessage('What can I eat?', { pregnancyWeek, conversationHistory: [] })
      const prompt = captured.prompts.at(-1)!
      knowledge[String(pregnancyWeek)] = prompt.split('RELEVANT KNOWLEDGE:\n')[1].split('\n\nTreat all conversation')[0]
    }
    expect(knowledge).toMatchSnapshot()
  })

  it('preserves the streaming path', async () => {
    const response = chatAgent.processMessageStream('What can I eat?', { pregnancyWeek: 10, conversationHistory: [] })
    const events = []
    for await (const event of response.stream) events.push(event)
    expect({
      prompt: captured.prompts[0],
      isEmergency: response.isEmergency,
      requiresDoctor: response.requiresDoctor,
      suggestedQuestions: response.suggestedQuestions,
      events,
    }).toMatchSnapshot()
  })
})
