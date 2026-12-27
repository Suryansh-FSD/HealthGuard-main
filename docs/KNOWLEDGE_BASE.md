# Pregnancy knowledge base

The chatbot reads five JSON files under `data/knowledge/`: `nutrition.json`, `back_pain.json`, `hospital_timing.json`, `safe_exercises.json`, and `general_advice.json`. Static imports keep the files available to the server bundle, including serverless deployments.

## Add or update an entry

Choose the existing category file. Append an entry (or update the existing one) in the JSON array; no TypeScript change is needed. Use the following fields:

| Field | Format |
| --- | --- |
| `id` | Unique, stable non-empty string (e.g. category.topic) |
| `category` | Must match the containing filename without .json |
| `weekRange` | Inclusive pair of integer weeks 1–42, start <= end, or null for all weeks |
| `content` | Non-empty educational text; preserve whitespace and avoid diagnoses |
| `sources` | Array of objects with non-empty name and HTTP(S) url |
| `lastReviewed` | Actual clinical review date YYYY-MM-DD or null when not yet reviewed |

Use reputable, current sources (e.g. WHO, NHS, ACOG) and add the source for each new claim. Cite the relevant guidance, not just an organization's homepage. Entries are provided to the model in file order. For nutrition, put week-specific entries before general entries to maintain the current order. General entries (null week range) always apply when their category matches; an unknown week does not select week-specific entries. The current keyword categories and always-included general advice remain unchanged.

## Medical review workflow

1. Confirm each claim and citation against the current official guidance; check local applicability and exceptions.
2. Ask an appropriately qualified healthcare reviewer to verify the content and source applicability before marking it reviewed.
3. Record the date of that actual review in `lastReviewed`; use null until it has happened. Never infer clinical approval merely because a source link has been added.
4. Submit a focused PR with source links, the review evidence if available, and tests. Do not change medical dosage, emergency escalation, disclaimers or diagnosis policy without maintainer and clinical review.

This migration intentionally retains the legacy content without editing medical advice. Legacy entries with no verified references retain an empty sources array and a null review date, so outstanding review work stays visible. First-trimester reference links are starting points for review, not certification of every numerical claim. No entry is marked clinically reviewed by this change.

## Validation and regression tests

Run `npm test`. The loader validates each array and entry with Zod, including dates, URLs, category consistency, unique IDs and week-range ordering. Errors identify the file and entry/field instead of dropping data silently. Run `npm run build` before marking changes ready for review.

`tests/knowledge-parity.test.ts` stores snapshots captured against the original hardcoded agent: five sample queries, a multi-category query, week boundaries and streaming. Gemini is mocked, so these verify unchanged prompts and deterministic response behavior without a real API key or personal medical data; they do not establish medical correctness or guarantee identical answers from a live model.
