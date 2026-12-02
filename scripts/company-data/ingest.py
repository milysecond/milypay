#!/usr/bin/env python3
"""
Weekly ingest for Milypay's Australian company and business-name data.

Sources (both published weekly on data.gov.au under CC BY 3.0 AU):
  - ASIC - Company Dataset          https://data.gov.au/data/dataset/asic-companies
  - ASIC - Business Names Dataset   https://data.gov.au/data/dataset/asic-business-names

What it does (stdlib only, streams the ZIPs, never unzips to disk):
  1. Resolves the current ZIP resource for each dataset through the CKAN API.
  2. Downloads each ZIP (about 80 MB each) and streams the TAB-delimited CSV inside.
  3. Normalises rows (ISO dates, 9-digit ACN, 11-digit ABN, collapsed whitespace).
  4. Diffs against the previous run's compact snapshot (state/*.tsv.gz) to produce
     change-history rows (status changes, deregistrations, cancellations, renames,
     new and removed records). The first run is a baseline and records no changes.
  5. Emits D1-ready SQL files that load into *_next staging tables, build the
     full-text indexes, then swap *_next -> live (live -> *_prev) in one small file.
  6. Optionally runs them with `wrangler d1 execute <db> --remote --file=...`.

`refresh` is INCREMENTAL by default: it diffs the new snapshot against the last loaded one
(state/*.v2.tsv.gz, keyed by ACN+name for companies and ABN+name+dates for business names)
and applies only the INSERT / UPDATE / DELETE of changed rows to the live tables, in place,
with no *_next staging and no table swap. The live tables stay queryable (each import is
seconds, not the ~17 minutes of a full reload). `--full` keeps the old behaviour: reload
everything into *_next tables and swap. Incremental mode falls back to full by itself when
the baseline is missing or does not match D1, when more than 30% of rows changed, or when
stale search-index entries pass 5% of rows.

Usage:
  python3 scripts/company-data/ingest.py build --workdir ~/milypay-company-data        # full build only
  python3 scripts/company-data/ingest.py load  --workdir ~/milypay-company-data --db milypay-company --remote
  python3 scripts/company-data/ingest.py refresh --workdir ~/milypay-company-data --db milypay-company --remote
  python3 scripts/company-data/ingest.py refresh ... --full        # old full reload + swap
  python3 scripts/company-data/ingest.py refresh ... --dry-run     # diff only: no D1 writes, state untouched

Keep --workdir between runs: state/ holds last week's snapshot for the diff. Every run writes
state/delta-<date>.json (added / removed / changed per table, change-history rows, rows written).
"""

from __future__ import annotations

import argparse
import datetime as dt
import fcntl
import gzip
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import urllib.request
import zipfile

CKAN = os.environ.get("MILYPAY_CKAN_BASE", "https://data.gov.au/data/api/3/action/package_show?id=")
DATASETS = {
    "companies": {
        "ckan_id": "asic-companies",
        "title": "ASIC - Company Dataset",
        "landing": "https://data.gov.au/data/dataset/asic-companies",
    },
    "business_names": {
        "ckan_id": "asic-business-names",
        "title": "ASIC - Business Names Dataset",
        "landing": "https://data.gov.au/data/dataset/asic-business-names",
    },
}
LICENCE = "CC BY 3.0 AU"
LICENCE_URL = "https://creativecommons.org/licenses/by/3.0/au/"

ROWS_PER_INSERT = 250          # keeps each statement well under D1's 100 KB limit
MAX_FILE_BYTES = 200 * 1024**2  # split data files at ~200 MB
FTS_RANGE = 200_000            # rows per FTS build statement

UA = {"User-Agent": "milypay-company-ingest/1.0 (+https://milypay.xyz)"}


def log(*a):
    print(f"[{dt.datetime.now().strftime('%H:%M:%S')}]", *a, file=sys.stderr, flush=True)


# ---------------------------------------------------------------- helpers

def iso(d: str) -> str | None:
    d = d.strip()
    m = re.match(r"^(\d{2})/(\d{2})/(\d{4})$", d)
    return f"{m.group(3)}-{m.group(2)}-{m.group(1)}" if m else (d or None)


def clean(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def digits(s: str, n: int) -> str | None:
    d = re.sub(r"\D", "", s)
    if not d:
        return None
    if len(d) < n and n == 9:
        d = d.zfill(9)
    return d if len(d) == n else None


def q(v) -> str:
    if v is None or v == "":
        return "NULL"
    if isinstance(v, int):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def resolve(ckan_id: str) -> dict:
    with urllib.request.urlopen(urllib.request.Request(CKAN + ckan_id, headers=UA), timeout=60) as r:
        pkg = json.load(r)["result"]
    lic = pkg.get("license_id")
    if lic != "cc-by":
        raise SystemExit(f"{ckan_id}: licence changed to {lic!r} ({pkg.get('license_title')}); stop and review before loading")
    zips = [x for x in pkg["resources"] if (x.get("format") or "").upper() == "ZIP"]
    if not zips:
        raise SystemExit(f"{ckan_id}: no ZIP resource found")
    res = sorted(zips, key=lambda x: x.get("last_modified") or "")[-1]
    return {
        "url": res["url"],
        "last_modified": res.get("last_modified"),
        "size": res.get("size"),
        "licence": pkg.get("license_title"),
        "licence_url": pkg.get("license_url"),
    }


def download(url: str, dest: str, expect_size=None) -> None:
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        try:
            want = int(expect_size) if expect_size else None
        except (TypeError, ValueError):
            want = None
        if want and os.path.getsize(dest) != want:
            # the publisher replaced the file under the same name: keep the old copy, fetch the new one
            old = f"{dest}.superseded-{int(os.path.getmtime(dest))}"
            os.replace(dest, old)
            log("cached file size differs from the source; kept as", old)
        else:
            log("cached", dest)
            return
    tmp = dest + ".part"
    log("download", url)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=600) as r, open(tmp, "wb") as f:
        while True:
            b = r.read(1 << 20)
            if not b:
                break
            f.write(b)
    os.replace(tmp, dest)


