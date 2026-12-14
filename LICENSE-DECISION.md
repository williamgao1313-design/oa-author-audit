# License decision

> **Decision (2026-12-14): Option B — PolyForm Noncommercial 1.0.0 for code,
> CC BY-NC 4.0 for data.** The repository is public under that license. The
> options below are kept as the decision record.

The repository was a private preview until this decision was made.

## Option A — permissive open source

- Code: **Apache-2.0**
- Data: **CC-BY-4.0**
- Commercial use: allowed
- Adoption: easiest; OSI-approved; compatible with most company policies
- Trade-off: a company can build a paid product from the code without asking

## Option B — noncommercial source-available

- Code: **PolyForm Noncommercial 1.0.0**
- Data: **CC-BY-NC-4.0**
- Commercial use: not allowed without a separate license
- Adoption: lower; not OSI-approved; some companies will not touch it
- Trade-off: matches “many users, no commercial use”, but it is not “open
  source” in the OSI sense

## Recommendation

If the goal is **adoption and reputation**, use Option A. If the goal is
**protecting a commercial path**, use Option B and add a short commercial
licensing note.

Do not mix the two: a README that says “open source” while the license forbids
commercial use will confuse users and reviewers.

## Before switching to public

- [x] choose Option B;
- [x] add the actual `LICENSE` and `LICENSE-DATA` files;
- [x] update `package.json` and the README license section;
- [x] scan the final tree for employer names, emails, and private data;
- [x] confirm the case data can be redistributed under CC BY-NC 4.0;
- [x] final review completed; switch the GitHub repository to public.
