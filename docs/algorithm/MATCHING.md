# SkillSwap Matching Algorithm (`rule-based weighted scoring`)

SkillSwap uses a **deterministic, rule-based weighted scoring engine** implemented as pure functions in `apps/api/src/modules/matching/engine.ts`. It is **not** machine learning or AI; every score is reproducible and accompanied by a per-component breakdown.

## 1. Weights (`MATCH_WEIGHTS`, sum = 100)

| Component | Weight | Formula Summary |
|---|---|---|
| Reciprocal skill fit | `40` | Harmonic mean of `forward` and `backward` adequacy-weighted coverage. One-way matches are labelled **Mentor match** and capped at `60` total. |
| Proficiency alignment | `15` | Average alignment across matched `(teacher → learner)` pairs (`diff >= 0 && <= 2` → `1.0`, `diff > 2` → `0.85`, `diff = -1` → `0.5`, `diff <= -2` → `0.2`). |
| Availability overlap | `20` | Weekly overlapping minutes in UTC ÷ `240` (4 hours), capped at `1.0`. |
| Format compatibility | `10` | Compatible shared formats ÷ `min(|formatsA|, |formatsB|)`. `in_person` requires the same `institutionId`. |
| Category alignment | `10` | Jaccard similarity of unique skill categories across both profiles. |
| Positive session history | `5` | `min(1, positiveSharedSessions / 3)` (positive-only, never penalizes). |

## 2. Worked Example A — Mutual Swap (matches `matching-engine.test.ts` Case #4)

- **Viewer (A):** Teaches Python (5), wants UI/UX Design (3). Available Mon 10:00–12:00 UTC (120 min). Format: `video`.
- **Candidate (B):** Teaches UI/UX Design (4), wants Python (3). Available Mon 10:00–12:00 UTC (120 min). Format: `video`. Prior sessions: `0`.

1. **Reciprocal skill fit (40):** `forward = 1.0`, `backward = 1.0`, harmonic mean `= 1.0` → `40 × 1.0 = 40.0`
2. **Proficiency alignment (15):** `(4 - 3 = +1 → 1.0)` and `(5 - 3 = +2 → 1.0)` → `15 × 1.0 = 15.0`
3. **Availability overlap (20):** `120 / 240 = 0.5` → `20 × 0.5 = 10.0`
4. **Format compatibility (10):** `1 / 1 = 1.0` → `10 × 1.0 = 10.0`
5. **Category alignment (10):** `{Programming, Design} ∩ {Programming, Design}` → Jaccard `1.0` → `10.0`
6. **Session history (5):** `0 / 3 = 0` → `0.0`

**Total:** `40 + 15 + 10 + 10 + 10 + 0 = 85` (**Mutual swap**).

## 3. Worked Example B — One-Way Mentor Match (matches `matching-engine.test.ts` Case #5)

- **Viewer (A):** Wants UI/UX Design (3). Available Mon 10:00–14:00 UTC (240 min). Format: `video`.
- **Candidate (B):** Teaches UI/UX Design (4). Available Mon 10:00–14:00 UTC (240 min). Format: `video`. Prior sessions: `3`.

1. **Reciprocal skill fit (40):** `forward = 1.0`, `backward = 0` → one-way `0.5` → `20.0`
2. **Proficiency alignment (15):** `1.0` → `15.0`
3. **Availability overlap (20):** `240 / 240 = 1.0` → `20.0`
4. **Format compatibility (10):** `1.0` → `10.0`
5. **Category alignment (10):** `1.0` → `10.0`
6. **Session history (5):** `3 / 3 = 1.0` → `5.0`

Raw sum = `80`, capped at **`60`** because it is a one-way **Mentor match**.

## 4. Candidate Retrieval & Caching
Candidate IDs are retrieved via the `user_skills(skill_id, kind)` B-tree index, excluding self, blocked pairs, recently declined pairs, suspended users, and non-discoverable profiles. Top-K results are cached in `match_scores` and invalidated whenever a user updates their profile, skills, or availability.