def stream_rows(zip_path: str):
    z = zipfile.ZipFile(zip_path)
    member = [n for n in z.namelist() if n.lower().endswith(".csv")][0]
    f = io.TextIOWrapper(z.open(member), encoding="utf-8-sig", newline="")
    header = next(f).rstrip("\r\n").split("\t")
    for line in f:
        parts = line.rstrip("\r\n").split("\t")
        if len(parts) < len(header):
            parts += [""] * (len(header) - len(parts))
        yield parts


# ---------------------------------------------------------------- SQL writer

class SqlWriter:
    def __init__(self, outdir: str, prefix: str):
        self.outdir, self.prefix = outdir, prefix
        self.n, self.f, self.size, self.files = 0, None, 0, []

    def _open(self):
        if self.f:
            self.f.close()
        self.n += 1
        path = os.path.join(self.outdir, f"{self.prefix}_{self.n:02d}.sql")
        self.f, self.size = open(path, "w", encoding="utf-8"), 0
        self.files.append(path)

    def write(self, stmt: str):
        if self.f is None or self.size > MAX_FILE_BYTES:
            self._open()
        self.f.write(stmt)
        self.size += len(stmt)

    def close(self):
        if self.f:
            self.f.close()


def batched_inserts(w: SqlWriter, table: str, cols: list[str], rows):
    head = f"INSERT INTO {table} ({','.join(cols)}) VALUES\n"
    buf = []
    for r in rows:
        buf.append("(" + ",".join(q(v) for v in r) + ")")
        if len(buf) >= ROWS_PER_INSERT:
            w.write(head + ",\n".join(buf) + ";\n")
            buf = []
    if buf:
        w.write(head + ",\n".join(buf) + ";\n")


# ---------------------------------------------------------------- schema

SCHEMA_NEXT = """
DROP TABLE IF EXISTS companies_next;
DROP TABLE IF EXISTS companies_next_fts;
DROP TABLE IF EXISTS business_names_next;
DROP TABLE IF EXISTS business_names_next_fts;
CREATE TABLE companies_next (
  id INTEGER PRIMARY KEY, acn TEXT NOT NULL, name TEXT NOT NULL, type TEXT, class TEXT, subclass TEXT,
  status TEXT, reg_date TEXT, dereg_date TEXT, prev_state TEXT, state_reg_num TEXT,
  modified INTEGER, current INTEGER, abn TEXT, current_name TEXT, current_name_start TEXT
);
CREATE VIRTUAL TABLE companies_next_fts USING fts5(name, content='', tokenize='unicode61 remove_diacritics 2');
CREATE TABLE business_names_next (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, status TEXT, reg_date TEXT, cancel_date TEXT,
  state_num TEXT, state_of_reg TEXT, abn TEXT
);
CREATE VIRTUAL TABLE business_names_next_fts USING fts5(name, content='', tokenize='unicode61 remove_diacritics 2');
CREATE TABLE IF NOT EXISTS dataset_meta (
  dataset TEXT NOT NULL, snapshot_date TEXT NOT NULL, title TEXT, source_url TEXT, source_modified TEXT,
  licence TEXT, licence_url TEXT, row_count INTEGER, change_count INTEGER, loaded_at TEXT,
  PRIMARY KEY (dataset, snapshot_date)
);
CREATE TABLE IF NOT EXISTS company_changes (
  acn TEXT NOT NULL, snapshot_date TEXT NOT NULL, change TEXT NOT NULL, field TEXT, old_value TEXT, new_value TEXT
);
CREATE INDEX IF NOT EXISTS idx_company_changes_acn ON company_changes(acn);
CREATE TABLE IF NOT EXISTS business_name_changes (
  abn TEXT, name TEXT NOT NULL, snapshot_date TEXT NOT NULL, change TEXT NOT NULL, field TEXT, old_value TEXT, new_value TEXT
);
CREATE INDEX IF NOT EXISTS idx_bn_changes_abn ON business_name_changes(abn);
"""

# Index names must be unique per load: ALTER TABLE ... RENAME keeps the index names, so a fixed name
# collides with the indexes of the table that is already live (the second full reload used to fail here).
INDEX_NEXT = """
CREATE INDEX idx_companies_{tag}_acn ON companies_next(acn);
CREATE INDEX idx_companies_{tag}_abn ON companies_next(abn) WHERE abn IS NOT NULL;
CREATE INDEX idx_business_names_{tag}_abn ON business_names_next(abn);
"""



# ---------------------------------------------------------------- row normalisers (shared by full + incremental)

COMPANY_COLS = ["id", "acn", "name", "type", "class", "subclass", "status", "reg_date", "dereg_date",
                "prev_state", "state_reg_num", "modified", "current", "abn", "current_name", "current_name_start"]
BN_COLS = ["id", "name", "status", "reg_date", "cancel_date", "state_num", "state_of_reg", "abn"]


def company_row(p):
    """CSV parts -> (acn, name, type, class, subclass, status, reg_date, dereg_date, prev_state,
    state_reg_num, modified, current, abn, current_name, current_name_start), or None to skip."""
    acn = digits(p[1], 9)
    name = clean(p[0])
    if not acn or not name:
        return None
    return (acn, name, p[2].strip() or None, p[3].strip() or None, p[4].strip() or None,
            p[5].strip() or None, iso(p[6]), iso(p[7]), p[8].strip() or None, p[9].strip() or None,
            1 if p[10].strip() == "Y" else 0, 1 if p[11].strip() == "Y" else 0, digits(p[12], 11),
            clean(p[13]) or None, iso(p[14]))


def bn_row(p):
    """CSV parts -> (name, status, reg_date, cancel_date, state_num, state_of_reg, abn), or None to skip."""
    name = clean(p[1])
    if not name:
        return None
    return (name, p[2].strip() or None, iso(p[3]), iso(p[4]), p[5].strip() or None, p[6].strip() or None,
            digits(p[7], 11))


def company_key(r) -> str:
    return f"{r[0]}|{r[1]}"                      # ACN | name  (one row per name record)


def bn_key(r) -> str:
    return f"{r[6] or ''}|{r[0]}|{r[2] or ''}|{r[4] or ''}|{r[5] or ''}"   # ABN | name | reg date | state no | state


