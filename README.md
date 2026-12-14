# oa-author-audit

**Status:** v0.1, experimental. Source-available under PolyForm Noncommercial
1.0.0; not OSI open source.

An **ORCID-first audit policy** for pairs of OpenAlex author profiles.

This is not a new disambiguation model and not a leaderboard entry. It is a small,
inspectable decision layer for a narrower job: given two source-author records,
decide whether to **merge**, **split**, or send to **review**, and show the
evidence behind that action.

The policy is built around one finding from an audit of non-HEP OpenAlex
profiles: **ORCID is the load-bearing signal**. Without it, split profiles and
different people with the same name are often indistinguishable. The policy
therefore prefers `review` over a confident guess.

## What it is

- A pure TypeScript decision function with no runtime dependencies.
- A CLI that audits a JSON array of profile pairs.
- A small labeled set (75 pairs) and an unlabeled hard challenge set (25 pairs).
- A failure taxonomy and an explicit evaluation protocol.

## What it is not

- Not a replacement for OpenAlex, ORCID, or a production matcher.
- Not a claim that OpenAlex author IDs are wrong at some overall rate.
- Not a benchmark of state-of-the-art author disambiguation.
- Not trained on the public cases; the cases are for auditing the policy.

## Quick start

```bash
npm install
npm test
npm run typecheck

# Audit the labeled set
npm run audit -- cases/labeled.json
# -> out/audit.json

# Score the predictions
npm run score -- out/audit.json cases/labeled.json
```

Node.js 22+ is required. The package is source-first; `tsx` runs the TypeScript
directly.

## Decision policy

| Evidence | Action | Confidence |
|---|---|---|
| Same valid ORCID + compatible names | `merge` | high |
| Same valid ORCID + incompatible names | `review` | high |
| Different valid ORCIDs + compatible names + different institution + no shared work/coauthor | `split` | high |
| Different valid ORCIDs + shared work/coauthor | `review` | medium |
| Missing ORCID on either side | `review` | low |
| Different ORCIDs + same/uncertain institution | `review` | medium |

Rules that are deliberately **not** used as identity evidence:

- research field or topic;
- h-index or citation count;
- name + institution alone;
- a single shared work or title.

ORCID values are validated with the ISO 7064 MOD 11-2 checksum and normalized.
An ORCID conflict is a flag, not an automatic split: ORCIDs can be misattached.

## Data

`cases/labeled.json` contains **75 labeled pairs**:

- 50 pairs with the same ORCID (same person; includes three name-variant cases);
- 25 pairs with different ORCIDs, different institutions, and the same name
  (clear different-person cases).

`cases/challenge.json` contains **25 unlabeled pairs**:

- same name, different ORCIDs, same institution, different field.

These are the hard negatives: name and institution agree, so a naive matcher
would merge them. Labels are withheld from the challenge file.

The cases were derived from public OpenAlex author profiles (snapshot around
2026-12). They contain public names, institutions, ORCID iDs, and OpenAlex
profile IDs, but **no emails** and **no employer data**. See
[`cases/README.md`](cases/README.md).

## Results on the public labeled set

With the policy as published:

| stratum | n | merge | split | review | false merge | false split |
|---|---:|---:|---:|---:|---:|---:|
| same ORCID | 50 | 47 | 0 | 3 | 0 | 0 |
| different ORCID, different institution | 25 | 0 | 25 | 0 | 0 | 0 |
| **total** | **75** | **47** | **25** | **3** | **0** | **0** |

Coverage is 72/75 (96%); accuracy among decided pairs is 72/72. **This is not
evidence of 96% real-world accuracy.** The labels are ORCID-derived silver
labels, and the policy itself uses ORCID; the three review cases are same-ORCID
name variants that the policy intentionally refuses to auto-merge.

On the 25-pair challenge set, the policy returns `review` for all 25. That is the
intended conservative behavior; the challenge is to add evidence that can
safely split them without introducing false merges.

## Limits

- The labeled set is **silver**, not human gold.
- It is a curated hard-case set, not a random sample of OpenAlex; do not use it
  to estimate an overall error rate.
- OpenAlex changes its disambiguation system over time; snapshot and system
  generation matter.
- ORCID can be missing, stale, or misattached. The policy treats it as strong
  evidence, not as ground truth.
- The policy only handles pairs. It does not cluster a whole author pool, resolve
  transitive conflicts, or backfill a database.

## Related work

This is an audit layer, not a new disambiguation algorithm. Useful prior work:

- [OpenAlex author disambiguation documentation](https://help.openalex.org/data/authors/disambiguation/)
  (ORCID → vector → name rules).
- [S2AND](https://github.com/allenai/S2AND) (Allen AI): author-name
  disambiguation benchmark and production model.
- [WhoIsWho](https://github.com/THUDM/WhoIsWho) (THUDM, KDD 2023): web-scale name
  disambiguation benchmark.
- [ANDez](https://github.com/TEEDLab/ANDez) (SoftwareX 2024): a small
  scikit-learn-based disambiguation package.
- [She et al. 2026](https://arxiv.org/abs/2604.03776): Chinese-name
  disambiguation at scale.
- [Zhao & Chen 2025](https://arxiv.org/abs/2502.11610) and
  [Porter 2026](https://arxiv.org/abs/2610.40745): evaluations of OpenAlex
  author attribution.

The contribution here is the **audit contract** — explicit actions, evidence,
review-first behavior, and a reproducible public case format — not a claim of
better F1.

## License

**Code:** [PolyForm Noncommercial License 1.0.0](LICENSE). Noncommercial use
only; commercial use requires a separate license from the licensor. This is
source-available, **not** OSI open source.

**Data:** [Creative Commons Attribution-NonCommercial 4.0 International
(CC BY-NC 4.0)](LICENSE-DATA). The case data may be shared and adapted for
noncommercial purposes with attribution.

The decision record, including the rejected permissive option, is in
[`LICENSE-DECISION.md`](LICENSE-DECISION.md).
