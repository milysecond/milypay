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
| `*_prev` | last week's live tables, kept after a `--full` reload as a rollback |

## Weekly refresh

Run from a machine where `wrangler` is logged in to the Milypay Cloudflare account
(Sal's Mac). Thursday morning AEST picks up both Tuesday and Wednesday publishes.

```sh
python3 scripts/company-data/ingest.py refresh \
  --workdir /Volumes/PRO-G40/Offload/milypay-company-data \
  --db milypay-company --remote
```

`refresh` is incremental by default: it diffs the new snapshot against the last
loaded one and applies only the INSERT / UPDATE / DELETE of changed rows to the
live tables, in place. There is no `*_next` staging and no table swap, so the
live tables stay queryable and the routes should not need to return 503.

```sh
# same command, but reload every row into *_next tables and swap (the old behaviour)
python3 scripts/company-data/ingest.py refresh \
  --workdir /Volumes/PRO-G40/Offload/milypay-company-data \
  --db milypay-company --remote --full

# compute the diff only: no D1 access, compact state files are left untouched
python3 scripts/company-data/ingest.py refresh \
  --workdir /Volumes/PRO-G40/Offload/milypay-company-data --dry-run
```

Keep the same `--workdir` every week. `state/` holds:

- `companies.tsv.gz` / `business_names.tsv.gz` — compact per-ACN / per-name
  snapshots used to write change-history rows
- `companies.v2.tsv.gz` / `business_names.v2.tsv.gz` — row-level baseline
  (D1 id + content hash) used by the incremental diff. The first incremental
  run rebuilds these from the last fully loaded zip if they are missing.
- `delta-<date>.json` — added / removed / changed counts per table, change-history
  totals, and (after a real load) D1 rows written

If a load stops partway, re-run `load` (or `refresh`); incremental SQL is
idempotent, and a full load skips files listed in `sql/<date>/loaded.txt`.

What happens (incremental):

1. Licence-check and resolve the current ZIP for each dataset.
2. Skip a dataset whose `last_modified` matches the last load.
3. Diff the new zip against `state/*.v2.tsv.gz` (companies keyed by ACN + name;
   business names by ABN + name + registration date + former-state fields).
4. Append this week's diffs to `company_changes` / `business_name_changes`
   (same week-on-week rules as before).
5. Apply only changed rows to the live tables, then add search-index entries
   for new ids. Deleted rows leave stale FTS entries (they cannot match a live
   row because ids are never reused); a later `--full` rebuilds the index if
   stale entries pass 5% of rows.
6. Confirm D1's row count and max id match the expected result, then promote
   the new `state/` baselines.

Incremental mode falls back to a full reload by itself when the row-level
baseline is missing or does not match D1, when more than 30% of rows changed,
or when stale search-index entries pass 5% of rows.

What happens (`--full`):

1. Load into `companies_next`, `business_names_next` and their FTS tables.
2. Append this week's diffs to `company_changes` / `business_name_changes`.
3. Swap: drop `*_prev`, rename live -> `*_prev`, `*_next` -> live, write `dataset_meta`.
4. Promote `state/*.next.tsv.gz` and `state/*.v2.next.tsv.gz` to the diff baseline.

Notes:

- A full reload's `wrangler d1 execute --file` imports make D1 briefly unavailable
  to queries while each file runs (about 3 minutes per 200 MB file). The routes
  return 503 (not charged) during that window. Run `--full` at a quiet time.
- Incremental imports are small (seconds, not minutes) and do not swap tables,
  so they should not need that 503 window.
- Staging index names on a full reload are unique per run, so a second `--full`
  no longer collides with the live table's indexes.
- The first load (30 Nov 2026) is the baseline, so it records no changes. History
  before that comes from register dates: registration, renames (former names with
  the date the current name started) and deregistration.
- Both datasets only keep deregistered companies and cancelled business names for
  about 12 months.
- If the publisher replaces a zip under the same name, the cached copy is kept
  as `*.superseded-<mtime>` and the new file is downloaded.

## Attribution

Every response built from this data carries `attribution`, `licence` and `asAt`
(see `src/lib/company-attribution.ts`). The site footer and `/terms#data-licences`
carry the same credit. Change the wording in one place: `company-attribution.ts`.
