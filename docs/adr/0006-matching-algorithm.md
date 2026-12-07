# ADR 0006: Matching Algorithm — Explainable Rule-Based Weighted Scoring

- **Status:** Accepted
- **Date:** 2026-11-30

## Context
SkillSwap must recommend mutually compatible peers, explain *why* two students match, remain deterministic and unit-testable, and avoid cold-start opacity.

## Decision
Implement a pure-function, **rule-based weighted scoring engine** (`apps/api/src/modules/matching/engine.ts`) with weights summing to 100:
- Reciprocal skill fit (40, harmonic mean; one-way labelled "Mentor match" and capped at 60)
- Proficiency fit (15)
- Availability overlap in UTC (20)
- Format compatibility (10)
- Interest/category alignment (10)
- Interaction history (5, positive-only)

Candidate retrieval uses the `user_skills(skill_id, kind)` B-tree index; top-K scores and component breakdowns are cached in `match_scores`.

## Alternatives Considered
- **Machine Learning / Embeddings:** Requires training data that does not exist at launch, is harder to explain transparently to users, and adds unnecessary complexity.

## Consequences
- Every match score is 100% reproducible, unit-tested against hand-computed fixtures, and explainable in plain language.
- Described everywhere as rule-based weighted scoring (never AI or ML). Learning weights from outcomes is deferred to future work.
