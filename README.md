# Context War — which five records prove it?

**Klymb Vibe Code Hackathon, Problem 1.** An eligibility agent that reads a
packet of up to 30 short records and answers one question — does this student
qualify for this drive? — citing the **smallest set of records that proves
the answer**, never more than five.

**Live demo:** https://klymb-context-war-orpin.vercel.app
**Live API:** `POST https://klymb-context-war-orpin.vercel.app/api/context-war`

The packet is adversarial: a draft policy that a final policy replaced, a
senior's confident message, records about other students and other drives,
and an official correction that can flip the answer. Citing everything is
easy; citing only what proves it is the whole game.

## Live API

```
POST /api/context-war
Content-Type: application/json

{
  "case_id": "CW-001",
  "question": "Does Asha qualify for the Nexa drive?",
  "documents": [
    { "id": "D1", "text": "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs." },
    { "id": "D2", "text": "Nexa drive policy (draft): CGPA of at least 7.5." },
    { "id": "D3", "text": "Official transcript, Asha: CGPA 7.2." },
    { "id": "D4", "text": "Message from a senior: Nexa now needs a CGPA of 8.0." },
    { "id": "D5", "text": "Exam cell record, Asha: no active backlogs." }
  ]
}
```

```json
{ "case_id": "CW-001", "decision": "eligible", "evidence": ["D1", "D3", "D5"] }
```

`decision` is exactly one of `eligible`, `ineligible`, `insufficient_info`.
`evidence` is 1–5 document IDs from the packet. A short `reason` field is
also returned for humans; judges may ignore it. The homepage is a live tester
with five preset packets (demo, correction, conflict, missing evidence,
branch disqualifier) that POST to this endpoint and highlight the cited
records. Production deploys from the `main` branch of this repository on
Vercel; the deployed commit is named in the Klymb submission notes.

## How it decides

1. **Settle the policy.** Final / revised / amended beats draft / old /
   superseded. The drive named in the question beats other drives. An
   unofficial message never becomes policy. Requirements are then parsed
   from that one governing policy: CGPA, percentage (overall / 10th / 12th),
   attendance, active backlogs and backlog history, branch, degree,
   graduation year, year of study, skills (including "Python or Java"),
   internship / experience, education gap, disciplinary status, relocation,
   bond, language, age, semester, credits, projects, certification —
   including number words.
2. **Weigh the records.** Official records and corrections (transcript, exam
   cell, registrar, placement office) outrank plain records, profiles and
   resumes. Unofficial messages (senior, friend, rumour) and self-reported
   claims are never proof. Records about a different student, superseded
   records and other drives' policies are filtered out first.
3. **Corrections replace; conflicts block.** An official correction replaces
   the earlier record for that fact, so one changed record can reverse the
   decision. Two records of equal authority straddling a threshold are a
   genuine conflict: `insufficient_info`, citing both.
4. **Cite the minimum.**
   - `eligible` — final policy + a proof for every requirement, chosen by
     exact set-cover so a record proving two requirements is cited once.
   - `ineligible` — final policy + one proven disqualifier.
   - `insufficient_info` — final policy + the pending/missing record when
     the packet shows the gap, or both conflicting records.

## Why no LLM at request time

Scoring is 60 points for the decision and 60 for evidence F1 over up to 100
cases at 30 seconds each. A hosted model would need an API key (keys stay out
of this repo), could time out or return malformed JSON, and tends to cite
extra records "for context" — exactly what evidence F1 punishes. This engine
is deterministic and dependency-free: no keys, no external calls, answered
in-process in milliseconds, identical input giving identical output.

## Files

| File | What it is |
| --- | --- |
| `api/context-war.js` | The whole agent: parser, authority ranking, decision and minimal-evidence selection, as a Vercel serverless function |
| `index.html` | Demo homepage and live case tester |
| `PROMPTS.md` | AI-usage log: the brief, design decisions, testing and known limits |
| `package.json` | Zero dependencies; Node >= 18 |

## Known limits

- A requirement phrased outside the parser's vocabulary can be missed; the
  engine then prefers `insufficient_info` over guessing.
- A policy split across several documents is not merged; one governing
  policy record is assumed, as in the published demo.
- Facts stated with no recognisable attribute keyword are ignored.

All students, companies and records are fictional.
