import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from pydantic import ValidationError

from control_plane import (
    AGENT_ID,
    ControlPlaneError,
    KeywordResearchRequest,
    create_keyword_research_task,
    validate_request,
)
from main import KeywordResearchAction, app


class FakeKanban:
    def connect(self, path):
        connection = sqlite3.connect(path)
        connection.row_factory = sqlite3.Row
        return connection

    def create_task(self, connection, **values):
        existing = connection.execute(
            "SELECT id FROM tasks WHERE idempotency_key = ? AND status != 'archived'",
            (values["idempotency_key"],),
        ).fetchone()
        if existing:
            return existing["id"]
        task_id = "t_control_1"
        connection.execute(
            "INSERT INTO tasks (id, status, idempotency_key, assignee, workspace_path, body) "
            "VALUES (?, 'ready', ?, ?, ?, ?)",
            (task_id, values["idempotency_key"], values["assignee"], values["workspace_path"], values["body"]),
        )
        connection.commit()
        return task_id


class ControlPlaneTests(unittest.TestCase):
    def request(self, **overrides):
        values = {"agent_id": AGENT_ID, "topic": "stained glass classes for beginners"}
        values.update(overrides)
        return KeywordResearchRequest(**values)

    def assert_rejected(self, request=None, key="phase8c1-request-0001", code=None):
        with self.assertRaises(ControlPlaneError) as caught:
            validate_request(request or self.request(), key)
        if code:
            self.assertEqual(caught.exception.code, code)

    def test_only_canonical_agent_is_allowed(self):
        self.assert_rejected(self.request(agent_id="ssg-classes-blog-writer"), code="agent_not_allowed")

    def test_legacy_task_and_agent_writes_are_removed_but_keyword_research_remains(self):
        write_routes = {
            (route.path, method)
            for route in app.routes
            for method in getattr(route, "methods", set())
            if method in {"POST", "PUT", "PATCH", "DELETE"}
        }
        self.assertIn(("/api/control/keyword-research", "POST"), write_routes)
        self.assertNotIn(("/api/tasks", "POST"), write_routes)
        self.assertNotIn(("/api/agents/{profile_id}/{action}", "POST"), write_routes)
        self.assertNotIn(("/api/ssg-blog-pipeline/workflows/{workflow_id}/approve", "POST"), write_routes)
        self.assertNotIn(("/api/ssg-blog-pipeline/workflows/{workflow_id}/reject", "POST"), write_routes)
        self.assertNotIn(("/api/ssg-blog-pipeline/workflows/{workflow_id}/mark-published", "POST"), write_routes)
        self.assertEqual(write_routes, {("/api/control/keyword-research", "POST")})

    def test_idempotency_key_is_required_and_constrained(self):
        self.assert_rejected(key="short", code="invalid_idempotency_key")
        self.assert_rejected(key="bad key with spaces", code="invalid_idempotency_key")

    def test_topic_is_required_and_bounded(self):
        self.assert_rejected(self.request(topic=" "), code="invalid_topic")
        self.assert_rejected(self.request(topic="a" * 161), code="invalid_topic")

    def test_control_and_shell_characters_are_rejected(self):
        for topic in ("safe topic\nrun command", "safe topic; rm files", "safe topic $(command)"):
            self.assert_rejected(self.request(topic=topic), code="invalid_topic")

    def test_external_urls_are_rejected(self):
        self.assert_rejected(self.request(topic="research https://example.com"))
        self.assert_rejected(self.request(research_context="See www.example.com"))

    def test_context_is_optional_but_bounded(self):
        self.assertEqual(validate_request(self.request(), "phase8c1-request-0001").research_context, None)
        self.assert_rejected(self.request(research_context="x" * 501), code="invalid_research_context")

    def test_http_schema_rejects_missing_topic_and_malformed_types(self):
        with self.assertRaises(ValidationError):
            KeywordResearchAction.model_validate({"agent_id": AGENT_ID})
        with self.assertRaises(ValidationError):
            KeywordResearchAction.model_validate({"agent_id": AGENT_ID, "topic": ["not", "text"]})

    def test_http_schema_rejects_execution_controls_and_paths(self):
        base = {"agent_id": AGENT_ID, "topic": "beginner stained glass classes"}
        for field, value in (
            ("command", "run-agent"), ("path", "/tmp/work"), ("profile", "other-agent"),
            ("provider", "arbitrary"), ("model", "arbitrary"), ("status", "completed"),
            ("environment", {"KEY": "value"}), ("capability", "publishing"),
        ):
            with self.subTest(field=field), self.assertRaises(ValidationError):
                KeywordResearchAction.model_validate({**base, field: value})

    def test_native_kanban_idempotency_returns_same_task(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            db = root / "kanban.db"
            connection = sqlite3.connect(db)
            connection.execute(
                "CREATE TABLE tasks (id TEXT, status TEXT, idempotency_key TEXT, assignee TEXT, "
                "workspace_path TEXT, body TEXT, created_at INTEGER DEFAULT 0)"
            )
            connection.commit()
            connection.close()
            profile = root / "profile"
            workspace = root / "workspace"
            profile.mkdir()
            workspace.mkdir()
            (profile / "profile.yaml").write_text("name: test\n")
            kwargs = dict(
                db_path=db, profile_dir=profile, workspace_dir=workspace,
                hermes_root=root, kanban_module=FakeKanban(),
            )
            first = create_keyword_research_task(self.request(), "phase8c1-request-0001", **kwargs)
            second = create_keyword_research_task(self.request(), "phase8c1-request-0001", **kwargs)
            self.assertEqual(first["task_id"], second["task_id"])
            self.assertFalse(first["duplicate"])
            self.assertTrue(second["duplicate"])
            connection = sqlite3.connect(db)
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM tasks").fetchone()[0], 1)
            row = connection.execute("SELECT assignee, workspace_path, body FROM tasks").fetchone()
            connection.close()
            self.assertEqual(row[0], AGENT_ID)
            self.assertEqual(row[1], str(workspace))
            self.assertIn("Do not publish", row[2])

    def test_second_active_keyword_research_task_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            db = root / "kanban.db"
            connection = sqlite3.connect(db)
            connection.execute(
                "CREATE TABLE tasks (id TEXT, status TEXT, idempotency_key TEXT, assignee TEXT, "
                "workspace_path TEXT, body TEXT, created_at INTEGER DEFAULT 0)"
            )
            connection.commit()
            connection.close()
            profile = root / "profile"
            workspace = root / "workspace"
            profile.mkdir()
            workspace.mkdir()
            (profile / "profile.yaml").write_text("name: test\n")
            kwargs = dict(
                db_path=db, profile_dir=profile, workspace_dir=workspace,
                hermes_root=root, kanban_module=FakeKanban(),
            )
            create_keyword_research_task(self.request(), "phase8c3-request-0001", **kwargs)
            with self.assertRaises(ControlPlaneError) as caught:
                create_keyword_research_task(self.request(topic="another safe topic"), "phase8c3-request-0002", **kwargs)
            self.assertEqual(caught.exception.status_code, 409)
            self.assertEqual(caught.exception.code, "keyword_research_already_active")

    def test_concurrent_requests_create_at_most_one_active_task(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            db = root / "kanban.db"
            connection = sqlite3.connect(db)
            connection.execute(
                "CREATE TABLE tasks (id TEXT, status TEXT, idempotency_key TEXT, assignee TEXT, "
                "workspace_path TEXT, body TEXT, created_at INTEGER DEFAULT 0)"
            )
            connection.commit()
            connection.close()
            profile = root / "profile"
            workspace = root / "workspace"
            profile.mkdir()
            workspace.mkdir()
            (profile / "profile.yaml").write_text("name: test\n")
            kwargs = dict(
                db_path=db, profile_dir=profile, workspace_dir=workspace,
                hermes_root=root, kanban_module=FakeKanban(),
            )

            def submit(index):
                try:
                    return create_keyword_research_task(
                        self.request(topic=f"safe topic {index}"), f"phase8c3-concurrent-{index}", **kwargs,
                    )
                except ControlPlaneError as exc:
                    return exc.code

            with ThreadPoolExecutor(max_workers=2) as executor:
                results = list(executor.map(submit, (1, 2)))
            self.assertEqual(sum(isinstance(item, dict) for item in results), 1)
            self.assertEqual(results.count("keyword_research_already_active"), 1)
            connection = sqlite3.connect(db)
            self.assertEqual(connection.execute(
                "SELECT COUNT(*) FROM tasks WHERE status IN ('ready', 'running')"
            ).fetchone()[0], 1)
            connection.close()

    def test_missing_profile_fails_closed(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            db = root / "kanban.db"
            db.touch()
            workspace = root / "workspace"
            workspace.mkdir()
            with self.assertRaises(ControlPlaneError) as caught:
                create_keyword_research_task(
                    self.request(), "phase8c1-request-0001", db_path=db,
                    profile_dir=root / "missing", workspace_dir=workspace,
                    hermes_root=root, kanban_module=FakeKanban(),
                )
            self.assertEqual(caught.exception.code, "approved_profile_unavailable")


if __name__ == "__main__":
    unittest.main()