def company_current_view(r):
    """Compact per-ACN view used by the change history (current-name rows only)."""
    return (r[1], r[5] or "", r[7] or "", r[2] or "", r[3] or "", r[12] or "")


# ---------------------------------------------------------------- change history (week-on-week diffs)

COMPANY_FIELDS = ("name", "status", "dereg_date", "type", "class", "abn")


def company_history(prev, cur_state: dict, today: str) -> list:
    changes: list[tuple] = []
    if prev is None:
        return changes
    for acn, new in cur_state.items():
        old = prev.get(acn)
        if old is None:
            changes.append((acn, today, "added", None, None, None))
            continue
        for k, a, b in zip(COMPANY_FIELDS, old, new):
            if a != b:
                kind = "renamed" if k == "name" else ("deregistered" if k == "status" and b == "DRGD" else "changed")
                changes.append((acn, today, kind, k, a or None, b or None))
    for acn in prev.keys() - cur_state.keys():
        changes.append((acn, today, "removed_from_dataset", None, None, None))
    return changes


def bn_history(prev, bn_state: dict, today: str) -> list:
    changes: list[tuple] = []
    if prev is None:
        return changes
    for key, new in bn_state.items():
        abn, name, _ = key.split("|", 2)
        old = prev.get(key)
        if old is None:
            changes.append((abn or None, name, today, "added", None, None, None))
            continue
        if old[0] != new[0]:
            kind = "cancelled" if new[0] != "Registered" else "changed"
            changes.append((abn or None, name, today, kind, "status", old[0] or None, new[0] or None))
        if old[1] != new[1]:
            changes.append((abn or None, name, today, "changed", "cancel_date", old[1] or None, new[1] or None))
    for key in prev.keys() - bn_state.keys():
        abn, name, _ = key.split("|", 2)
        changes.append((abn or None, name, today, "removed_from_dataset", None, None, None))
    return changes


# ---------------------------------------------------------------- v2 row-level state (what D1 holds)
#
# state/<table>.v2.tsv.gz : first line "#v2<TAB>{json header}", then "key<TAB>id<TAB>hash".
# `id` is the D1 primary key of that row, `hash` a 64-bit digest of all its columns. Ids are
# never reused (header.next_id only grows), so the contentless FTS index can keep stale entries
# for deleted ids without ever matching a live row.

MASK64 = (1 << 64) - 1


def row_hash(r) -> int:
    s = "\x1f".join("" if v is None else str(v) for v in r)
    return int.from_bytes(hashlib.blake2b(s.encode("utf-8"), digest_size=8).digest(), "big")


def unique_key(d: dict, key: str) -> str:
    if key not in d:
        return key
    n = 2
    while f"{key}#{n}" in d:
        n += 1
    return f"{key}#{n}"


def write_v2(path: str, d: dict, header: dict):
    tmp = path + ".part"
    with gzip.open(tmp, "wt", encoding="utf-8") as f:
        f.write("#v2\t" + json.dumps(header, sort_keys=True) + "\n")
        for k, v in d.items():
            f.write(f"{k}\t{v >> 64}\t{v & MASK64:x}\n")
    os.replace(tmp, path)


def read_v2(path: str):
    if not os.path.exists(path):
        return None
    d: dict[str, int] = {}
    with gzip.open(path, "rt", encoding="utf-8") as f:
        first = f.readline().rstrip("\n").split("\t", 1)
        if first[0] != "#v2":
            return None
        header = json.loads(first[1])
        for line in f:
            k, i, h = line.rstrip("\n").rsplit("\t", 2)
            d[k] = (int(i) << 64) | int(h, 16)
    log("v2 state", path, len(d))
    return d, header


def v2_from_stream(rows, keyfn):
    """Build a v2 state from normalised rows numbered 1..n in file order (what a full load stores)."""
    d: dict[str, int] = {}
    i = 0
    for r in rows:
        i += 1
        d[unique_key(d, keyfn(r))] = (i << 64) | row_hash(r)
    return d, i


# ---------------------------------------------------------------- build

