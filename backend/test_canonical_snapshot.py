import json
import logging
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from canonical_snapshot import build_canonical_snapshot, contains_secret_like_fields, read_local_sources
from runtime_telemetry import emit_safely

NOW = datetime(2026, 8, 13, 20, 0, tzinfo=timezone.utc)


def source(**overrides):
    value = {"tasks": [], "runs": [], "events": [], "costs": [], "automations": [], "workflows": []}
    value.update(overrides)
    return value


class CanonicalSnapshotTests(unittest.TestCase):
    def runtime_task(self, **overrides):
        value = {
            "id": "t1", "title": "Observed work", "assignee": "ssg-classes-keyword-research",
            "status": "running", "created_at": int(NOW.timestamp()) - 30,
            "started_at": int(NOW.timestamp()) - 20, "last_heartbeat_at": int(NOW.timestamp()) - 5,
        }
        value.update(overrides)
        return value

    def test_working_observation_becomes_active_agent(self):
        snap = build_canonical_snapshot(source(tasks=[self.runtime_task()]), now=NOW)
        self.assertEqual(snap["agents"][0]["status"], "working")

    def test_recent_heartbeat_preserves_working(self):
        snap = build_canonical_snapshot(source(tasks=[self.runtime_task(last_heartbeat_at=int(NOW.timestamp()) - 899)]), now=NOW)
        self.assertEqual(snap["agents"][0]["state"], "working")

    def test_expired_heartbeat_is_not_working(self):
        snap = build_canonical_snapshot(source(tasks=[self.runtime_task(last_heartbeat_at=int(NOW.timestamp()) - 901)]), now=NOW)
        self.assertEqual(snap["agents"][0]["state"], "unknown")

    def test_completed_execution_is_not_current_agent(self):
        task = self.runtime_task(status="done", completed_at=int(NOW.timestamp()), last_heartbeat_at=None)
        snap = build_canonical_snapshot(source(tasks=[task], runs=[{"id": 1, "task_id": "t1", "outcome": "completed", "ended_at": int(NOW.timestamp())}]), now=NOW)
        self.assertEqual(snap["agents"], [])

    def test_failed_execution_maps_to_failed(self):
        task = self.runtime_task(status="ready", last_heartbeat_at=None)
        run = {"id": 1, "task_id": "t1", "outcome": "crashed", "ended_at": int(NOW.timestamp()) - 1}
        snap = build_canonical_snapshot(source(tasks=[task], runs=[run]), now=NOW)
        self.assertEqual(snap["agents"][0]["status"], "failed")

    def test_review_maps_to_waiting_approval(self):
        snap = build_canonical_snapshot(source(tasks=[self.runtime_task(status="review")]), now=NOW)
        self.assertEqual(snap["agents"][0]["status"], "waiting_approval")
        self.assertEqual(len(snap["approvals"]), 1)

    def test_workflow_stage_cannot_become_agent(self):
        snap = build_canonical_snapshot(source(tasks=[self.runtime_task(assignee="ssg-editorial-review-stage")]), now=NOW)
        self.assertEqual(snap["agents"], [])
        self.assertEqual(snap["unresolvedIds"][0]["reason"], "unknown_owner")

    def test_malformed_run_cannot_crash_snapshot(self):
        snap = build_canonical_snapshot(source(tasks=[self.runtime_task()], runs=[None, {"id": 2}]), now=NOW)
        self.assertEqual(snap["agents"][0]["status"], "working")
        self.assertTrue(any(item["collection"] == "runs" for item in snap["unresolvedIds"]))

    def test_latest_run_wins_for_duplicate_attempts(self):
        task = self.runtime_task(status="ready", last_heartbeat_at=None)
        runs = [
            {"id": 2, "task_id": "t1", "outcome": "crashed", "started_at": 20},
            {"id": 1, "task_id": "t1", "outcome": "completed", "started_at": 10},
        ]
        snap = build_canonical_snapshot(source(tasks=[task], runs=runs), now=NOW)
        self.assertEqual(snap["agents"][0]["status"], "failed")

    def test_runtime_payload_is_allowlisted(self):
        captured = []
        self.assertTrue(emit_safely(lambda state, row: captured.append((state, row)), "working", {
            "execution_id": "e1", "agent_id": "ssg-classes-keyword-research",
            "raw_prompt": "never export", "api_key": "never export",
        }))
        self.assertEqual(captured, [("working", {"execution_id": "e1", "agent_id": "ssg-classes-keyword-research"})])

    def test_telemetry_write_failure_does_not_raise(self):
        class QuietLogger(logging.Logger):
            def exception(self, *args, **kwargs):
                pass
        def broken_writer(state, row):
            raise OSError("store unavailable")
        self.assertFalse(emit_safely(broken_writer, "heartbeat", {"execution_id": "e1"}, logger=QuietLogger("test")))

    def test_lifecycle_mapping_is_deterministic(self):
        raw = source(tasks=[self.runtime_task()], runs=[{"id": 1, "task_id": "t1", "status": "running"}])
        self.assertEqual(build_canonical_snapshot(raw, now=NOW), build_canonical_snapshot(raw, now=NOW))

    def test_real_agent_mapping(self):
        snap = build_canonical_snapshot(source(tasks=[{
            "id": "t1", "title": "Observed work", "assignee": "swt-brand-lead",
            "status": "running", "created_at": int(NOW.timestamp()) - 2,
            "last_heartbeat_at": int(NOW.timestamp()) - 1,
        }]), now=NOW)
        self.assertEqual(snap["agents"][0]["id"], "swt-brand-lead")
        self.assertEqual(snap["agents"][0]["companyId"], "swt")
        self.assertEqual(snap["agents"][0]["status"], "working")

    def test_unknown_agent_ownership_remains_unresolved(self):
        snap = build_canonical_snapshot(source(tasks=[{"id": "t1", "title": "Unknown", "assignee": "external-agent", "status": "running"}]), now=NOW)
        self.assertEqual(snap["agents"], [])
        self.assertEqual(snap["tasks"][0].get("companyId"), None)
        self.assertIn({"collection": "tasks", "id": "t1", "reason": "unknown_owner"}, snap["unresolvedIds"])

    def test_ssg_classes_rolls_up_to_ssg(self):
        snap = build_canonical_snapshot(source(tasks=[{"id": "t1", "title": "Class work", "assignee": "ssg-classes", "status": "completed"}]), now=NOW)
        self.assertEqual(snap["tasks"][0]["companyId"], "ssg")
        self.assertEqual(snap["tasks"][0]["teamId"], "ssg-classes")

    def test_pfw_remains_non_official(self):
        snap = build_canonical_snapshot(source(tasks=[{"id": "t1", "title": "PFW work", "assignee": "pfwks-seo-creator", "status": "running"}]), now=NOW)
        self.assertEqual(snap["tasks"][0]["operationalScopeId"], "pfw")
        self.assertFalse(snap["operationalScopes"][0]["official"])
        self.assertNotIn("pfw", [company["id"] for company in snap["companies"]])

    def test_missing_numeric_cost_remains_null(self):
        snap = build_canonical_snapshot(source(costs=[{"request_id": "r1", "business_unit": "SWT", "actual_cost_usd": None}]), now=NOW)
        self.assertIsNone(snap["costs"][0]["actualCostUsd"])

    def test_zero_cost_remains_zero(self):
        snap = build_canonical_snapshot(source(costs=[{"request_id": "r1", "business_unit": "SWT", "actual_cost_usd": 0}]), now=NOW)
        self.assertEqual(snap["costs"][0]["actualCostUsd"], 0)

    def test_definition_without_observed_run_is_not_automation_telemetry(self):
        snap = build_canonical_snapshot(source(automations=[{"id": "cron-1", "name": "Definition only", "enabled": True}]), now=NOW)
        self.assertEqual(snap["automations"], [])

    def test_missing_collections_create_no_fake_records(self):
        snap = build_canonical_snapshot({}, now=NOW)
        for name in ("agents", "tasks", "approvals", "automations", "contentRuns", "costs", "activity", "outputs"):
            self.assertEqual(snap[name], [])

    def test_snapshot_has_generated_timestamp_and_freshness(self):
        snap = build_canonical_snapshot(source(), now=NOW)
        self.assertEqual(snap["generatedAt"], NOW.isoformat())
        self.assertEqual(snap["freshnessStatus"], "LIVE")

    def test_secret_like_and_internal_fields_are_not_exported(self):
        snap = build_canonical_snapshot(source(tasks=[{
            "id": "t1", "title": "Safe title", "body": "internal prompt", "api_key": "do-not-export",
            "assignee": "swt-brand-lead", "status": "running",
        }]), now=NOW)
        encoded = json.dumps(snap).lower()
        self.assertNotIn("do-not-export", encoded)
        self.assertNotIn("internal prompt", encoded)
        self.assertFalse(contains_secret_like_fields(snap))

    def test_malformed_source_record_does_not_crash_snapshot(self):
        snap = build_canonical_snapshot(source(tasks=[None, {"title": "missing id"}], events=["bad"]), now=NOW)
        self.assertEqual(snap["tasks"], [])
        self.assertTrue(snap["unresolvedIds"])

    def test_output_is_deterministic_for_deterministic_input(self):
        raw = source(tasks=[{"id": "t1", "title": "Observed", "assignee": "shi-brand-lead", "status": "blocked"}])
        self.assertEqual(build_canonical_snapshot(raw, now=NOW), build_canonical_snapshot(raw, now=NOW))

    def test_reader_treats_missing_stores_as_unavailable(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            result = read_local_sources(
                kanban_db=root / "missing.db", cron_jobs=root / "jobs.json", cron_output=root / "output",
                ledger_db=root / "ledger.db", workflow_root=root / "workflows",
            )
        self.assertIsNone(result["tasks"])
        self.assertIsNone(result["costs"])
        self.assertIsNone(result["automations"])


if __name__ == "__main__":
    unittest.main()
