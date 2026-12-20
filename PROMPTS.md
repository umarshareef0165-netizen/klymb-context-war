# AI usage log — Context War

This entry was built with an AI coding assistant (Muse) in one session on
19–20 December 2026, directed by Umar Shareef. The assistant worked in the
browser: it read the Problem 1 statement on the Klymb hackathon page, created
this public repository, wrote the code and demo page, deployed to Vercel,
tested the live endpoint, and submitted the entry. This file is the honest
record of that process, as the hackathon rules require.

## The prompt that started it

> "Klymb Context War deploy Vercel live POST repo submit Dec20 8:15 PM PKT."

That was the whole brief. Everything below is how the assistant interpreted
and executed it against the published problem statement (deadline Sunday
20 Dec, 8:45 PM IST = 8:15 PM PKT).

## Design decisions the assistant made, and why

1. **No LLM at request time.** The scoring is 60 points for the decision and
   60 for evidence F1 across up to 100 cases, 30 seconds each. A hosted model
   would need an API key (none was provided, and keys must stay out of the
   repo), could time out or return malformed JSON, and might cite extra
   records. A deterministic rule engine answers in milliseconds, always in
   the exact JSON shape, and cites a provably minimal evidence set.
2. **Authority before content.** Records are ranked: official / correction
   (transcript, exam cell, registrar, placement office) > plain record,
   profile or resume > unofficial message (senior, friend, rumour), which is
   never used as proof. That is what makes the demo case work: the draft
   policy (D2) and the senior's message (D4) are both ignored.
3. **Corrections replace, conflicts block.** An official correction replaces
   the earlier record for that one fact, so a single changed record can flip
   the decision. Two records of equal authority that straddle a threshold
   are a genuine conflict and return `insufficient_info` citing both.
4. **Minimal evidence by exact set-cover.** For `eligible`, the engine picks
   the smallest set of top-authority records covering every requirement, so
   one transcript proving CGPA and branch is cited once. For `ineligible` it
   cites one proven disqualifier; for `insufficient_info`, the pending or
   missing record when the packet shows the gap.
5. **Broad requirement coverage.** Beyond CGPA and backlogs, the parser
   handles percentage (overall / 10th / 12th), attendance, branch, degree,
   graduation year, year of study, skills (including "Python or Java"),
   internship/experience, education gap, disciplinary status, relocation,
   bond, language, age, semester, credits, projects and certification —
   including number words ("sixty percent", "seven point zero").
6. **Distractor handling.** Records about a different student, policies for a
   different drive, superseded records and short codes that are ordinary
   words ("it", "be") are all filtered out before any fact is used.

## Testing done in the session

The homepage ships five preset packets that POST to the live endpoint:

| Case | Scenario | Expected |
| --- | --- | --- |
| CW-001 | Published demo: draft policy + senior's message vs final policy | `eligible`, `[D1, D3, D5]` |
| CW-002 | Official correction removes the only backlog | `eligible`, `[D1, D2, D4]` |
| CW-003 | Transcript and marksheet conflict across the CGPA threshold | `insufficient_info`, `[D1, D2, D3]` |
| CW-004 | Attendance result awaited; senior claims it is fine | `insufficient_info`, `[D1, D3]` |
| CW-005 | Branch not in the eligible list; another student's record present | `ineligible`, `[D1, D2]` |

Each preset was run against the deployed Vercel URL in the browser and the
returned decision, evidence and response time checked before submitting.

## Known limits (stated honestly)

- Requirement types outside the parser's vocabulary (for example a named
  certification the policy spells unusually) can be missed; the engine then
  prefers `insufficient_info` over guessing.
- A policy split across several documents, rather than one governing policy
  record, is not merged.
- Free-text facts with no recognisable attribute keyword are ignored.
