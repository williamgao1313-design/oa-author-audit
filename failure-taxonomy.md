# Failure taxonomy

This taxonomy describes the cases the policy deliberately sends to `review` or
handles conservatively. It is a guide for improving evidence, not a list of bugs
to “fix” by lowering thresholds.

## F1. Missing ORCID

**Symptom:** one or both profiles have no valid ORCID.  
**Why it is hard:** in a non-HEP audit, removing ORCID dropped coverage sharply
and did not transfer the HEP-tuned rules; name + institution alone produced
false merges.  
**Policy:** `review` (low confidence).  
**What would help:** an independent must-link signal (verified email domain,
DBLP PID, curated affiliation history), not a lower name threshold.

## F2. Same ORCID, name variant

**Symptom:** both profiles share an ORCID, but the names differ, e.g.
`Sang-Bing Tsai` / `Sang-Binge Tsai`, `Yi Fei Yang` / `Yi Yang`, or a missing
middle name.  
**Why it is hard:** ORCID is strong, but a name mismatch can also mean the ORCID
was attached to the wrong profile.  
**Policy:** `review` (high confidence).  
**What would help:** an explicit name-variant model with evidence (same
institution + same works), not an unconditional merge.

## F3. ORCID conflict

**Symptom:** two different valid ORCIDs appear on profiles that may be the same
person; or one ORCID is clearly misattached.  
**Why it is hard:** different ORCIDs are not proof of different people. ORCIDs
can be duplicated, stale, or attached by a third party.  
**Policy:** a conflict is a flag; it only supports `split` when the institution
is clearly different and there is no shared work/coauthor.  
**What would help:** ORCID record history and “also known as” data, plus a human
check for the conflicting record.

## F4. Institution drift

**Symptom:** the same person appears under different institution strings
(`University of California, Berkeley` vs `UC Berkeley`; a move between
universities; a visiting position).  
**Why it is hard:** institution is affiliation history, not identity. Exact
string matching produces false splits; any-token overlap produces false merges
(`UC Berkeley` vs `UCLA`).  
**Policy:** three-way classifier; `uncertain` never supports an automatic merge.  
**What would help:** ROR IDs and a time-aware affiliation history, not a looser
Jaccard threshold.

## F5. Single shared work or title

**Symptom:** two same-name profiles share exactly one work or one title.  
**Why it is hard:** two different people can appear in the same large paper; the
same title can be reused. A single shared item is weak evidence.  
**Policy:** `review` unless another independent signal is present.  
**What would help:** coauthor-set overlap, venue/year continuity, and a minimum
profile-size condition — not “any shared work = same”.

## F6. Big-collaboration coauthor overlap

**Symptom:** two profiles in ATLAS/CMS/LIGO-style collaborations share many
coauthors but no works.  
**Why it is hard:** coauthor overlap measures “same collaboration”, not “same
person”. In HEP this signal is nearly saturated.  
**Policy:** coauthor overlap is a review trigger, not a merge trigger.  
**What would help:** collaboration-aware normalization (exclude the
collaboration’s author list), or a field-specific policy with a separate
evaluation set.

## F7. Split profile / fragment

**Symptom:** a small profile (a few works) looks like a fragment of a large
profile with the same name; coauthor overlap may be 0.1–0.6.  
**Why it is hard:** this can be one person split by OpenAlex, or two people who
worked with the same group. The evidence is genuinely ambiguous.  
**Policy:** `review`, especially when one side is small.  
**What would help:** temporal continuity, ORCID history, and a human-reviewed
must-link set.

## F8. Same name, same institution, different field

**Symptom:** two different people with the same name at the same institution,
working in different fields.  
**Why it is hard:** name + institution is the classic false-merge trap; using
field to split them would break people who change fields.  
**Policy:** `review`; field is not an identity feature.  
**What would help:** ORCID or another independent identifier; otherwise this is
a human-review case.

## Metrics to watch

- **False merge rate** first: merging two people is the costly error.
- **False split rate** second: splitting one person hides works but is
  recoverable.
- **Review rate** as the price of precision; a policy that reviews everything is
  safe but useless.
- **Coverage by stratum**: do not report a single accuracy number over a
  hard-case sample.

## Anti-patterns

- “Same institution + different field → different person.”
- “Same name + same institution → same person.”
- “One shared work → same person.”
- “h-index within 20% → same person.”
- “No ORCID → merge on name similarity.”
- Tuning on the 25-pair challenge set.
