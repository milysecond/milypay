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

Usage:
  python3 scripts/company-data/ingest.py build --workdir ~/milypay-company-data
  python3 scripts/company-data/ingest.py load  --workdir ~/milypay-company-data --db milypay-company --remote
  python3 scripts/company-data/ingest.py refresh --workdir ~/milypay-company-data --db milypay-company --remote

Keep --workdir between runs: state/ holds last week's snapshot for the diff.
"""

from __future__ import annotations

import argparse
import datetime as dt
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

CKAN = "https://data.gov.au/data/api/3/action/package_show?id="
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
        "licence": pkg.get("license_title"),
        "licence_url": pkg.get("license_url"),
    }


def download(url: str, dest: str) -> None:
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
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

INDEX_NEXT = """
CREATE INDEX idx_companies_next_acn ON companies_next(acn);
CREATE INDEX idx_companies_next_abn ON companies_next(abn) WHERE abn IS NOT NULL;
CREATE INDEX idx_business_names_next_abn ON business_names_next(abn);
"""


# ---------------------------------------------------------------- build

def build(workdir: str, snapshot_date: str | None = None) -> dict:
    os.makedirs(os.path.join(workdir, "downloads"), exist_ok=True)
    os.makedirs(os.path.join(workdir, "state"), exist_ok=True)
    today = snapshot_date or dt.date.today().isoformat()
    outdir = os.path.join(workdir, "sql", today)
    os.makedirs(outdir, exist_ok=True)
    meta = {"snapshot_date": today, "datasets": {}, "files": []}

    with open(os.path.join(outdir, "00_schema.sql"), "w") as f:
        f.write(SCHEMA_NEXT)
    meta["files"].append(os.path.join(outdir, "00_schema.sql"))

    # --- companies
    src = resolve(DATASETS["companies"]["ckan_id"])
    zpath = os.path.join(workdir, "downloads", os.path.basename(src["url"]))
    download(src["url"], zpath)
    prev = load_state(os.path.join(workdir, "state", "companies.tsv.gz"))
    cur_state: dict[str, tuple] = {}
    changes: list[tuple] = []
    w = SqlWriter(outdir, "10_companies")
    cols = ["id", "acn", "name", "type", "class", "subclass", "status", "reg_date", "dereg_date",
            "prev_state", "state_reg_num", "modified", "current", "abn", "current_name", "current_name_start"]

    def company_rows():
        i = 0
        for p in stream_rows(zpath):
            acn = digits(p[1], 9)
            name = clean(p[0])
            if not acn or not name:
                continue
            i += 1
            current = 1 if p[11].strip() == "Y" else 0
            row = (i, acn, name, p[2].strip() or None, p[3].strip() or None, p[4].strip() or None,
                   p[5].strip() or None, iso(p[6]), iso(p[7]), p[8].strip() or None, p[9].strip() or None,
                   1 if p[10].strip() == "Y" else 0, current, digits(p[12], 11), clean(p[13]) or None, iso(p[14]))
            if current:
                cur_state[acn] = (name, row[6] or "", row[8] or "", row[3] or "", row[4] or "", row[13] or "")
            yield row
        meta["datasets"]["companies"] = {"rows": i, **src}

    batched_inserts(w, "companies_next", cols, company_rows())
    w.close()
    meta["files"] += w.files
    log("companies rows", meta["datasets"]["companies"]["rows"], "files", len(w.files))

    if prev is not None:
        fields = ("name", "status", "dereg_date", "type", "class", "abn")
        for acn, new in cur_state.items():
            old = prev.get(acn)
            if old is None:
                changes.append((acn, today, "added", None, None, None))
                continue
            for k, a, b in zip(fields, old, new):
                if a != b:
                    kind = "renamed" if k == "name" else ("deregistered" if k == "status" and b == "DRGD" else "changed")
                    changes.append((acn, today, kind, k, a or None, b or None))
        for acn in prev.keys() - cur_state.keys():
            changes.append((acn, today, "removed_from_dataset", None, None, None))
    write_state(os.path.join(workdir, "state", "companies.next.tsv.gz"), cur_state)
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
    download(src["url"], zpath)
    prev = load_state(os.path.join(workdir, "state", "business_names.tsv.gz"))
    bn_state: dict[str, tuple] = {}
    changes = []
    w = SqlWriter(outdir, "30_business_names")
    cols = ["id", "name", "status", "reg_date", "cancel_date", "state_num", "state_of_reg", "abn"]

    def bn_rows():
        i = 0
        for p in stream_rows(zpath):
            name = clean(p[1])
            if not name:
                continue
            i += 1
            row = (i, name, p[2].strip() or None, iso(p[3]), iso(p[4]), p[5].strip() or None,
                   p[6].strip() or None, digits(p[7], 11))
            key = f"{row[7] or ''}|{name.upper()}|{row[3] or ''}"
            bn_state[key] = (row[2] or "", row[4] or "")
            yield row
        meta["datasets"]["business_names"] = {"rows": i, **src}

    batched_inserts(w, "business_names_next", cols, bn_rows())
    w.close()
    meta["files"] += w.files
    log("business names rows", meta["datasets"]["business_names"]["rows"], "files", len(w.files))

    if prev is not None:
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
    write_state(os.path.join(workdir, "state", "business_names.next.tsv.gz"), bn_state)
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
        f.write(INDEX_NEXT)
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
    log("loaded", stamp, "into", db)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["build", "load", "refresh"])
    ap.add_argument("--workdir", required=True)
    ap.add_argument("--db", default="milypay-company")
    ap.add_argument("--remote", action="store_true", help="target the remote D1 database (default: local)")
    ap.add_argument("--snapshot-date", help="override the snapshot label (YYYY-MM-DD)")
    a = ap.parse_args()
    wd = os.path.expanduser(a.workdir)
    if a.cmd in ("build", "refresh"):
        build(wd, a.snapshot_date)
    if a.cmd in ("load", "refresh"):
        load(wd, a.db, a.remote, a.snapshot_date)


if __name__ == "__main__":
    main()
