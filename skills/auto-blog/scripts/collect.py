#!/usr/bin/env python3
"""List and read the T3 Code threads that may appear in the blog.

Opens T3 Code's database read-only, so no thread is changed, woken or reordered.
The scope filter runs here, before any message reaches an agent.
"""
import argparse
import json
import os
import re
import sqlite3
import subprocess
import sys
from collections import Counter
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

REPO = Path(__file__).resolve().parents[3]
T3 = Path.home() / ".t3/userdata"
SCOPE = Path.home() / ".config/auto-blog/scope.json"
STATE = REPO / "content/state.json"
DRAFT = REPO / ".draft"
UNFINISHED = ("queued", "preparing", "starting", "running", "waiting")
MEDIA = re.compile(r"!\[([^\]]*)\]\((?:<([^>]+)>|(/[^)]+))\)")
MEDIA_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp4", ".mov", ".webm"}


class ScopeError(Exception):
    pass


def iso(text):
    """Normalise a local or UTC ISO time to the format T3 Code stores."""
    when = datetime.fromisoformat(text.replace("Z", "+00:00")).astimezone(timezone.utc)
    return when.strftime("%Y-%m-%dT%H:%M:%S.") + f"{when.microsecond // 1000:03d}Z"


def load_scope(path=SCOPE):
    try:
        scope = json.loads(path.read_text())
    except FileNotFoundError:
        raise ScopeError(f"{path} is missing. Create it before reading threads; see the skill's Scope section.")
    for key in ("owners", "blockedPaths", "blockedTerms"):
        if not scope.get(key):
            raise ScopeError(f"{path} needs a non-empty '{key}' list.")
    return {
        "owners": [o.lower() for o in scope["owners"]],
        "blockedPaths": [os.path.expanduser(p).rstrip("/") for p in scope["blockedPaths"]],
        "blockedTerms": [t.lower() for t in scope["blockedTerms"]],
        "allowedPaths": [os.path.expanduser(p).rstrip("/") for p in scope.get("allowedPaths", [])],
        "allowedThreads": scope.get("allowedThreads", []),
    }


def inside(path, roots):
    return any(path == root or path.startswith(root + "/") for root in roots)


def origin(root):
    """owner/name on GitHub, another remote's URL, or None without a remote."""
    done = subprocess.run(["git", "-C", root, "remote", "get-url", "origin"], capture_output=True, text=True)
    url = done.stdout.strip()
    if done.returncode or not url:
        return None
    match = re.search(r"github\.com[:/]([^/]+)/(.+?)(?:\.git)?/?$", url)
    return f"{match[1]}/{match[2]}" if match else url


def project_rule(root, scope, remote=origin):
    """(allowed, reason, repo) for a project folder, using only its path and remote."""
    if not root:
        return False, "unknown project", None
    if inside(root, scope["blockedPaths"]):
        return False, "blocked path", None
    repo = remote(root)
    if repo and repo.split("/")[0].lower() in scope["owners"] and repo.count("/") == 1:
        return True, None, repo
    if inside(root, scope["allowedPaths"]):
        return True, None, repo
    return False, "someone else's repo" if repo else "folder not allowed yet", repo


def connect(path):
    return closing(sqlite3.connect(Path(path).resolve().as_uri() + "?mode=ro", uri=True))


def blocked_term(db, thread_id, title, scope):
    """True when the title or any message, at any time, contains a blocked term."""
    texts = [title] + [r[0] or "" for r in db.execute(
        "SELECT json_extract(payload_json, '$.text') FROM orchestration_v2_projection_messages WHERE thread_id = ?",
        (thread_id,))]
    return any(term in text.lower() for text in texts for term in scope["blockedTerms"])


