# Audit specification (v0.1)

## 1. Purpose

Given two **source-author records** (for example, two OpenAlex author profiles
that may or may not describe the same person), produce one of three actions:

- `merge`: treat them as the same person;
- `split`: treat them as different people;
- `review`: do not decide automatically; send to a human.

The policy is deliberately review-first. A false merge is worse than a review,
because it silently combines two people's publication records.

## 2. Input

A JSON array of pair objects:

```json
[
  {
    "pair_id": "H001",
    "stratum": "nonhep_same_orcid",
    "a": {
      "openalex_id": "A5045501243",
      "name": "Karthik Kumar",
      "orcid": "0000-0002-7002-3107",
      "institution": "Madras Medical College"
    },
    "b": {
      "openalex_id": "A5122330576",
      "name": "Karthik Kumar",
      "orcid": "0000-0002-7002-3107",
      "institution": "Madras Medical College"
    },
    "signals": {
      "sharedWorks": 0,
      "sharedCoauthors": 0
    }
  }
]
```

Required fields:

- `a.name`, `b.name`;
- `a.orcid`, `b.orcid` (may be null/missing);
- `a.institution`, `b.institution` (may be null/missing).

Optional fields:

- `pair_id`: stable identifier used for scoring;
- `stratum`: provenance label;
- `signals.sharedWorks`: count of shared works/titles (max of the two);
- `signals.sharedCoauthors`: count of shared coauthors, or a binary presence
  flag if only an overlap score is available;
- `a.works` / `b.works`: arrays of `{id?, title?}` for exact overlap counting;
- `a.coauthors` / `b.coauthors`: arrays of names for exact overlap counting.

If `signals` is omitted, the policy computes exact overlaps from `works` and
`coauthors`. If neither is available, the overlap is zero.

## 3. Output

```json
{
  "pair_id": "H001",
  "stratum": "nonhep_same_orcid",
  "action": "merge",
  "confidence": "high",
  "reasons": ["same_orcid"],
  "evidence": {
    "bothOrcid": true,
    "sameOrcid": true,
    "orcidNameCompatible": true,
    "nameCompatible": true,
    "institution": "same",
    "sharedWorks": 0,
    "sharedCoauthors": 0
  }
}
```

`reasons` is a stable machine-readable list; the first entry is the primary
reason. `evidence` is the full signal set used by the decision.

## 4. Decision rules

1. Normalize and validate both ORCIDs (ISO 7064 MOD 11-2).
2. Compute name compatibility after canonicalization.
3. Classify institution as `same` / `uncertain` / `different` (Jaccard threshold
   0.75 for `same`; zero shared tokens for `different`).
4. Compute shared works and shared coauthors.
5. Apply the table below.

| Condition | Action |
|---|---|
| same ORCID, names compatible | `merge` |
| same ORCID, names incompatible | `review` |
| no ORCID on either side | `review` |
| different ORCIDs, names incompatible | `review` |
| different ORCIDs, names compatible, institution `different`, no shared work/coauthor | `split` |
| different ORCIDs, shared work or coauthor | `review` |
| different ORCIDs, institution `same` | `review` |
| otherwise | `review` |

Field/topic, h-index, and citation count are not inputs to the decision.

## 5. Evaluation protocol

- Use `cases/labeled.json` (75 pairs) with `scripts/score.ts`.
- `review` is an abstention, not a wrong answer.
- Report at least:
  - coverage = decided / n;
  - accuracy among decided;
  - false merges (different label, `merge`);
  - false splits (same label, `split`);
  - review rate.
- Report `same_h`/`random`-style strata separately if you add them; do not pool
  hard-case and random samples without saying so.
- Do not tune thresholds on the challenge set.

## 6. Non-goals

- estimating the overall error rate of OpenAlex;
- clustering a full author pool;
- resolving transitive must-link/cannot-link conflicts;
- replacing ORCID/OpenAlex with a new identifier;
- claiming state-of-the-art disambiguation performance.

## 7. Versioning

- `v0.1`: ORCID-first policy, public 75 + challenge 25, no database integration.
- Any rule change must update the tests and the result table.
- Snapshot and data-source changes must be recorded in the commit message.
