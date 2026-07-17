#!/usr/bin/env python3
"""Ad-hoc verification for HQ dashboard /api/automations/all enrichment.

Tests:
  1. Backend endpoint reachable
  2. Each cron has new fields: model, provider, last_run, last_status, last_error
  3. Each PFW cron model is "zai/glm-5.2"
  4. No-LLM crons (watchdog, daily summary) have no_agent=True
  5. Platforms have real status (FB/IG active, Pinterest auth_failed)
  6. Telegram config detected
  7. /api/cron-health endpoint still works
"""
import json, sys, urllib.request

BACKEND = "http://127.0.0.1:8765"
passed = 0
failed = 0

def check(name, condition, detail=""):
    global passed, failed
    if condition:
        passed += 1
        print(f"  PASS  {name}")
    else:
        failed += 1
        print(f"  FAIL  {name} -- {detail}")

# Test 1: Backend reachable
try:
    with urllib.request.urlopen(BACKEND + "/api/automations/all", timeout=10) as r:
        body = json.loads(r.read().decode())
        check("Backend reachable", r.status == 200, f"status={r.status}")
except Exception as e:
    check("Backend reachable", False, str(e))
    sys.exit(1)

# Test 2: New fields present on each cron
required = ["model", "provider", "last_run", "last_status", "last_error"]
for c in body.get("all_crons", []):
    missing = [k for k in required if k not in c]
    check(f"Cron {c["name"][:30]} has enriched fields",
          not missing, f"missing={missing}")

# Test 3: LLM-driven PFW crons pinned to zai/glm-5.2
LLM_JOB_IDS = ["f68f645d1c88", "31b1ac37827a", "3884b327dbcc", "c7ef844f6d88", "2fbb55434439"]
for c in body.get("all_crons", []):
    if c["id"][:8] in [j[:8] for j in LLM_JOB_IDS]:
        check(f"{c["name"][:30]} is zai/glm-5.2",
              c.get("model") == "glm-5.2" and c.get("provider") == "zai",
              f"got {c.get("provider")}/{c.get("model")}")

# Test 4: No-LLM crons
NO_LLM_JOB_IDS = ["8fb877b98d84", "9786354a1542"]
for c in body.get("all_crons", []):
    if c["id"][:8] in [j[:8] for j in NO_LLM_JOB_IDS]:
        check(f"{c["name"][:30]} is no_agent (script-only)",
              c.get("no_agent") is True,
              f"got no_agent={c.get("no_agent")}")

# Test 5: Platform statuses
platforms = body.get("social", {}).get("platforms", {})
check("Facebook status=active", platforms.get("facebook", {}).get("status") == "active",
      f"got {platforms.get("facebook", {}).get("status")}")
check("Instagram status=active", platforms.get("instagram", {}).get("status") == "active",
      f"got {platforms.get("instagram", {}).get("status")}")
check("Pinterest status=auth_failed", platforms.get("pinterest", {}).get("status") == "auth_failed",
      f"got {platforms.get("pinterest", {}).get("status")}")
check("Pinterest note mentions refresh",
      "refresh" in (platforms.get("pinterest", {}).get("note") or "").lower(),
      f"got note={platforms.get("pinterest", {}).get("note")}")

# Test 6: Telegram config
tg = body.get("social", {}).get("telegram", {})
check("Telegram configured=True", tg.get("configured") is True,
      f"got {tg.get("configured")}")
check("Telegram bot is @pfwks_alerts_bot", tg.get("bot") == "@pfwks_alerts_bot",
      f"got {tg.get("bot")}")

# Test 7: Cron health endpoint still works
try:
    with urllib.request.urlopen(BACKEND + "/api/cron-health", timeout=10) as r:
        h = json.loads(r.read().decode())
        check("/api/cron-health works", r.status == 200 and "status" in h,
              f"status={r.status}, keys={list(h.keys())[:5]}")
        check("/api/cron-health has alert_count", "alert_count" in h,
              f"missing alert_count")
except Exception as e:
    check("/api/cron-health works", False, str(e))

print()
print(f"=== {passed} passed, {failed} failed ===")
sys.exit(0 if failed == 0 else 1)