def judge(db, row, scope, remote=origin):
    """(allowed, reason, repo) for one thread row."""
    thread_id, title, root, worktree = row
    allowed, reason, repo = project_rule(root, scope, remote)
    if not allowed:
        return allowed, reason, repo
    if worktree and inside(worktree, scope["blockedPaths"]):
        return False, "blocked path", repo
    if thread_id not in scope["allowedThreads"] and blocked_term(db, thread_id, title, scope):
        return False, "blocked term", repo
    return True, None, repo


THREAD = """
    SELECT t.thread_id, t.title, p.workspace_root, json_extract(t.payload_json, '$.worktreePath')
    FROM orchestration_v2_projection_threads t
    LEFT JOIN projection_projects p ON p.project_id = t.project_id
"""


def link(thread_id):
    try:
        environment = (T3 / "environment-id").read_text().strip()
    except OSError:
        return None
    return f"t3-thread://v2/{environment}/{quote(thread_id, safe=':%')}"


def collect(db, scope, since, until, deferred=(), skip=(), remote=origin):
    starts = {d["threadId"]: d["since"] for d in deferred}
    first = min([since, *starts.values()])
    seen = {}
    for thread_id, created in db.execute("""
        SELECT m.thread_id, m.created_at FROM orchestration_v2_projection_messages m
        JOIN orchestration_v2_projection_threads t USING (thread_id)
        WHERE m.role = 'user' AND m.created_at >= ? AND m.created_at < ?
          AND json_extract(m.payload_json, '$.createdBy') = 'user' AND t.deleted_at IS NULL
          AND json_extract(t.payload_json, '$.lineage.relationshipToParent') IS NOT 'subagent'
        ORDER BY m.created_at""", (first, until)):
        if thread_id not in skip and created >= starts.get(thread_id, since):
            seen.setdefault(thread_id, []).append(created)

    projects, held, pending, cache = {}, Counter(), [], {}

    def remembered(root):
        if root not in cache:
            cache[root] = remote(root)
        return cache[root]

    for thread_id, times in seen.items():
        row = db.execute(THREAD + " WHERE t.thread_id = ?", (thread_id,)).fetchone()
        name = db.execute("""SELECT p.title FROM orchestration_v2_projection_threads t
            LEFT JOIN projection_projects p ON p.project_id = t.project_id WHERE t.thread_id = ?""",
            (thread_id,)).fetchone()[0]
        allowed, reason, repo = judge(db, row, scope, remembered)
        if not allowed:
            held[f"{name}: {reason}"] += 1
            continue
        start = starts.get(thread_id, since)
        busy = db.execute(f"""SELECT 1 FROM orchestration_v2_projection_runs WHERE thread_id = ?
            AND requested_at < ? AND (status IN ({','.join('?' * len(UNFINISHED))}) OR completed_at >= ?) LIMIT 1""",
            (thread_id, until, *UNFINISHED, until)).fetchone()
        if busy:
            pending.append({"threadId": thread_id, "since": start})
            continue
        project = projects.setdefault(name, {"project": name, "root": row[2], "repo": repo, "threads": []})
        project["threads"].append({"id": thread_id, "title": row[1], "link": link(thread_id), "since": start,
                                   "messages": len(times), "last": times[-1]})
    ordered = sorted(projects.values(), key=lambda p: -sum(t["messages"] for t in p["threads"]))
    return {"since": since, "until": until, "projects": ordered, "heldBack": dict(held), "deferred": pending}


def attachment(item):
    found = sorted((T3 / "attachments").glob(item["id"] + ".*")) if re.fullmatch(r"[\w-]+", item.get("id", "")) else []
    return str(found[0]) if found else None


def media_of(message):
    for item in message.get("attachments") or []:
        path = attachment(item)
        if path and Path(path).suffix.lower() in MEDIA_TYPES:
            yield {"path": path, "from": "Viktor", "label": item.get("name")}
    for label, bracketed, plain in MEDIA.findall(message.get("text") or ""):
        path = bracketed or plain
        if path.startswith("/") and Path(path).suffix.lower() in MEDIA_TYPES and Path(path).is_file():
            yield {"path": path, "from": "agent", "label": label}


