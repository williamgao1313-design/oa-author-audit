# Public cases

## Files

- `labeled.json`: 75 pairs with labels.
- `challenge.json`: 25 pairs without labels.

## Provenance

The pairs were derived from public OpenAlex author profiles and ORCID iDs
(snapshot around 2026-12). They are a curated hard-case set, not a random
sample. Names, institutions, ORCID iDs, and OpenAlex profile IDs are public
metadata. There are **no emails** and **no employer data** in this directory.

The case data is licensed under **CC BY-NC 4.0**; see
[`../LICENSE-DATA`](../LICENSE-DATA).

## Labeled set (75)

| stratum | n | label | meaning |
|---|---:|---|---|
| `nonhep_same_orcid` | 50 | `same` | same ORCID; includes three name-variant cases |
| `nonhep_same_name_diff_orcid_diff_inst` | 25 | `different` | same name, different ORCID, different institution |

Labels are **silver**: they were derived from ORCID/name/institution evidence,
not from independent human annotation. Do not describe them as human gold.

## Challenge set (25)

| stratum | n | label |
|---|---:|---|
| `nonhep_same_name_diff_orcid_same_inst_diff_field` | 25 | withheld |

These are the hard negatives: same name, different ORCIDs, same institution,
different field. A naive policy merges them; the policy under audit reviews all
25. Labels are withheld so the challenge cannot be tuned on.

## Schema

```json
{
  "pair_id": "H001",
  "stratum": "nonhep_same_orcid",
  "name": "Karthik Kumar",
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
  },
  "features": {
    "sharedTitles": 0,
    "coauthorJaccard": 0.0313,
    "aWorks": 21,
    "bWorks": 2,
    "aField": "Medicine",
    "bField": "Medicine"
  },
  "label": "same",
  "label_reason": "same_orcid_same_institution",
  "label_confidence": 0.9
}
```

`signals.sharedWorks` is the larger of the shared-work-id count and the
shared-title count. `signals.sharedCoauthors` is a binary presence flag at
coauthor Jaccard ≥ 0.1. `features` is included for inspection and is not used by
the policy.

The challenge file omits `label`, `label_reason`, and `label_confidence` and
adds `"challenge": true`.

## Scoring

```bash
npm run audit -- cases/labeled.json
npm run score -- out/audit.json cases/labeled.json
```

`review` is an abstention. Always report false merges and false splits
separately; a single accuracy number is not enough.

## Caveats

- Do not use this set to estimate the overall OpenAlex error rate.
- Do not tune thresholds on the challenge set.
- OpenAlex’s disambiguation system changes; record the snapshot date.
- ORCIDs can be misattached; “same ORCID” is evidence, not ground truth.
