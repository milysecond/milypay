# Company and business-name data pipeline

Feeds `/au-company/*` and `/au-business-names/*` (and the `register` block on
`/au-business/abn/{abn}`) from the weekly bulk register snapshots on data.gov.au.

| Dataset | data.gov.au id | Refreshed | Licence |
|---|---|---|---|
| ASIC Company Dataset | `asic-companies` | weekly (Tuesday) | CC BY 3.0 AU |
| ASIC Business Names Dataset | `asic-business-names` | weekly (Wednesday) | CC BY 3.0 AU |

The ingest stops if CKAN reports a licence other than `cc-by` for either dataset.
The ABN bulk extract (also CC BY 3.0 AU) is not loaded: ABN details already come live
from `/au-business/abn/{abn}`, and its two ~500 MB XML zips add little here.

## Store

Cloudflare D1 database `milypay-company` (id `76eb5977-e3d9-45f7-870e-948b49e42692`,
region OC), bound to the Worker as `COMPANY_DB` in `wrangler.jsonc`. About 1.1 GB.

| Table | What |
|---|---|
| `companies` | one row per company name record (current and former names) |
| `companies_fts` | contentless FTS5 index on `companies.name` (rowid = `companies.id`) |
| `business_names` | one row per business name |
| `business_names_fts` | contentless FTS5 index on `business_names.name` |
| `company_changes` | week-on-week diffs: added, renamed, deregistered, changed, removed_from_dataset |
| `business_name_changes` | week-on-week diffs: added, cancelled, changed, removed_from_dataset |
| `dataset_meta` | one row per dataset per load: source date, row and change counts, licence |
| `*_prev` | last week's live tables, kept for one cycle as a rollback |

## Weekly refresh

Run from a machine where `wrangler` is logged in to the Milypay Cloudflare account
(Sal's Mac). Thursday morning AEST picks up both Tuesday and Wednesday publishes.

```sh
python3 scripts/company-data/ingest.py refresh \
  --workdir /Volumes/PRO-G40/Offload/milypay-company-data \
  --db milypay-company --remote
```

`refresh` = `build` (download, normalise, diff, write SQL) + `load` (wrangler imports,
then swap). Keep the same `--workdir` every week: `state/` holds last week's compact
snapshot, which the diff needs. If a load stops partway, re-run `load`; it skips files
listed in `sql/<date>/loaded.txt`.

What happens:

1. Load into `companies_next`, `business_names_next` and their FTS tables.
2. Append this week's diffs to `company_changes` / `business_name_changes`.
3. Swap: drop `*_prev`, rename live -> `*_prev`, `*_next` -> live, write `dataset_meta`.
4. Promote `state/*.next.tsv.gz` to the diff baseline.

Notes:

- `wrangler d1 execute --file` imports make D1 briefly unavailable to queries while
  each file runs (about 3 minutes per 200 MB file). The routes return 503 (not
  charged) during that window. Run the refresh at a quiet time.
- The first load (30 Nov 2026) is the baseline, so it records no changes. History
  before that comes from register dates: registration, renames (former names with
  the date the current name started) and deregistration.
- Both datasets only keep deregistered companies and cancelled business names for
  about 12 months.

## Attribution

Every response built from this data carries `attribution`, `licence` and `asAt`
(see `src/lib/company-attribution.ts`). The site footer and `/terms#data-licences`
carry the same credit. Change the wording in one place: `company-attribution.ts`.
