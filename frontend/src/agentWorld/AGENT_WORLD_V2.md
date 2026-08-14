# Agent World V2

## Existing spatial-system audit

The repository contains four spatial generations:

1. `components/OfficeCanvas.jsx` and `components/OfficeScene.jsx`: the original pixel-office prototype. It is coupled to legacy agent shapes and should remain archival compatibility code.
2. `visual/VisualHQ.jsx`, `HeroOfficeScene.jsx`, and related visual components: an SVG overview prototype. It has useful visual ideas but is not a simulation engine and should not become a canonical runtime dependency.
3. `sim/`: the strongest behavioral simulator. `floorPlan.js`, `isoMath.js`, `pathfinding.js`, `stationMap.js`, `SimCanvas.jsx`, and `IsoRenderer.js` provide walkable tiles, deterministic A* movement, station slots, approval/troubleshooting destinations, camera pan/zoom, and agent selection. Its product wrapper, `HQSimulatorView.jsx`, polls `useMissionData` directly, builds agents from hard-coded legacy IDs, exposes write-oriented controls, and uses a legacy company layout. The engine files remain intact for a later canonical input port.
4. `hq/AIHeadquarters.jsx` plus `hqManifest.js`: the latest image-based spatial prototype. Its local asset remains preserved for history, but Agent World does not reuse the baked office or its independent data layer.

Older scene prototypes under `scene/` are also legacy wrappers. They depend on `hqDataSource` and are not part of the V2 data flow. The Three.js packages in the repository are used by older visual experiments, not by Agent World V2.

## Preserved engine pieces

- `sim/floorPlan.js`: existing walkable grid and zone geometry.
- `sim/isoMath.js`: isometric coordinate and viewport math.
- `sim/pathfinding.js`: deterministic A* pathfinding.
- `sim/stationMap.js`: station slots and approval/troubleshooting routing behavior.
- `sim/SimCanvas.jsx`: movement state machine, return-home behavior, camera input, and selection mechanics.
- `sim/IsoRenderer.js`: the most complete canvas renderer.
- `sim/SpriteLoader.js`, `sim/spriteRegistry.js`, and all local simulator assets.
- `hq/hqManifest.js` and its local headquarters image remain untouched as archival inputs; they are not imported by Agent World.

None of these engine files are deleted. Foundation 07 keeps the proven simulator available while placing a canonical adapter boundary in front of the new product surface. A future visual-engine pass can port `SimCanvas` to accept AgentWorldModel records without bringing back its legacy polling or ID rosters.

## Retired product-layer behavior

Agent World V2 does not reuse:

- `HQSimulatorView.jsx` as a route or product shell.
- `AIHeadquarters.jsx` as the visible product experience.
- `useMissionData`, `useHQViewModel`, `hqDataSource`, or direct endpoint polling.
- legacy run, stop, assign, approve, reject, or retry controls.
- name-prefix inference for company, team, or spatial ownership.

The legacy files remain in the repository for compatibility and historical reference.

## Canonical data flow

```text
operationsApi
  -> OperationsProvider
  -> OperationsViewModel
  -> createAgentWorldModel()
  -> buildSpatialWorld() / existing A* pathfinding
  -> React Three Fiber AgentWorldScene
  -> Agent World view and read-only inspector
```

`AgentWorldView` consumes the single application-level `OperationsProvider`. It performs no requests and creates no timer. `createAgentWorldModel` is pure, deterministic, and deeply freezes its output.

## AgentWorldModel

The model includes:

- `meta`: source mode, freshness, timestamps, last-known-good state, and availability.
- `zones`: static official, shared, approval, troubleshooting, and compatibility geometry.
- `stations`: stable station IDs separated from dynamic agents.
- `agents`: executable spatial records only, with stable ownership IDs and optional task, approval, cost, and activity context.
- `attentionItems`: waiting, blocked, and failed agents.
- `summary`: official and compatibility counts kept separate. Unavailable operational counts stay `null`.

Workflow stages and human operators are excluded because they are not executable agents.

## Spatial-state mappings

| Canonical status | Spatial state | Destination |
| --- | --- | --- |
| `working`, `running`, `active`, `processing`, `executing`, `in_progress` | `working` | Explicit company or shared station |
| `idle`, `available`, `ready` | `idle` | Explicit company or shared home station |
| `scheduled`, `queued` | `scheduled` | Home station with explicit scheduled state |
| `waiting_approval`, `awaiting_approval`, `needs_approval` | `waiting_approval` | Approval Room |
| `blocked` | `blocked` | Troubleshooting |
| `failed`, `error` | `failed` | Troubleshooting |
| `presenting` | `presenting` | Explicit owner zone |
| `delivering`, `delivery`, `published` | `delivering` | Explicit owner zone |
| any unknown value | `unknown` | Explicit owner zone when ownership is known, never working |

PFW compatibility ownership takes precedence over operational-state destinations so it remains visually isolated from the official portfolio.

## Official and compatibility zones

The only official company zones are:

- Scottish Stained Glass (`ssg`), including the SSG Classes team.
- Scottish Window Tinting (`swt`).
- Scottish Home Improvements (`shi`).

Organization-level agents use Shared Operations. Waiting approvals use Approval Room. Blocked and failed agents use Troubleshooting.

Picture Framing Workshop uses the separate PFW Compatibility Lab. It is hidden by default, controlled by a separate compatibility toggle, and excluded from official totals and the official-company filter.

## Source modes

- Live: canonical operational agents render normally.
- Stale: last-known-good records remain queryable; the stale notice is explicit.
- Offline: the spatial shell remains, but there are no agents and no fabricated zero counts.
- Demo: only the canonical demo fixture is used. The page displays an explicit demo notice and never labels the data live.

Demo can be requested locally with `?operationsMode=demo`. Live remains the default when the query parameter is absent or unsupported.

## Spatial presentation

The product surface is one procedural React Three Fiber campus: a central command core, official company pods, approval/review and recovery areas, and an isolated PFW compatibility lab. Compact non-human robots move over deterministic paths produced by the preserved A* implementation. Working agents travel from the shared core to their assigned station; waiting agents travel to review; blocked and failed agents travel to recovery; idle agents remain home. Camera orbit, pan, zoom, pod focus, agent focus, reduced-motion behavior, and the floating inspector are presentation concerns only and never alter canonical records.

`workstationRegistry.js` is the stable spatial equipment boundary. It assigns explicit research, writing, creative, automation, publishing, approval, recovery, and command workpoints to canonical company/team scopes. Task semantics choose between multiple valid company workpoints; operational states take precedence for review, recovery, and delivery. Occupancy activates abstract screen graphics and status lighting without fabricating numerical telemetry.

No downloaded image, GLTF, baked person, duplicate renderer, polling loop, or second provider is introduced.

## Control-plane debt

Foundation 07 is read-only. There is no command queue, authenticated mutation contract, approval write path, or agent-control capability. Those actions must wait for a secure, auditable control-plane phase.