def build(workdir: str, snapshot_date: str | None = None) -> dict:
    os.makedirs(os.path.join(workdir, "downloads"), exist_ok=True)
    os.makedirs(os.path.join(workdir, "state"), exist_ok=True)
    today = snapshot_date or dt.date.today().isoformat()
    outdir = os.path.join(workdir, "sql", today)
    os.makedirs(outdir, exist_ok=True)
    meta = {"snapshot_date": today, "mode": "full", "datasets": {}, "files": []}

    with open(os.path.join(outdir, "00_schema.sql"), "w") as f:
        f.write(SCHEMA_NEXT)
    meta["files"].append(os.path.join(outdir, "00_schema.sql"))

    # --- companies
    src = resolve(DATASETS["companies"]["ckan_id"])
    zpath = os.path.join(workdir, "downloads", os.path.basename(src["url"]))
    download(src["url"], zpath, src.get("size"))
    prev = load_state(os.path.join(workdir, "state", "companies.tsv.gz"))
    cur_state: dict[str, tuple] = {}
    changes: list[tuple] = []
    w = SqlWriter(outdir, "10_companies")
    cols = ["id", "acn", "name", "type", "class", "subclass", "status", "reg_date", "dereg_date",
            "prev_state", "state_reg_num", "modified", "current", "abn", "current_name", "current_name_start"]

    v2_c: dict[str, int] = {}

    def company_rows():
        i = 0
        for p in stream_rows(zpath):
            r = company_row(p)
            if r is None:
                continue
            i += 1
            row = (i,) + r
            if r[11]:
                cur_state[r[0]] = company_current_view(r)
            v2_c[unique_key(v2_c, company_key(r))] = (i << 64) | row_hash(r)
            yield row
        meta["datasets"]["companies"] = {"rows": i, **src}

    batched_inserts(w, "companies_next", cols, company_rows())
    w.close()
    meta["files"] += w.files
    log("companies rows", meta["datasets"]["companies"]["rows"], "files", len(w.files))

    changes = company_history(prev, cur_state, today)
    write_state(os.path.join(workdir, "state", "companies.next.tsv.gz"), cur_state)
    write_v2(os.path.join(workdir, "state", "companies.v2.next.tsv.gz"), v2_c,
             {"next_id": meta["datasets"]["companies"]["rows"] + 1, "stale": 0, "snapshot_date": today,
              "source_modified": src.get("last_modified"), "rows": len(v2_c)})
    del v2_c
    cw = SqlWriter(outdir, "20_company_changes")
    batched_inserts(cw, "company_changes", ["acn", "snapshot_date", "change", "field", "old_value", "new_value"], changes)
    cw.close()
    meta["files"] += cw.files
    meta["datasets"]["companies"]["changes"] = len(changes) if prev is not None else None
    log("company changes", len(changes), "(baseline)" if prev is None else "")
    del cur_state, prev, changes

    # --- business names
    src = resolve(DATASETS["business_names"]["ckan_id"])
    zpath = os.path.join(workdir, "downloads", os.path.basename(src["url"]))
    download(src["url"], zpath, src.get("size"))
    prev = load_state(os.path.join(workdir, "state", "business_names.tsv.gz"))
    bn_state: dict[str, tuple] = {}
    changes = []
    w = SqlWriter(outdir, "30_business_names")
    cols = ["id", "name", "status", "reg_date", "cancel_date", "state_num", "state_of_reg", "abn"]

    v2_b: dict[str, int] = {}

    def bn_rows():
        i = 0
        for p in stream_rows(zpath):
            r = bn_row(p)
            if r is None:
                continue
            i += 1
            row = (i,) + r
            key = f"{row[7] or ''}|{r[0].upper()}|{row[3] or ''}"
            bn_state[key] = (row[2] or "", row[4] or "")
            v2_b[unique_key(v2_b, bn_key(r))] = (i << 64) | row_hash(r)
            yield row
        meta["datasets"]["business_names"] = {"rows": i, **src}

    batched_inserts(w, "business_names_next", cols, bn_rows())
    w.close()
    meta["files"] += w.files
    log("business names rows", meta["datasets"]["business_names"]["rows"], "files", len(w.files))

    changes = bn_history(prev, bn_state, today)
    write_state(os.path.join(workdir, "state", "business_names.next.tsv.gz"), bn_state)
    write_v2(os.path.join(workdir, "state", "business_names.v2.next.tsv.gz"), v2_b,
             {"next_id": meta["datasets"]["business_names"]["rows"] + 1, "stale": 0, "snapshot_date": today,
              "source_modified": src.get("last_modified"), "rows": len(v2_b)})
    del v2_b
    cw = SqlWriter(outdir, "40_business_name_changes")
    batched_inserts(cw, "business_name_changes",
                    ["abn", "name", "snapshot_date", "change", "field", "old_value", "new_value"], changes)
    cw.close()
    meta["files"] += cw.files
    meta["datasets"]["business_names"]["changes"] = len(changes) if prev is not None else None
    log("business-name changes", len(changes), "(baseline)" if prev is None else "")
    del bn_state, prev, changes

    # --- indexes + FTS (separate files so each import stays small and fast)
    idx = os.path.join(outdir, "50_indexes.sql")
    with open(idx, "w") as f:
        f.write(INDEX_NEXT.format(tag=today.replace("-", "") + dt.datetime.now().strftime("_%H%M%S")))
    meta["files"].append(idx)
    for table, n in (("companies", meta["datasets"]["companies"]["rows"]),
                     ("business_names", meta["datasets"]["business_names"]["rows"])):
        path = os.path.join(outdir, f"60_fts_{table}.sql")
        with open(path, "w") as f:
            for lo in range(1, n + 1, FTS_RANGE):
                hi = min(lo + FTS_RANGE - 1, n)
                f.write(f"INSERT INTO {table}_next_fts(rowid, name) SELECT id, name FROM {table}_next WHERE id BETWEEN {lo} AND {hi};\n")
        meta["files"].append(path)

    # --- metadata rows (written by the swap step)
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    meta["meta_sql"] = "".join(
        "INSERT OR REPLACE INTO dataset_meta (dataset, snapshot_date, title, source_url, source_modified, licence, licence_url, row_count, change_count, loaded_at) VALUES ("
        + ",".join(q(v) for v in (k, today, DATASETS[k]["title"], DATASETS[k]["landing"], d.get("last_modified"),
                                   d.get("licence"), d.get("licence_url"), d["rows"], d.get("changes"), now))
        + ");\n"
        for k, d in meta["datasets"].items()
    )
    with open(os.path.join(outdir, "manifest.json"), "w") as f:
        json.dump(meta, f, indent=2)
    log("built", outdir)
    return meta


