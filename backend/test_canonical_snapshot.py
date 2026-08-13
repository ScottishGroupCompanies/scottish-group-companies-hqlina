import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from canonical_snapshot import build_canonical_snapshot, contains_secret_like_fields, read_local_sources

NOW = datetime(2026, 8, 13, 20, 0, tzinfo=timezone.utc)


def source(**overrides):
    value = {"tasks": [], "events": [], "costs": [], "automations": [], "workflows": []}
    value.update(overrides)
    return value


class CanonicalSnapshotTests(unittest.TestCase):
    def test_real_agent_mapping(self):
        snap = build_canonical_snapshot(source(tasks=[{
            "id": "t1", "title": "Observed work", "assignee": "swt-brand-lead",
            "status": "running", "created_at": 1, "last_heartbeat_at": 2,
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
