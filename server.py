"""Run with Python 3. The tracker listens only on this computer."""
import csv
import io
import json
import os
import sqlite3
import uuid
from contextlib import closing
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = Path(os.environ.get("ZOVAC_TRACKER_DB", ROOT / "campaign.sqlite3"))
KINDS = ("companies", "challenges", "content", "activity")
ASSETS = {"/": "index.html", "/style.css": "style.css", "/app.js": "app.js"}


def now():
    return datetime.now(timezone.utc).isoformat()


def record(kind, fields, key=None):
    stamp = now()
    return {**fields, "id": key or str(uuid.uuid4()), "kind": kind,
            "created": stamp, "updated": stamp}


def store(db, row):
    db.execute("INSERT INTO records VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
               (row["id"], json.dumps(row, ensure_ascii=False)))


def read(db):
    return [json.loads(row[0]) for row in db.execute("SELECT data FROM records ORDER BY rowid")]


def intake(db, source):
    reader = csv.DictReader(io.StringIO(source.lstrip("\ufeff"), newline=""))
    if not {"Fingerprint", "Business", "Name", "Challenge"} <= set(reader.fieldnames or []):
        raise ValueError("Choose a CSV exported from the Challenges sheet.")
    rows = read(db)
    known = {row["id"] for row in rows}
    companies = {row["name"].strip().casefold(): row["id"] for row in rows
                 if row["kind"] == "companies"}
    count = 0
    for item in reader:
        fingerprint = (item.get("Fingerprint") or "").strip()
        challenge = (item.get("Challenge") or "").strip()
        if not fingerprint or not challenge:
            continue
        key = "intake:" + fingerprint
        if key in known:
            continue
        name = (item.get("Business") or "").strip() or "Business of " + (item.get("Name") or "Unknown")
        company_id = companies.get(name.casefold())
        if not company_id:
            company = record("companies", {"name": name, "email": item.get("Email") or "",
                                           "contact": item.get("Name") or "", "stage": "Replied",
                                           "market": item.get("Market") or "",
                                           "location": item.get("Country") or "",
                                           "companySize": item.get("Company size") or "",
                                           "firstTouch": touch(item, "First"),
                                           "conversionTouch": touch(item, "Latest")})
            store(db, company)
            company_id = companies[name.casefold()] = company["id"]
        store(db, record("challenges", {"name": challenge.splitlines()[0][:100], "problem": challenge,
                                        "company": company_id, "stage": "New",
                                        "intake": {k: v or "" for k, v in item.items() if k}}, key))
        known.add(key)
        count += 1
    return count


def touch(item, prefix):
    return " / ".join(item.get(f"{prefix} {field}") or "" for field in
                      ("Source", "Medium", "Campaign", "Content")).strip(" /")


class Handler(BaseHTTPRequestHandler):
    def send(self, status, payload, mime="application/json"):
        data = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(data)

    def local_host(self):
        return self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

    def do_GET(self):
        if not self.local_host():
            return self.send(403, {"error": "Open the tracker at its 127.0.0.1 address."})
        if self.path == "/api/records":
            with closing(sqlite3.connect(DB)) as db:
                return self.send(200, read(db))
        if self.path in ASSETS:
            file = ROOT / ASSETS[self.path]
            mime = {".html": "text/html", ".css": "text/css", ".js": "text/javascript"}
            return self.send(200, file.read_bytes(), mime[file.suffix] + "; charset=utf-8")
        self.send(404, {"error": "Page not found."})

    def do_POST(self):
        if not self.local_host() or self.headers.get("Origin") != "http://" + self.headers["Host"]:
            return self.send(403, {"error": "Use the tracker from its local workspace."})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size < 1 or size > 25_000_000:
                raise ValueError("The request must be between 1 byte and 25 MB.")
            payload = json.loads(self.rfile.read(size))
            with closing(sqlite3.connect(DB)) as db, db:
                db.execute("BEGIN IMMEDIATE")
                result = self.write(db, payload)
            self.send(200, result)
        except (ValueError, TypeError, KeyError) as error:
            self.send(400, {"error": str(error)})
        except sqlite3.Error:
            self.send(500, {"error": "The database could not save this change. Try again."})

    def write(self, db, payload):
        if self.path == "/api/intake":
            return {"count": intake(db, payload["csv"])}
        rows = {row["id"]: row for row in read(db)}
        if self.path == "/api/restore":
            if rows:
                raise ValueError("Restore requires an empty tracker. Use a separate database file.")
            backup = payload["records"]
            ids = set()
            if payload.get("version") != 1 or not isinstance(backup, list):
                raise ValueError("Choose a tracker backup (version 1).")
            for row in backup:
                if (not isinstance(row, dict) or row.get("kind") not in KINDS or
                        not all(isinstance(row.get(key), str) and row[key] for key in
                                ("name", "id", "created", "updated")) or row["id"] in ids):
                    raise ValueError("The backup contains an invalid record.")
                ids.add(row["id"])
                store(db, row)
            return {"count": len(ids)}
        if self.path != "/api/record":
            raise ValueError("Unknown operation.")
        kind = payload["kind"]
        fields = payload["fields"]
        if kind not in KINDS or not isinstance(fields, dict) or not all(isinstance(v, str) for v in fields.values()):
            raise ValueError("Invalid record.")
        fields = {key: value.strip() for key, value in fields.items()
                  if key not in ("id", "kind", "created", "updated", "intake")}
        if not fields.get("name"):
            raise ValueError("Enter a name or title.")
        if kind == "companies" and any(row["kind"] == kind and
                row["name"].casefold() == fields["name"].casefold() and row["id"] != payload.get("id")
                for row in rows.values()):
            raise ValueError("This company is already in the tracker. Search for its name to open it.")
        for field, target in (("company", "companies"), ("challenge", "challenges")):
            key = fields.get(field)
            if key and rows.get(key, {}).get("kind") != target:
                raise ValueError("Choose an existing linked record.")
        if kind == "challenges":
            if not fields.get("company"):
                raise ValueError("Choose a company for this challenge.")
            if fields.get("stage") == "Verified complete" and not all(
                    fields.get(key) for key in ("outcome", "evidence", "verifiedOn")):
                raise ValueError("Record the outcome, evidence and verification date before marking complete.")
        if kind == "activity" and not fields.get("company"):
            raise ValueError("Choose a company for this activity.")
        key = payload.get("id")
        if key:
            current = rows.get(key)
            if not current or current["kind"] != kind:
                raise ValueError("The record could not be found.")
            if payload.get("updated") != current["updated"]:
                raise ValueError("This record changed in another tab. Close and reopen it before editing.")
            row = {**current, **fields, "updated": now()}
        else:
            row = record(kind, fields)
        store(db, row)
        return row


if __name__ == "__main__":
    os.umask(0o077)
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, data TEXT NOT NULL)")
    port = int(os.environ.get("ZOVAC_TRACKER_PORT", "8765"))
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        print(f"ZOVAC 50/50 Tracker · http://127.0.0.1:{port}", flush=True)
        server.serve_forever()
