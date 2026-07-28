# §2 — Canonical Agent & Worker Taxonomy Reconciliation (Phase I.0B)

Hash of baseline: HEAD `e34c7e0`, branch `feat/sgc-headquarters-simulator`.

## T1: Number reconciliation table

| Visible label                                  | Number | Endpoint                                                | Source field                            | Inclusion rule                                            | Exclusion rule                                                                | Overlap with other classes                                                        | Semantic accuracy                                                                                              |
|------------------------------------------------|--------|---------------------------------------------------------|-----------------------------------------|-----------------------------------------------------------|-------------------------------------------------------------------------------|---------------------------------------------------------------------------------|----------------------------------------------------------------------------------------------------------------|
| Summary: "primary_agents"                      | **10** | GET `/api/agents/summary` (composer at `main.py:~1840`) | `len(SGC_PROFILES)` (`main.py:1849`)    | All keys in `SGC_PROFILES` set (`main.py:124–128`)       | PFW social agents (`PFW_SOCIAL_AGENTS`, `main.py:143–205`) — explicit override `_is_primary=False` at `:1981` | SSG-blog workers, PFW workers (appear at most as `parent_agent_id` references) | ✅ Accurate: matches both the hard-coded count and the rendered length on `AgentsView.jsx:389` ("Primary Agents · 10") |
| Header & tab label: "Specialized Teams"        | **2**  | GET `/api/teams` (`main.py:3887`)                       | `team_count: 2` (`main.py:1850,3908`)   | Built teams via `_build_pipeline_team()` + `_build_pfw_team()` | Workers / sub-agents — never returned in `/api/teams` as standalone rows | Pi overlap with "Pipeline Workers" (each team *contains* its workers, but the team itself is counted separately) | ✅ Accurate                                                                                                     |
| Summary: "pipeline_workers"                    | **15** | GET `/api/agents/summary` (same composer)               | `metrics["pipeline_workers"] = 15` hard-coded at `main.py:1851` | **Derived** = workers from `/api/teams` (`ssg.workers + pfw.workers`) = 9 + 6 = **15** | Primary profiles, pure team shells (without workers) | Sum of (SSG workers in `ssg-classes-seo-blog`) + (PFW workers in PFW Content & Publishing) | ⚠ Count is correct, but `metrics["pipeline_workers"] = 15` is a **constant**, not derived. The constant is now provably correct (9 SSG + 6 PFW = 15), but the code can't detect drift if workers are added. |
| Tab label: "Teams" count (badge)               | **2**  | GET `/api/teams` (`main.py:3887`)                       | `team_count` (same) / `teams[]` length  | All entries in return `teams[]`                          | Worker entries (nested under each team)                                      | Same set as "Specialized Teams"                                                  | ✅ Identical meaning to "Specialized Teams · 2" (`AgentsView.jsx:406`)                                         |
| Unverified: "16 of 16 agents"                  | **n/a** | **No endpoint / no source field**                      | **Not present anywhere in repo** (search confirmed) | —                                                         | —                                                                              | —                                                                                | **❌ Fabricated.** Has no backend origin, no frontend binding. Likely a stale assumption from an earlier audit.  |

## T2: Where each taxonomy class is defined (provenance)

| Class                | Definition site                                      | Visibility sites                                                                                                                |
|----------------------|------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------|
| Primary Agents (10)  | `SGC_PROFILES` set — `backend/main.py:124–128`      | `OverviewView`, `AgentsView.jsx:389`, `Shell.jsx` chrome, `AIHeadquarters.jsx` (live data via `useHQViewModel`), `WebGLFallback.jsx:23` ("Primary Agents") |
| Specialized Teams (2)| `_build_pipeline_team()` + `_build_pfw_team()`      | `AgentsView.jsx:406` ("Specialized Teams · 2"), `SSGPipelineTeamView.jsx`, `PFWTeamView.jsx`, `AIHeadquarters.jsx` dept panel |
| Pipeline Workers (15)| `_SSG_WORKERS` (9) + `_PFW_WORKERS` (6)              | `SSGPipelineTeamView.jsx`, `PFWTeamView.jsx`, `AIHeadquarters.jsx` station grid, `reports/agent.log` for live activity          |
| "*16 of 16*" claim   | **None — not defined anywhere**                      | None                                                                                                                            |

### SSG-blog worker list (9) — verified by reading `_SSG_WORKERS`
1. orchestrator
2. keyword-research
3. content-strategist
4. blog-writer
5. hero-image
6. seo-qa
7. editorial-qa
8. blog-publisher
9. reporting

### PFW worker list (6) — verified by reading `_PFW_WORKERS`
1. seo-creator
2. hero-generator
3. fb-poster
4. ig-poster
5. pin-poster
6. video-producer

Total = 15 ✓

## T3: Semantic accuracy verdict

- "**10 Primary Agents**" — accurate, matches source.
- "**2 Specialized Teams**" — accurate, matches source.
- "**15 Pipeline Workers**" — accurate in count, but exposed as a hard-coded constant in `main.py:1851`. Recommended change: derive from `len(_SSG_WORKERS) + len(_PFW_WORKERS)` so adding a worker never silently desyncs the metric.
- "**16 of 16 agents**" — **cannot be reconciled, has no source.** This is the highest-priority reconciliation item in §7. Likely several alternative readings:
  - **16 = 10 + 6** (10 primary + 6 PFW workers, leaving out 9 SSG workers) → inconsistent internal definition.
  - **16 = 10 + 2 + 4** (primary + teams + something) → arbitrary split.
  No code path returns "16", confirming the figure is unsourced. The expectation that all 16 should be "Reachable" / "Online" cannot be implemented without first deciding the inclusion rule.

## T4: Inclusion rules vs current product

| Class                | Count today | Should be        | Drift risk                                |
|----------------------|-------------|------------------|-------------------------------------------|
| Primary Agents       | 10          | 10 (locked)      | Drift if a new brand lead is added        |
| Specialized Teams    | 2           | 2 (locked)       | Drift if a third team is added            |
| Pipeline Workers     | 15          | 15 (derived total)| Drift if a new skill is added without updating the `:1851` constant |
| "16 of 16" — undefined phantom | — | Should be removed | Cannot drift *because it has no source* — fix is deletion |
