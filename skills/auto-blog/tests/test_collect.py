import json
import sqlite3
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import collect

SCOPE = {
    "owners": ["me"], "blockedPaths": ["/code/client"], "blockedTerms": ["acme"],
    "allowedPaths": ["/scratch"], "allowedThreads": [],
}
REMOTES = {"/code/mine": "me/mine", "/code/theirs": "them/theirs", "/code/client/app": "me/app",
           "/code/evil": "https://example.com/me/evil"}
SINCE, UNTIL = "2026-01-02T00:00:00.000Z", "2026-01-09T00:00:00.000Z"


class CollectTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.executescript("""
            CREATE TABLE projection_projects (project_id, title, workspace_root);
            CREATE TABLE orchestration_v2_projection_threads (thread_id, project_id, title, deleted_at, payload_json);
            CREATE TABLE orchestration_v2_projection_messages (thread_id, run_id, role, created_at, payload_json);
            CREATE TABLE orchestration_v2_projection_runs (thread_id, status, requested_at, completed_at);
        """)

    def thread(self, name, root, text="hello", at="2026-01-05T10:00:00.000Z", worktree=None, parent=None,
               status="completed", done="2026-01-05T11:00:00.000Z", title=None):
        self.db.execute("INSERT INTO projection_projects VALUES (?, ?, ?)", (name, root, root))
        lineage = {"relationshipToParent": parent}
        self.db.execute("INSERT INTO orchestration_v2_projection_threads VALUES (?, ?, ?, NULL, ?)",
                        (name, name, title or name, json.dumps({"worktreePath": worktree, "lineage": lineage})))
        self.message(name, "user", text, at)
        self.db.execute("INSERT INTO orchestration_v2_projection_runs VALUES (?, ?, ?, ?)", (name, status, at, done))

    def message(self, name, role, text, at):
        payload = {"role": role, "text": text, "createdBy": "user" if role == "user" else "agent"}
        self.db.execute("INSERT INTO orchestration_v2_projection_messages VALUES (?, 'r', ?, ?, ?)",
                        (name, role, at, json.dumps(payload)))

    def run_list(self, **options):
        return collect.collect(self.db, SCOPE, SINCE, UNTIL, remote=REMOTES.get, **options)

    def listed(self, **options):
        return {t["id"] for p in self.run_list(**options)["projects"] for t in p["threads"]}

    def test_only_personal_work_is_listed(self):
        self.thread("mine", "/code/mine")
        self.thread("scratch", "/scratch")
        self.thread("theirs", "/code/theirs")
        self.thread("client", "/code/client/app")
        self.thread("elsewhere", "/code/evil")
        self.thread("local", "/code/unknown")
        self.thread("lookalike", "/scratch-other")
        self.thread("worktree", "/code/mine", worktree="/code/client/app")
        self.assertEqual(self.listed(), {"mine", "scratch"})

    def test_blocked_terms_hold_back_a_thread_wherever_they_appear(self):
        self.thread("asked", "/scratch", text="fix the ACME login")
        self.thread("titled", "/scratch", title="Acme login")
        self.thread("answered", "/scratch")
        self.message("answered", "assistant", "done for Acme", "2025-12-01T00:00:00.000Z")
        self.assertEqual(self.listed(), set())
        self.assertEqual(self.run_list()["heldBack"], {"/scratch: blocked term": 3})
        with self.assertRaises(collect.ScopeError):
            collect.read(self.db, SCOPE, "asked", SINCE, UNTIL, 100, remote=REMOTES.get)

    def test_window_subagents_and_skipped_threads(self):
        self.thread("old", "/code/mine", at="2026-01-01T23:59:59.999Z")
        self.thread("start", "/code/mine", at=SINCE)
        self.thread("end", "/code/mine", at=UNTIL)
        self.thread("child", "/code/mine", parent="subagent")
        self.thread("fork", "/code/mine", parent="fork")
        self.thread("self", "/code/mine")
        self.assertEqual(self.listed(skip={"self"}), {"start", "fork"})

    def test_unfinished_work_waits_for_the_next_update(self):
        self.thread("busy", "/code/mine", status="running", done=None)
        self.thread("late", "/code/mine", done="2026-01-10T00:00:00.000Z")
        run = self.run_list()
        self.assertEqual(run["projects"], [])
        self.assertEqual({d["threadId"] for d in run["deferred"]}, {"busy", "late"})

        self.db.execute("UPDATE orchestration_v2_projection_runs SET status = 'completed', completed_at = ?",
                        ("2026-01-10T00:00:00.000Z",))
        later = collect.collect(self.db, SCOPE, UNTIL, "2026-01-16T00:00:00.000Z", run["deferred"], remote=REMOTES.get)
        self.assertEqual({t["id"] for p in later["projects"] for t in p["threads"]}, {"busy", "late"})

    def test_read_pairs_each_question_with_its_final_answer(self):
        self.thread("mine", "/code/mine", text="add a map")
        self.message("mine", "assistant", "looking", "2026-01-05T10:01:00.000Z")
        self.message("mine", "assistant", "map added", "2026-01-05T10:02:00.000Z")
        got = collect.read(self.db, SCOPE, "mine", SINCE, UNTIL, 100, remote=REMOTES.get)
        self.assertEqual(got["turns"], [{"asked": "add a map", "answered": "map added"}])

    def test_missing_or_empty_scope_stops_the_run(self):
        with self.assertRaises(collect.ScopeError):
            collect.load_scope(Path("/nonexistent/scope.json"))


if __name__ == "__main__":
    unittest.main()