def clip(text, limit):
    text = re.sub(r"!\[([^\]]*)\]\(t3-context:[^)]*\)", r"[image \1]", text).strip()
    return text if len(text) <= limit else text[: limit * 2 // 3] + " […] " + text[-limit // 3:]


def read(db, scope, thread_id, since, until, limit, remote=origin):
    """The user's messages plus the last answer to each, and the images either side used."""
    row = db.execute(THREAD + " WHERE t.thread_id = ?", (thread_id,)).fetchone()
    if not row:
        raise ScopeError(f"No thread {thread_id}.")
    allowed, reason, repo = judge(db, row, scope, remote)
    if not allowed:
        raise ScopeError(f"Thread {thread_id} is out of scope: {reason}.")
    turns, media = [], []
    for run_id, payload in db.execute("""
        SELECT run_id, payload_json FROM orchestration_v2_projection_messages
        WHERE thread_id = ? AND created_at >= ? AND created_at < ? ORDER BY created_at, rowid""",
        (thread_id, since, until)):
        message = json.loads(payload)
        media += media_of(message)
        if message["role"] == "user" and message.get("createdBy") == "user":
            turns.append({"run": run_id, "asked": clip(message.get("text") or "", limit), "answered": None})
        elif message["role"] == "assistant" and turns and message.get("text"):
            turns[-1]["answered"] = clip(message["text"], limit)
    for turn in turns:
        del turn["run"]
    unique = list({m["path"]: m for m in media}.values())
    return {"id": thread_id, "title": row[1], "root": row[2], "repo": repo, "turns": turns, "media": unique}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=T3 / "statev2.sqlite")
    commands = parser.add_subparsers(dest="command", required=True)
    listing = commands.add_parser("list", help="threads since the last update, saved to .draft/run.json")
    listing.add_argument("--since", help="only needed for the first update")
    listing.add_argument("--until")
    reading = commands.add_parser("read", help="what was asked and answered in listed threads")
    reading.add_argument("threads", nargs="+")
    reading.add_argument("--limit", type=int, default=1500, help="characters kept per message")
    commands.add_parser("stamp", help="write the run's end time to content/state.json")
    args = parser.parse_args()

    run_file = DRAFT / "run.json"
    if args.command == "stamp":
        run = json.loads(run_file.read_text())
        STATE.write_text(json.dumps({"lastUpdatedAt": run["until"], "deferred": run["deferred"]}, indent=2) + "\n")
        return print(f"The next update starts at {run['until']}.")

    scope = load_scope()
    with connect(args.db) as db:
        db.execute("BEGIN")
        if args.command == "list":
            state = json.loads(STATE.read_text())
            since = args.since or state["lastUpdatedAt"]
            if not since:
                raise ScopeError("The blog has no previous update. Pass --since for the first one.")
            until = iso(args.until) if args.until else iso(datetime.now(timezone.utc).isoformat())
            own = os.environ.get("T3CODE_THREAD_ID")
            run = collect(db, scope, iso(since), until, state["deferred"], {own} if own else ())
            DRAFT.mkdir(exist_ok=True)
            run_file.write_text(json.dumps(run, indent=2, ensure_ascii=False) + "\n")
            print(json.dumps(run, indent=1, ensure_ascii=False))
        else:
            run = json.loads(run_file.read_text())
            starts = {t["id"]: t["since"] for p in run["projects"] for t in p["threads"]}
            for thread_id in args.threads:
                if thread_id not in starts:
                    raise ScopeError(f"{thread_id} is not in this run's list.")
                print(json.dumps(read(db, scope, thread_id, starts[thread_id], run["until"], args.limit),
                                 indent=1, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (ScopeError, sqlite3.Error, OSError) as error:
        sys.exit(f"collect.py: {error}")