def load_state(path: str):
    if not os.path.exists(path):
        return None
    out = {}
    with gzip.open(path, "rt", encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            out[parts[0]] = tuple(parts[1:])
    log("previous snapshot", path, len(out))
    return out


def write_state(path: str, state: dict):
    with gzip.open(path, "wt", encoding="utf-8") as f:
        for k, v in state.items():
            f.write(k + "\t" + "\t".join(v) + "\n")


# ---------------------------------------------------------------- load

def wrangler(db: str, remote: bool, *args: str, capture=False):
    cmd = ["wrangler", "d1", "execute", db, "--remote" if remote else "--local", "--yes", *args]
    log("$", " ".join(cmd))
    if capture:
        return subprocess.run(cmd + ["--json"], check=True, capture_output=True, text=True).stdout
    subprocess.run(cmd, check=True)


def live_tables(db: str, remote: bool) -> set[str]:
    out = wrangler(db, remote, "--command", "SELECT name FROM sqlite_master WHERE type='table'", capture=True)
    data = json.loads(out)
    return {r["name"] for r in data[0]["results"]}


def load(workdir: str, db: str, remote: bool, snapshot_date: str | None = None):
    sqlroot = os.path.join(workdir, "sql")
    stamp = snapshot_date or sorted(os.listdir(sqlroot))[-1]
    outdir = os.path.join(sqlroot, stamp)
    meta = json.load(open(os.path.join(outdir, "manifest.json")))
    if meta.get("mode") == "incremental":
        if not load_incremental(workdir, db, remote, outdir, meta):
            raise SystemExit("incremental load refused (D1 does not match the baseline); run refresh to fall back to a full reload")
        return
    if meta.get("mode") == "dry-run":
        raise SystemExit("that manifest is a dry run; nothing to load")
    done_path = os.path.join(outdir, "loaded.txt")
    done = set(open(done_path).read().split()) if os.path.exists(done_path) else set()
    for path in meta["files"]:
        if os.path.basename(path) in done:
            log("skip (already loaded)", path)
            continue
        wrangler(db, remote, f"--file={path}")
        with open(done_path, "a") as f:
            f.write(os.path.basename(path) + "\n")

    # swap staging -> live; keep last week's live as *_prev
    tables = live_tables(db, remote)
    swap = []
    for t in ("companies", "business_names"):
        if f"{t}_prev" in tables:
            swap.append(f"DROP TABLE {t}_prev_fts;" if f"{t}_prev_fts" in tables else "")
            swap.append(f"DROP TABLE {t}_prev;")
        if t in tables:
            swap.append(f"ALTER TABLE {t} RENAME TO {t}_prev;")
            if f"{t}_fts" in tables:
                swap.append(f"ALTER TABLE {t}_fts RENAME TO {t}_prev_fts;")
        swap.append(f"ALTER TABLE {t}_next RENAME TO {t};")
        swap.append(f"ALTER TABLE {t}_next_fts RENAME TO {t}_fts;")
    swap.append(meta["meta_sql"])
    swap_path = os.path.join(outdir, "90_swap.sql")
    with open(swap_path, "w") as f:
        f.write("\n".join(s for s in swap if s))
    wrangler(db, remote, f"--file={swap_path}")

    # promote the diff baseline only after a successful swap
    st = os.path.join(workdir, "state")
    for t in ("companies", "business_names"):
        nxt = os.path.join(st, f"{t}.next.tsv.gz")
        if os.path.exists(nxt):
            os.replace(nxt, os.path.join(st, f"{t}.tsv.gz"))
        nxt = os.path.join(st, f"{t}.v2.next.tsv.gz")
        if os.path.exists(nxt):
            os.replace(nxt, os.path.join(st, f"{t}.v2.tsv.gz"))
    open(os.path.join(outdir, "complete.txt"), "w").write(dt.datetime.now(dt.timezone.utc).isoformat() + "\n")
    log("loaded", stamp, "into", db)


# ---------------------------------------------------------------- incremental

INC_MAX_CHANGED = 0.30     # more than this share of rows changed -> a full reload is cheaper
INC_MAX_STALE = 0.05       # stale FTS entries above this share of rows -> rebuild with a full reload
DATASET_TABLE = {"companies": "companies", "business_names": "business_names"}


def wrangler_json(db: str, remote: bool, *args: str):
    """Run wrangler with --json; return (parsed list or None, rows_read, rows_written)."""
    cmd = ["wrangler", "d1", "execute", db, "--remote" if remote else "--local", "--yes", *args, "--json"]
    log("$", " ".join(cmd))
    out = subprocess.run(cmd, check=True, stdout=subprocess.PIPE, text=True).stdout
    try:
        data = json.loads(out[out.index("["):])
    except ValueError:
        log("could not parse wrangler JSON output")
        return None, None, None
    rr = rw = 0
    for e in data:
        m = e.get("meta") or {}
        rr += m.get("rows_read") or 0
        rw += m.get("rows_written") or 0
    return data, rr, rw


def d1_scalar_row(db: str, remote: bool, sql: str) -> dict:
    last = None
    for attempt in range(3):
        try:
            data, _, _ = wrangler_json(db, remote, "--command", sql)
            return data[0]["results"][0]
        except Exception as e:  # noqa: BLE001 - retry transient wrangler / network errors
            last = e
            log("query failed, retrying:", e)
    raise SystemExit(f"could not query D1: {last}")


def _write_next(path_dir: str, name: str, d: dict, header: dict):
    os.makedirs(path_dir, exist_ok=True)
    write_v2(os.path.join(path_dir, name), d, header)


def bootstrap_baselines(workdir: str, tables: tuple):
    """Rebuild the row-level state for a table from the zip of the last fully loaded snapshot.

    The full load numbers rows 1..n in file order, so replaying that zip reproduces the ids D1 holds."""
    sqlroot = os.path.join(workdir, "sql")
    if not os.path.isdir(sqlroot) or not os.listdir(sqlroot):
        return {}
    last = sorted(os.listdir(sqlroot))[-1]
    d = os.path.join(sqlroot, last)
    try:
        meta = json.load(open(os.path.join(d, "manifest.json")))
        done = set(open(os.path.join(d, "loaded.txt")).read().split())
    except (OSError, ValueError):
        log("bootstrap: no readable manifest/loaded.txt in", d)
        return {}
    if meta.get("mode", "full") != "full" or not os.path.exists(os.path.join(d, "90_swap.sql")) \
            or not {os.path.basename(p) for p in meta["files"]} <= done:
        log("bootstrap: latest sql dir", last, "is not a completed full load")
        return {}
    out = {}
    for t in tables:
        info = meta["datasets"].get(t)
        zpath = os.path.join(workdir, "downloads", os.path.basename(info["url"])) if info else None
        if not zpath or not os.path.exists(zpath):
            log("bootstrap: source zip for", t, "is missing:", zpath)
            continue
        log("bootstrap: replaying", zpath, "to rebuild row-level state for", t)
        if t == "companies":
            rows = (r for r in map(company_row, stream_rows(zpath)) if r is not None)
            dd, n = v2_from_stream(rows, company_key)
        else:
            rows = (r for r in map(bn_row, stream_rows(zpath)) if r is not None)
            dd, n = v2_from_stream(rows, bn_key)
        if n != info["rows"]:
            log("bootstrap:", t, "row count", n, "does not match the loaded snapshot", info["rows"])
            continue
        header = {"next_id": n + 1, "stale": 0, "snapshot_date": meta["snapshot_date"],
                  "source_modified": info.get("last_modified"), "rows": n}
        write_v2(os.path.join(workdir, "state", f"{t}.v2.tsv.gz"), dd, header)
        out[t] = (dd, header)
    return out


def diff_stream(rows, keyfn, old: dict, next_id: int, on_row=None):
    """Diff normalised rows against the v2 state `old` (consumed). Returns
    (new_state, inserts[(id,row)], updates[(id,row)], deleted_ids, unchanged, next_id)."""
    new: dict[str, int] = {}
    ins, upd, unchanged = [], [], 0
    for r in rows:
        if on_row:
            on_row(r)
        key = unique_key(new, keyfn(r))
        h = row_hash(r)
        o = old.pop(key, None)
        if o is None:
            rid = next_id
            next_id += 1
            ins.append((rid, r))
        else:
            rid = o >> 64
            if (o & MASK64) != h:
                upd.append((rid, r))
            else:
                unchanged += 1
        new[key] = (rid << 64) | h
    dels = [v >> 64 for v in old.values()]
    old.clear()
    return new, ins, upd, dels, unchanged, next_id


def batched_verb(w: SqlWriter, verb: str, table: str, cols: list, rows):
    head = f"{verb} INTO {table} ({','.join(cols)}) VALUES\n"
    buf = []
    for r in rows:
        buf.append("(" + ",".join(q(v) for v in r) + ")")
        if len(buf) >= ROWS_PER_INSERT:
            w.write(head + ",\n".join(buf) + ";\n")
            buf = []
    if buf:
        w.write(head + ",\n".join(buf) + ";\n")


def emit_delta(w: SqlWriter, table: str, cols: list, set_idx: list, ins, upd, dels):
    """Idempotent SQL for one table: UPDATE changed rows, DELETE removed rows, INSERT OR REPLACE new rows,
    then index the new ids in the contentless FTS table (skipping any id that is already indexed)."""
    data_cols = cols[1:]
    for rid, r in upd:
        w.write(f"UPDATE {table} SET " + ",".join(f"{data_cols[j]}={q(r[j])}" for j in set_idx) + f" WHERE id={rid};\n")
    for i in range(0, len(dels), 500):
        w.write(f"DELETE FROM {table} WHERE id IN (" + ",".join(str(x) for x in dels[i:i + 500]) + ");\n")
    batched_verb(w, "INSERT OR REPLACE", table, cols, ((rid,) + r for rid, r in ins))
    if ins:
        lo_all, hi_all = ins[0][0], ins[-1][0]
        for lo in range(lo_all, hi_all + 1, FTS_RANGE):
            hi = min(lo + FTS_RANGE - 1, hi_all)
            w.write(f"INSERT INTO {table}_fts(rowid, name) SELECT id, name FROM {table} WHERE id BETWEEN {lo} AND {hi} "
                    f"AND id NOT IN (SELECT rowid FROM {table}_fts WHERE rowid BETWEEN {lo} AND {hi});\n")


def pick_inc_outdir(workdir: str, today: str, dry_run: bool) -> str:
    if dry_run:
        d = os.path.join(workdir, "sql-dryrun", today)
        os.makedirs(d, exist_ok=True)
        return d
    root = os.path.join(workdir, "sql")
    os.makedirs(root, exist_ok=True)
    n = 1
    while True:
        d = os.path.join(root, f"{today}-inc" + ("" if n == 1 else str(n)))
        if not os.path.exists(os.path.join(d, "complete.txt")):
            os.makedirs(d, exist_ok=True)
            return d
        n += 1


def build_incremental(workdir: str, snapshot_date: str | None = None, dry_run: bool = False):
    """Diff the newest published snapshots against what D1 holds. Returns the manifest, or None when an
    incremental load is not possible (the caller then does a full reload); the reason is logged."""
    os.makedirs(os.path.join(workdir, "downloads"), exist_ok=True)
    st = os.path.join(workdir, "state")
    os.makedirs(st, exist_ok=True)
    today = snapshot_date or dt.date.today().isoformat()
    tables = ("companies", "business_names")

    # licence gate first (resolve() stops the run if the licence changed)
    srcs = {t: resolve(DATASETS[t]["ckan_id"]) for t in tables}

    base = {}
    for t in tables:
        v = read_v2(os.path.join(st, f"{t}.v2.tsv.gz"))
        if v is not None:
            base[t] = v
    missing = tuple(t for t in tables if t not in base)
    if missing:
        base.update(bootstrap_baselines(workdir, missing))
    for t in tables:
        if t not in base:
            log("incremental: no row-level baseline for", t, "-> full reload")
            return None
        hdr = base[t][1]
        if hdr.get("stale", 0) > INC_MAX_STALE * max(hdr.get("rows", 1), 1):
            log("incremental:", t, "has", hdr.get("stale"), "stale search-index entries -> full reload to rebuild it")
            return None

    outdir = pick_inc_outdir(workdir, today, dry_run)
    nextdir = os.path.join(outdir, "state-next") if dry_run else st
    nsuf = "v2.tsv.gz" if dry_run else "v2.next.tsv.gz"
    lsuf = "tsv.gz" if dry_run else "next.tsv.gz"
    meta = {"snapshot_date": today, "mode": "dry-run" if dry_run else "incremental", "outdir": outdir, "datasets": {}, "files": [],
            "baseline": {}, "expect": {}, "promote": [], "summary": {},
            "started": dt.datetime.now(dt.timezone.utc).isoformat()}
    summary = meta["summary"]
    meta_sql = []
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    for t in tables:
        src = srcs[t]
        old, hdr = base.pop(t)
        if src.get("last_modified") and src["last_modified"] == hdr.get("source_modified"):
            log(t, "- source unchanged since the last load (", src["last_modified"], "): nothing to do")
            summary[t] = {"skipped": True, "reason": "source unchanged since the last load",
                          "source_modified": src["last_modified"], "rows": hdr.get("rows")}
            continue
        zpath = os.path.join(workdir, "downloads", os.path.basename(src["url"]))
        download(src["url"], zpath, src.get("size"))
        prev = load_state(os.path.join(st, f"{t}.tsv.gz"))
        base_count = len(old)
        base_max = max((v >> 64 for v in old.values()), default=0)
        view: dict[str, tuple] = {}
        if t == "companies":
            def on_row(r):
                if r[11]:
                    view[r[0]] = company_current_view(r)
            rows = (r for r in map(company_row, stream_rows(zpath)) if r is not None)
            new, ins, upd, dels, unchanged, next_id = diff_stream(rows, company_key, old, hdr["next_id"], on_row)
            changes = company_history(prev, view, today)
        else:
            def on_row(r):
                view[f"{r[6] or ''}|{r[0].upper()}|{r[2] or ''}"] = (r[1] or "", r[3] or "")
            rows = (r for r in map(bn_row, stream_rows(zpath)) if r is not None)
            new, ins, upd, dels, unchanged, next_id = diff_stream(rows, bn_key, old, hdr["next_id"], on_row)
            changes = bn_history(prev, view, today)
        n_rows = len(new)
        ops = len(ins) + len(upd) + len(dels)
        by_kind: dict[str, int] = {}
        for c in changes:
            k = c[3] if t == "business_names" else c[2]
            by_kind[k] = by_kind.get(k, 0) + 1
        summary[t] = {
            "skipped": False, "source": src["url"], "source_modified_before": hdr.get("source_modified"),
            "source_modified_after": src.get("last_modified"), "rows_before": base_count, "rows_after": n_rows,
            "added": len(ins), "removed": len(dels), "changed": len(upd), "unchanged": unchanged,
            "history_rows": len(changes), "history_by_kind": by_kind,
            "history_note": "baseline: no previous compact snapshot, no history rows" if prev is None else "week-on-week diff",
        }
        log(f"{t}: {base_count} -> {n_rows}  added {len(ins)}  removed {len(dels)}  changed {len(upd)}  "
            f"unchanged {unchanged}  history rows {len(changes)}")
        if base_count and ops > INC_MAX_CHANGED * base_count:
            log(f"incremental: {ops} of {base_count} {t} rows changed (> {int(INC_MAX_CHANGED * 100)}%) -> full reload")
            return None

        cols = COMPANY_COLS if t == "companies" else BN_COLS
        set_idx = list(range(2, 15)) if t == "companies" else [1, 3]     # columns not part of the row key
        w = SqlWriter(outdir, "10_companies_delta" if t == "companies" else "30_business_names_delta")
        emit_delta(w, t, cols, set_idx, ins, upd, dels)
        w.close()
        meta["files"] += w.files
        tbl = "company_changes" if t == "companies" else "business_name_changes"
        cw = SqlWriter(outdir, "20_company_changes" if t == "companies" else "40_business_name_changes")
        # a resumed run re-applies these files: drop this snapshot's rows first so history is never doubled
        cw.write(f"DELETE FROM {tbl} WHERE snapshot_date = {q(today)};\n")
        ccols = (["acn", "snapshot_date", "change", "field", "old_value", "new_value"] if t == "companies" else
                 ["abn", "name", "snapshot_date", "change", "field", "old_value", "new_value"])
        batched_inserts(cw, tbl, ccols, changes)
        cw.close()
        meta["files"] += cw.files

        new_hdr = {"next_id": next_id, "stale": hdr.get("stale", 0) + len(dels), "snapshot_date": today,
                   "source_modified": src.get("last_modified"), "rows": n_rows}
        meta["baseline"][t] = {"count": base_count, "max_id": base_max, "snapshot_date": hdr.get("snapshot_date")}
        meta["expect"][t] = {"count": n_rows, "max_id": max((v >> 64 for v in new.values()), default=0)}
        meta["datasets"][t] = {"rows": n_rows, **{k: src.get(k) for k in ("url", "last_modified", "licence", "licence_url")},
                               "changes": len(changes) if prev is not None else None}
        meta_sql.append(
            "INSERT OR REPLACE INTO dataset_meta (dataset, snapshot_date, title, source_url, source_modified, licence, licence_url, row_count, change_count, loaded_at) VALUES ("
            + ",".join(q(v) for v in (t, today, DATASETS[t]["title"], DATASETS[t]["landing"], src.get("last_modified"),
                                      src.get("licence"), src.get("licence_url"), n_rows,
                                      len(changes) if prev is not None else None, now)) + ");\n")
        # next-state files: promoted by load_incremental only after D1 verifies
        _write_next(nextdir, f"{t}.{nsuf}", new, new_hdr)
        write_state(os.path.join(nextdir, f"{t}.{lsuf}"), view)
        meta["promote"].append(t)
        del new, ins, upd, dels, view, prev, changes, old

    meta["meta_sql"] = "".join(meta_sql)
    with open(os.path.join(outdir, "manifest.json"), "w") as f:
        json.dump(meta, f, indent=2)
    log("built", outdir)
    return meta


def write_delta(workdir: str, meta: dict, extra: dict | None = None):
    st = os.path.join(workdir, "state")
    os.makedirs(st, exist_ok=True)
    suffix = "-dryrun" if meta.get("mode") == "dry-run" else ""
    path = os.path.join(st, f"delta-{meta['snapshot_date']}{suffix}.json")
    doc = {"snapshot_date": meta["snapshot_date"], "mode": meta.get("mode"), "written_at": dt.datetime.now(dt.timezone.utc).isoformat(),
           "tables": meta.get("summary", {}), **(extra or {})}
    with open(path, "w") as f:
        json.dump(doc, f, indent=2)
    log("delta summary", path)
    return path


def print_summary(meta: dict, d1: dict | None = None):
    print(f"\nDelta for {meta['snapshot_date']} ({meta.get('mode')}):")
    for t, s in meta.get("summary", {}).items():
        if s.get("skipped"):
            print(f"  {t:15s} skipped - {s['reason']} ({s['source_modified']})")
            continue
        print(f"  {t:15s} {s['rows_before']} -> {s['rows_after']}   added {s['added']}  removed {s['removed']}  "
              f"changed {s['changed']}  unchanged {s['unchanged']}   history rows {s['history_rows']} {s['history_by_kind']}")
    if d1:
        print(f"  D1 rows written {d1.get('rows_written')}  rows read {d1.get('rows_read')}  files {d1.get('files')}")
    print()


def load_incremental(workdir: str, db: str, remote: bool, outdir: str, meta: dict) -> bool:
    """Apply an incremental manifest to D1. Returns False (nothing written) if D1 does not match the
    baseline the diff was computed against, so the caller can fall back to a full reload."""
    started = dt.datetime.now(dt.timezone.utc)
    st = os.path.join(workdir, "state")
    done_path = os.path.join(outdir, "loaded.txt")
    done = set(open(done_path).read().split()) if os.path.exists(done_path) else set()
    resuming = bool(done)
    if not meta["promote"]:
        log("nothing newer than the last load; D1 not touched")
        write_delta(workdir, meta, {"d1": {"rows_written": 0, "rows_read": 0, "files": 0}, "note": "no newer snapshot"})
        print_summary(meta, {"rows_written": 0, "rows_read": 0, "files": 0})
        open(os.path.join(outdir, "complete.txt"), "w").write(started.isoformat() + "\n")
        return True

    if not resuming:
        for t in meta["promote"]:
            b = meta["baseline"][t]
            r = d1_scalar_row(db, remote, f"SELECT COUNT(*) AS n, MAX(id) AS m FROM {DATASET_TABLE[t]}")
            s = d1_scalar_row(db, remote, f"SELECT MAX(snapshot_date) AS s FROM dataset_meta WHERE dataset = {q(t)}")
            if r["n"] != b["count"] or (r["m"] or 0) != (b["max_id"] or 0) or s["s"] != b["snapshot_date"]:
                log(f"D1 {t} does not match the baseline: D1 has {r['n']} rows, max id {r['m']}, snapshot {s['s']}; "
                    f"baseline has {b['count']} rows, max id {b['max_id']}, snapshot {b['snapshot_date']}")
                return False
        log("D1 matches the baseline; applying", len(meta["files"]), "delta files")

    rr = rw = 0
    nfiles = 0
    meta_path = os.path.join(outdir, "90_meta.sql")
    with open(meta_path, "w") as f:
        f.write(meta["meta_sql"])
    for path in meta["files"] + [meta_path]:
        if os.path.basename(path) in done:
            log("skip (already loaded)", path)
            continue
        _, r_, w_ = wrangler_json(db, remote, f"--file={path}")
        rr += r_ or 0
        rw += w_ or 0
        nfiles += 1
        with open(done_path, "a") as f:
            f.write(os.path.basename(path) + "\n")

    for t in meta["promote"]:
        e = meta["expect"][t]
        r = d1_scalar_row(db, remote, f"SELECT COUNT(*) AS n, MAX(id) AS m FROM {DATASET_TABLE[t]}")
        if r["n"] != e["count"] or (r["m"] or 0) != e["max_id"]:
            log(f"VERIFY FAILED for {t}: D1 has {r['n']} rows / max id {r['m']}, expected {e['count']} / {e['max_id']}. "
                f"State not promoted; re-run refresh to re-apply (idempotent) or use --full.")
            raise SystemExit(3)

    for t in meta["promote"]:
        for a, b in ((f"{t}.next.tsv.gz", f"{t}.tsv.gz"), (f"{t}.v2.next.tsv.gz", f"{t}.v2.tsv.gz")):
            if os.path.exists(os.path.join(st, a)):
                os.replace(os.path.join(st, a), os.path.join(st, b))
    open(os.path.join(outdir, "complete.txt"), "w").write(dt.datetime.now(dt.timezone.utc).isoformat() + "\n")
    d1 = {"rows_written": rw, "rows_read": rr, "files": nfiles, "seconds": round((dt.datetime.now(dt.timezone.utc) - started).total_seconds())}
    write_delta(workdir, meta, {"d1": d1})
    print_summary(meta, d1)
    log("incremental load complete:", meta["snapshot_date"], "into", db)
    return True


def lock(workdir: str):
    os.makedirs(workdir, exist_ok=True)
    f = open(os.path.join(workdir, ".ingest.lock"), "w")
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        raise SystemExit("another ingest run holds " + f.name)
    return f


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["build", "load", "refresh"])
    ap.add_argument("--workdir", required=True)
    ap.add_argument("--db", default="milypay-company")
    ap.add_argument("--remote", action="store_true", help="target the remote D1 database (default: local)")
    ap.add_argument("--snapshot-date", help="override the snapshot label (YYYY-MM-DD)")
    ap.add_argument("--full", action="store_true", help="refresh: full reload into *_next tables and swap (the old behaviour)")
    ap.add_argument("--dry-run", action="store_true", help="refresh: compute the incremental diff only; no D1 access, state untouched")
    a = ap.parse_args()
    wd = os.path.expanduser(a.workdir)
    if a.dry_run and (a.full or a.cmd != "refresh"):
        raise SystemExit("--dry-run only combines with `refresh` (and not with --full)")
    if a.dry_run:
        meta = build_incremental(wd, a.snapshot_date, dry_run=True)
        if meta is None:
            print("Dry run: an incremental diff is not possible (see log); a real refresh would do a full reload.")
            return
        write_delta(wd, meta)
        print_summary(meta)
        return
    _lock = lock(wd)  # noqa: F841 - held for the life of the process
    if a.cmd == "refresh" and not a.full:
        meta = build_incremental(wd, a.snapshot_date)
        if meta is not None and load_incremental(wd, a.db, a.remote, meta["outdir"], meta):
            return
        log("falling back to a full reload")
        a.full = True
    if a.cmd in ("build", "refresh"):
        m = build(wd, a.snapshot_date)
        stamp = m["snapshot_date"]
    else:
        stamp = a.snapshot_date
    if a.cmd in ("load", "refresh"):
        load(wd, a.db, a.remote, stamp)
        if a.cmd == "refresh":
            write_delta(wd, m, {"note": "full reload", "tables": {
                k: {"rows_after": v["rows"], "history_rows": v.get("changes")} for k, v in m["datasets"].items()}})


if __name__ == "__main__":
    main()
