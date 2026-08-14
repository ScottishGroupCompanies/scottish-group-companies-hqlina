# Agent World Master Visual Blueprint

Status: planning source of truth. No runtime implementation is authorized by this document.

## Approved references

Priority, highest first:

1. `reference/03-target-ui.png` — primary product composition and implementation target.
2. `reference/02-design-system.png` — art system, robot, workstation, material, and state specification.
3. `reference/01-master-concept.png` — original cinematic campus concept.

When references conflict, the higher-priority reference wins. The current Foundation 07/07C scene is technically useful but visually unapproved.

## Non-negotiable technical foundation

Retain the canonical `AgentWorldModel`, one application `OperationsProvider`, explicit organization/company/team ownership, executable-agent filtering, status mappings, PFW compatibility semantics, deterministic A* routing, movement logic, workstation registry boundary, inspector data contract, filters, read-only controls, and LIVE/STALE/OFFLINE/DEMO behavior. Missing cost remains `null`. Offline fabricates no agents or operational records.

## Current implementation audit

The current product uses one React Three Fiber canvas, procedural `RoundedBox`/primitive geometry, Drei controls and contact shadows, ACES tone mapping, a deterministic workstation registry, and the existing `sim/pathfinding.js` A* implementation. It has a valid canonical boundary and working movement, but its scene language remains a primitive blockout. The broad base slab, thin pods, sparse screens, simplified robots, uniform elevations, weak occlusion, and low material differentiation prevent the campus from reading as the approved environment.

The older `sim/` engine contributes proven pathfinding, movement concepts, camera input, and station behavior. Its Canvas2D renderer, legacy data wrapper, sprite system, fixed grid, and legacy taxonomy must not become the new visual surface. `visual/NeuralScene.jsx` confirms the installed Three/R3F stack, but is also not a renderer to merge into Agent World.

## Visual gap analysis

Target for every category is 10/10.

| Category | Current | Action | Critical gap |
| --- | ---: | --- | --- |
| A. Overall WOW factor | 3/10 | MAJOR REBUILD | Reads as a functional WebGL prototype, not a launch-quality spatial OS. |
| B. World composition | 4/10 | MAJOR REBUILD | Broad slab and scattered modules lack the target's deliberate radial hierarchy. |
| C. Spatial density | 3/10 | MAJOR REBUILD | Too much empty floor; too few meaningful architectural and operational objects. |
| D. Architectural sophistication | 2/10 | REPLACE | Primitive rounded slabs do not create shells, rooms, rails, glazing, or nested levels. |
| E. Command Core | 3/10 | MAJOR REBUILD | Small table and flat platform lack the target's dominant circular orchestration theater. |
| F. SSG Studio | 3/10 | MAJOR REBUILD | No curved shell, stained-glass/editorial character, or dense screen arc. |
| G. SWT Studio | 3/10 | MAJOR REBUILD | Blue accent exists, but technical analysis theater and workbench density do not. |
| H. SHI Studio | 2/10 | MAJOR REBUILD | Sparse floor and monitors do not form a production/content studio. |
| I. Review Gallery | 3/10 | MAJOR REBUILD | A station exists, but not a focused circular review destination with content surface. |
| J. Delivery Bay | 2/10 | MAJOR REBUILD | Label and station exist; publish/distribution environment is absent. |
| K. Recovery Lab | 4/10 | MAJOR REBUILD | State color and destination work, but diagnostics room is too simple. |
| L. PFW Compatibility Lab | 3/10 | MAJOR REBUILD | Correct semantics, insufficient visual identity and compact detached architecture. |
| M. Bridges/pathways | 4/10 | REFINE | Physical connections exist, but lack rails, layered structure, junctions, and depth. |
| N. Workstation design | 4/10 | MAJOR REBUILD | Registry is sound; rendered stations are generic monitor blocks. |
| O. Workstation density | 3/10 | MAJOR REBUILD | Several pods have too little equipment and too many agents per visual work context. |
| P. Workstation screens | 3/10 | MAJOR REBUILD | Screens are small flat rectangles without convincing UI hierarchy or glass depth. |
| Q. Operational micro-graphics | 4/10 | REFINE | Abstract graphics exist, but are too small and sparse to communicate purpose. |
| R. Robot silhouette | 4/10 | REPLACE | Recognizably robotic, but blocky and indistinct at hero scale. |
| S. Robot proportions | 4/10 | REPLACE | Head/body/arms do not match the compact premium reference proportions. |
| T. Robot materials | 4/10 | MAJOR REBUILD | Ivory and glass intent exists; finish lacks ceramic depth and controlled reflections. |
| U. Robot animation | 5/10 | REFINE | Deterministic movement works; docking, gaze, arms, and task loops need authored behavior. |
| V. Status readability | 6/10 | REFINE | Canonical colors and HUD are sound; state must read more clearly in-world. |
| W. Lighting | 4/10 | MAJOR REBUILD | Brighter than the first prototype, but flat fill dominates and focal hierarchy is weak. |
| X. Shadows | 4/10 | MAJOR REBUILD | Contact shadows help; architecture lacks convincing occlusion and layered cast shadows. |
| Y. Reflections | 2/10 | REPLACE | Target relies on polished metal/glass reflections; current scene has almost none. |
| Z. Material quality | 3/10 | MAJOR REBUILD | Too few material classes and insufficient roughness/metalness/transmission discipline. |
| AA. Camera angle | 6/10 | REFINE | Perspective angle is directionally correct but less cinematic than the target. |
| AB. Camera framing | 5/10 | MAJOR REBUILD | Campus fills more space, but hierarchy and crop do not reproduce the approved hero shot. |
| AC. World scale | 4/10 | MAJOR REBUILD | Robots, desks, pods, and bridges lack a convincing shared scale system. |
| AD. Inspector | 6/10 | REFINE | Correct data and floating treatment; lacks robot preview and target-level hierarchy. |
| AE. HUD | 6/10 | REFINE | Correct core metrics and modes; placement and density need target alignment. |
| AF. Filter controls | 5/10 | REFINE | Functional and canonical; should become compact select/toggle controls like target UI. |
| AG. Company differentiation | 4/10 | MAJOR REBUILD | Accent hues exist; architectural and workstation personalities remain weak. |
| AH. Attention mode | 6/10 | REFINE | Correct dim/focus semantics; needs stronger guided camera and localized lighting response. |
| AI. Scene depth | 3/10 | MAJOR REBUILD | Minimal shells, rails, partitions, vertical screens, and foreground layering. |
| AJ. Overall production readiness | 3/10 | MAJOR REBUILD | Architecture is suitable for iteration; visual implementation is not production-ready. |

Overall current visual score: **38/100**.

The highest-value retained work is architectural code rather than visual output: canonical data flow, deterministic routing, registry concepts, filtering, mode semantics, and tests.

## Procedural versus authored assets

| Element | Classification | Decision |
| --- | --- | --- |
| Architectural shells | B — procedural + material/shader polish | Curved extrusions, rings, partitions, and repeated structural ribs are feasible procedurally. |
| Floors/platforms | B | Layered procedural shapes with bevels, channels, and high-quality materials are sufficient. |
| Bridges | B | Curved/straight procedural segments, rail posts, glazing, and light channels are sufficient. |
| Rails | A — procedural sufficient | Repeated posts, handrails, and glass infill suit instancing. |
| Smoked glass | B | Requires transmission/reflection/environment tuning, not authored geometry. |
| Workstations | B | Reusable procedural assemblies are practical; layout and material refinement matter most. |
| Display panels | B | Procedural frames plus canvas textures or shader-driven abstract graphics. |
| Orchestration table | C — custom authored asset recommended | Hero focal object benefits from deliberately modeled surface, integrated consoles, and cable-free detail. A procedural V1 is acceptable for Pass A–C. |
| Chairs/small props | C | A small curated authored kit improves scale and finish; omit rather than use generic primitives in early passes. |
| Plants/decor | C | Authored low-poly/optimized assets recommended for controlled organic contrast. |
| Robots | C | Final silhouette should be authored as a production GLB with clean topology and replaceable materials. Procedural V2 can validate motion and scale first. |
| Robot arms | C | Articulated forms and joints benefit materially from authored topology and rig pivots. |
| Robot face | B | Smoked-glass face and emissive display can remain procedural/material-driven. |
| Lighting fixtures | B | Recessed strips and integrated architectural emitters are procedural. |
| Screen surfaces | B | Procedural geometry plus shared canvas textures/materials is sufficient. |

Conclusion: the existing stack can achieve the target composition, lighting system, glass, pathways, screens, and most workstations. Final hero robots, orchestration table, plants, and select props should eventually be authored production assets. Do not block the seven review passes on them; preserve replacement seams.

## Deterministic target layout

World convention: X runs left/right, Y is elevation, Z runs background/foreground. Command Core origin is `(0, 0, 0)`. One robot is approximately `1.0 world unit` tall. Coordinates are conceptual acceptance targets for Pass A and may be tuned without changing canonical IDs.

| Zone | Center `(x,y,z)` | Footprint | Role and placement |
| --- | --- | --- | --- |
| Command Core | `(0, 0.65, 0)` | circular radius 3.2 | Dominant midground center, two-tier ring, orchestration table, four entrances. |
| SSG Studio | `(-5.3, 1.45, -3.2)` | oval 5.0 × 3.7 | Upper-left/background; elevated editorial/research theater with mauve glazing. |
| SWT Studio | `(5.4, 1.55, -3.0)` | oval 4.8 × 3.5 | Upper-right/background; elevated cool-blue analysis theater. |
| SHI Studio | `(-5.5, 0.35, 2.2)` | oval 4.6 × 3.4 | Lower-left/midground; production/content studio. |
| Review Gallery | `(5.1, 0.55, 1.3)` | circular radius 2.1 | Right midground, visually close to Command Core and Recovery. |
| Delivery Bay | `(-2.5, -0.1, 4.2)` | oval 4.0 × 2.8 | Lower-center/foreground-left, publish and QA screens facing camera. |
| Recovery Lab | `(3.2, -0.05, 4.3)` | oval 4.1 × 2.9 | Lower-right/foreground with restrained diagnostic red/mauve. |
| PFW Compatibility Lab | `(7.6, -0.25, 4.5)` | compact 2.5 × 1.8 | Detached far-right foreground card/pod, hidden by default. |

Bridge graph:

- SSG ↔ Command Core
- SWT ↔ Command Core
- SHI ↔ Command Core
- Command Core ↔ Review
- Command Core ↔ Delivery
- Command Core ↔ Recovery
- Review ↔ Recovery
- Delivery ↔ Recovery/QA handoff
- PFW ↔ a narrow compatibility spur, never an official-company path

Every bridge has a physical deck, understructure, two edge rails, glass infill where useful, inset path lights, and landing aprons. A* nodes align with deck centerlines. Agent entrances are bridge landing points; exits use the same deterministic nodes. Home stations remain within explicit company/team pods. Waiting approval targets Review; blocked/failed target Recovery; delivering targets Delivery. Command/shared agents use Command Core.

Composition layers:

- Foreground: Delivery, Recovery, lower bridge arcs, selected-agent inspector overlay.
- Midground: Command Core, Review, SHI, primary traversal junctions.
- Background: elevated SSG and SWT shells, skyline/environment falloff.
- Far compatibility edge: PFW, visually detached and subordinate.

Default camera target is slightly above and behind Command Core `(0, 0.7, 0.35)`, allowing foreground pods to frame rather than obscure it.

## Final workstation specification

All stations expose stable `id`, `type`, ownership IDs, transform, interaction point, active occupant, status light, and display style. Robot scale is the unit of comparison.

### ResearchStation

- Form: 120-degree curved console, shallow desk shelf, three thin angled displays.
- Size: 1.7 robot heights wide; desk at 0.45 robot height.
- Materials: satin navy base, brushed-metal edge, smoked display glass.
- Interaction: centered 0.55 robot height in front; robot faces display normal.
- Inactive: screens at 12% emission, desk channel dormant.
- Active: cool line traces and abstract tile groups move slowly; task-presence light activates.
- Graphics: unlabeled line graph, sources/cards, comparison bars; no fake values.
- Lighting: narrow cool key on robot face and hands.

### WritingStation

- Form: central portrait document display with two landscape reference wings and low input surface.
- Size: 1.45 robot heights wide.
- Materials: slate console, soft ivory input pad, glass panels.
- Interaction: centered and close enough for arm loop.
- Inactive: document planes faint and neutral.
- Active: line groups advance, reference panel changes emphasis, cursor pulse is restrained.
- Graphics: abstract document lines, outline blocks, reference thumbnails.
- Lighting: soft mauve/neutral pool; no bright white panel.

### CreativeStation

- Form: one wide cinematic viewport, two thumbnail rails, compact media-control surface.
- Size: 1.9 robot heights wide.
- Materials: dark satin frame, display glass, brushed control rail.
- Interaction: robot centered 0.65 height before viewport.
- Inactive: desaturated preview blocks.
- Active: thumbnail selection glides and viewport color fields crossfade.
- Graphics: abstract image compositions and crop frames, never fake campaign assets.
- Lighting: localized rose/lavender reflection on shell, not saturated body color.

### AutomationStation

- Form: horizontal workflow console with upper node graph and lower execution rail.
- Size: 1.7 robot heights wide.
- Materials: slate/metal housing and smoked-glass screens.
- Interaction: robot offset slightly left to keep workflow visible.
- Inactive: nodes low contrast.
- Active: one directional pulse traverses connected nodes; canonical exception state changes accent only.
- Graphics: nodes, connectors, stage markers, status dots without fabricated counts.
- Lighting: cool SWT or company accent; exception states use restrained coral.

### PublishingStation

- Form: curved output desk, broad delivery timeline, circular QA status ring.
- Size: 1.8 robot heights wide.
- Materials: dark navy, satin metal, display glass.
- Interaction: centered at console; output ring visible from hero camera.
- Inactive: ring at low neutral emission.
- Active: timeline handoff pulse and progress arc move abstractly.
- Graphics: output cards, delivery sequence, completed-item glyph only when canonical completion exists.
- Lighting: lavender/teal handoff channels.

### ApprovalStation

- Form: circular review pedestal with large tilted content surface and two side reference panes.
- Size: 1.6 robot heights diameter.
- Interaction: one primary review position plus queue positions on perimeter.
- Inactive: content glass transparent/dim.
- Active: document lifts, edge ring breathes mauve, waiting robot parks facing surface.
- Graphics: abstract page/image preview and review markers, no invented approval text.
- Lighting: focused blush key and subtle perimeter ring.

### RecoveryStation

- Form: enclosed diagnostic console with three angled health displays and physical service pad.
- Size: 1.8 robot heights wide.
- Interaction: robot at service pad, facing diagnostic arc.
- Inactive: cool dormant state.
- Active: diagnostic traces, health bars, and localized error segment animate.
- Graphics: abstract waveform, component blocks, diagnostic tree.
- Lighting: neutral key plus restrained coral/red only at fault surfaces.

### CommandStation

- Form: hero circular orchestration table with embedded world/system surface and surrounding console arc.
- Size: 3.2 robot heights diameter.
- Interaction: primary director position facing camera plus 3–4 perimeter stations.
- Inactive: low orbital grid and restrained edge light.
- Active: orchestration arcs, traffic paths, and canonical state emphasis animate.
- Graphics: abstract topology, company nodes, task-flow arcs; no fake geography or metrics.
- Lighting: strongest focal pool, ivory/mauve rim, controlled reflections.

## Robot V2 specification

- Overall height: `1.0 unit`; compact non-humanoid autonomous machine.
- Proportion: head 34% of height, body 52%, lower mobility/base 14%; head slightly wider than torso.
- Head: rounded oblong capsule with soft bevels and a forward-inset smoked-glass face.
- Face: wide black glass panel occupying roughly 65% head width; two small expressive cyan/neutral light elements, never cartoon eyes.
- Body: tapered ivory ceramic shell, rounded shoulders, narrow waist transition, stable low center of mass.
- Shoulders: shell-integrated rotating collars rather than human deltoids.
- Arms: compact two-segment utility arms, approximately 38% total height; small rounded tool/hand end effectors.
- Joints: brushed satin-metal pivots with dark flexible gaps; visible enough to explain motion.
- Lower body: concealed omni-drive or compact rounded base, not feet and not a humanoid pelvis.
- Shell: warm-neutral ivory `#E8E7E2`; physical material with roughness 0.24–0.32, metalness 0.04–0.10, clearcoat 0.35–0.55.
- Face glass: near-black blue `#0B151D`, roughness 0.12–0.20, metalness 0.18, controlled environment reflection.
- Reflections: broad soft highlights, never chrome.
- Shadows: soft contact shadow plus directional cast shadow; arms/head must ground convincingly.

State treatments alter face/status emitters and floor halo, not shell color:

| State | Face/status | Behavior |
| --- | --- | --- |
| WORKING | muted teal `#70C7B2` | focused gaze, workstation-facing, small arm/input loop |
| IDLE | slate blue `#7F9EAD` | neutral gaze, slow posture settle, no active screen claim |
| WAITING APPROVAL | blush/mauve `#C98FA8` | review-facing, slow perimeter breath |
| BLOCKED | muted coral `#D27B72` | recovery-directed, two-beat warning cadence |
| FAILED | restrained red `#D45F6C` | recovery dock, stable diagnostic alert without strobe |
| SELECTED | ivory outline plus canonical state | thin ground ring and inspector focus; never overrides state meaning |

Production Robot V2 should be a replaceable component with authored-asset and procedural implementations sharing the same props and animation contract.

## Material system

| Token | Suggested base | Physical intent |
| --- | --- | --- |
| Structural navy | `#0B1826` | roughness .55, metalness .28; major shells/understructure |
| Secondary slate | `#1B3040` | roughness .45, metalness .32; platforms and consoles |
| Smoked glass | `#122331` | transmission .55–.72, opacity .40–.62, roughness .12, thickness .12 |
| Brushed satin metal | `#697782` | roughness .34, metalness .72; rails, trims, joints |
| Ivory ceramic | `#E8E7E2` | roughness .28, metalness .06, clearcoat .45 |
| Display glass | `#09131D` | roughness .16, metalness .18, controlled emissive graphics |
| Rose/mauve | `#B789A0` | SSG and review emission only; low saturation |
| Lavender | `#9A82C8` | Delivery/QA secondary signal |
| SWT cool | `#7299B5` | analysis surfaces and cool rim |
| SHI berry-neutral | `#9A748F` | production/content accents |
| Recovery | `#B96572` | localized diagnostics; never full-room red |
| Floor channel | `#C6B0BA` | warm-white/mauve pathway emission with low bloom |

Materials should be shared/memoized. Use environment reflections or a lightweight generated room/environment map before adding postprocessing. Bloom, if later available in the installed stack, must be limited to emissive channels and displays.

## Lighting architecture

- Environment/world: deep navy environment with a large soft overhead ambient source; enough fill to read ivory robots and pod interiors.
- Primary key: large warm-neutral area/directional source from upper-front-left, producing long soft structural shadows.
- Fill: cooler broad source from upper-right at roughly 35–45% key intensity.
- Rim: low mauve rear light separating glass shells and rails from the background.
- Command Core: strongest localized circular overhead pool plus table emission; visual focal point.
- SSG: dusty rose/mauve interior wash and warm display reflection.
- SWT: slate-blue/cool lavender screen wash and cool rim.
- SHI: muted berry-neutral with softer production-studio fill.
- Review: blush perimeter ring plus neutral content key.
- Delivery: lavender/teal pathway and output-ring emission.
- Recovery: neutral task light with localized coral diagnostic sources.
- Screens: emissive graphics contribute apparent light, while small hidden area/point sources provide real nearby illumination sparingly.
- Pathways: continuous low-level edge channels; active route gains one subtle directional pulse, not a glowing debug line.

Premium character comes from contrast between readable interiors and controlled navy negative space, repeated warm metal highlights, reflective glass edges, and focal lighting—not from globally increasing glow.

## Hero camera specification

- Camera: perspective. Orthographic would flatten the target's foreground scale and shell depth.
- FOV: approximately 32–36 degrees; initial target 34.
- Position: approximately `(11.5, 10.5, 15.5)` in the proposed world scale.
- Target: `(0, 0.7, 0.35)`, slightly above Command Core center.
- Vertical angle: approximately 31–35 degrees downward.
- Horizontal angle: front-right three-quarter view, approximately 34–39 degrees off the world Z axis.
- Framing: official campus occupies 78–84% of canvas; SSG/SWT retain headroom; Delivery/Recovery define the foreground; inspector overlays right edge without covering Recovery.
- Default zoom/distance: designed hero distance, stored as a named camera preset rather than derived from OrbitControls.
- Minimum distance: approximately 7 world units for station inspection.
- Maximum distance: approximately 22 world units, still keeping campus legible.

Interactions use interpolated camera presets:

- Agent focus: target current robot/workstation; distance 5.5–7.0; preserve context behind it.
- Pod focus: target pod center; distance based on pod radius; return control always available.
- Needs Attention: fit Review and Recovery together, then emphasize local light; never hide other records.
- Return to World: exact deterministic hero preset.
- PFW focus: explicit opt-in preset on compatibility lab; return restores previous official view.

OrbitControls permit restrained exploration after initial render, but never define or mutate the hero preset. Limit polar angle and azimuth enough to prevent viewing under floors or losing the product composition.

## HUD and inspector specification

HUD follows `03-target-ui.png`:

- Title and concise subtitle at top-left of content, outside or lightly over the world.
- Mode badge shows LIVE, STALE, OFFLINE, or DEMO exactly; stale retains last-known-good language.
- Top-right summary contains Working, Waiting, and Attention only; unavailable counts render as unavailable, never zero.
- Compact company filter: All Companies, SSG, SWT, SHI; PFW never appears as an official option.
- Compact state filter and optional team filter when canonical data supports it.
- Needs Attention toggle adjacent to filters.
- PFW compatibility control remains separate and explicitly labeled compatibility.
- Avoid a permanent legend if face/status treatment and inspector make state clear.

Inspector remains a floating right sheet occupying no more than about 17% of the world width on wide screens:

1. State and close control.
2. Agent identity, kind, and optional live Robot V2 preview.
3. Company and team ownership.
4. Current task as the primary data block.
5. Approval state.
6. Attributed cost; `null` is “Unavailable.”
7. Last activity and timestamp.
8. Read-only navigation actions to Agents, Tasks, and Costs.

The inspector never introduces mutation controls in this phase. On smaller viewports it becomes a bottom sheet so the world remains visible.

## Exactly seven reviewed implementation passes

### PASS A — Architecture, spatial composition, hero camera

- Objective: replace the visual blockout with target-layout shells, layered floors, bridges, deterministic zone transforms, and a locked hero camera.
- Files created: `scene/worldLayout.js`, `scene/architecture/CampusArchitecture.jsx`, `scene/architecture/PodShell.jsx`, `scene/architecture/BridgeSystem.jsx`, plus focused pure tests.
- Files modified: `AgentWorldScene.jsx`, `spatialWorld.js`, possibly `workstationRegistry.js` transforms only.
- Preserved logic: model, provider, routing semantics, workstation IDs, filters, modes, inspector contract.
- Acceptance: composition matches `03-target-ui.png`; campus fills 78–84%; Command Core dominates; all official zones visible; no primitive rock/base-slab look.
- Risks: path coordinates diverge from visual decks; camera crop conflicts with inspector; draw-call growth.
- Review artifact: 1672×941 DEMO and OFFLINE screenshots from the deterministic hero preset, plus a 5-second orbit capture.

### PASS B — Lighting, materials, glass, reflections

- Objective: establish shared physical materials and cinematic zone lighting without changing geometry layout.
- Files created: `scene/materials/materialTokens.js`, `scene/lighting/CampusLighting.jsx`, optional generated environment helper and tests for token stability.
- Files modified: architecture components and `AgentWorldScene.jsx` renderer settings.
- Preserved logic: all canonical and movement behavior.
- Acceptance: robots and interiors readable; smoked glass has edge/reflection depth; metal and ceramic distinguishable; Recovery remains restrained; no blanket glow.
- Risks: transmission cost, shadow-map cost, inconsistent tone mapping, inaccessible dark UI.
- Review artifact: matched hero screenshots with all stations dormant and active; exposure/material comparison sheet.

### PASS C — Workstations and operational screens

- Objective: render all eight station types as meaningful architectural equipment with reusable display graphics.
- Files created: `scene/workstations/` components, `scene/displays/OperationalDisplay.jsx`, `scene/displays/displayGraphics.js`, pure registry tests.
- Files modified: `workstationRegistry.js`, `AgentWorldScene.jsx` composition only.
- Preserved logic: workstation resolution/occupancy and null-safe canonical data.
- Acceptance: every demo agent has an obvious work context; active/dormant state readable without labels; no fake numeric metrics.
- Risks: screen overdraw, excessive per-frame work, workstation collision at hero scale.
- Review artifact: one hero screenshot plus eight close-up screenshots, active and inactive comparisons.

### PASS D — Robot V2

- Objective: replace placeholder geometry with the approved premium autonomous-machine silhouette and material system.
- Files created: `scene/robots/RobotV2.jsx`, `scene/robots/RobotMaterials.js`, `scene/robots/RobotStateDisplay.jsx`.
- Files modified: `AgentWorldScene.jsx`; no model changes.
- Preserved logic: agent IDs, state mapping, selection, routes, reduced motion.
- Acceptance: recognizable at hero scale, premium ivory ceramic and smoked glass, state readable without saturated body color, non-humanoid and non-toy-like.
- Risks: procedural geometry cannot reach final silhouette; rig pivots and replacement seam; draw calls with many robots.
- Review artifact: turntable or four-angle capture, state lineup, hero screenshot with 10 agents.

### PASS E — Movement, workstation interaction, active states

- Objective: dock robots convincingly, orient them to equipment, add state/task-specific loops, and synchronize station response.
- Files created: `scene/motion/agentMotionController.js`, `scene/motion/workLoops.js`, pure motion tests.
- Files modified: `spatialWorld.js`, `AgentWorldScene.jsx`, station and robot components.
- Preserved logic: existing A* route decisions, canonical destinations, deterministic placement, reduced motion.
- Acceptance: visible travel follows bridge centers; arrivals do not intersect furniture; research/writing/creative/publish/review/recovery behavior is distinct and restrained.
- Risks: React rerenders in frame loop, conflicting occupants, animation state drift, reduced-motion regressions.
- Review artifact: 15–20 second DEMO video showing travel, docking, active screens, review, and recovery; reduced-motion capture.

### PASS F — HUD, inspector, focus interactions, attention mode

- Objective: align product chrome with target UI and make focus transitions deterministic and useful.
- Files created: optional `AgentWorldHud.jsx`, `AgentInspector.jsx`, camera preset/focus controller and pure tests.
- Files modified: `AgentWorldView.jsx`, `agent-world.css`, `AgentWorldScene.jsx` focus props.
- Preserved logic: canonical selectors, filters, PFW separation, read-only navigation, unavailable-value semantics.
- Acceptance: world remains protagonist; inspector matches hierarchy; attention fits Review/Recovery; Return to World restores exact hero shot; modes remain explicit.
- Risks: overlay obscures world, keyboard/focus accessibility, mobile sheet behavior.
- Review artifact: hero, selected-agent, attention, stale, and mobile screenshots.

### PASS G — PFW, performance, final cinematic polish

- Objective: finish the compact compatibility experience, optimize the final scene, and perform reference-matched polish.
- Files created: performance budget/documentation and optional scene-quality adapter/tests.
- Files modified: scene components, PFW presentation, documentation, no canonical semantics.
- Preserved logic: PFW is non-official and opt-in; all runtime contracts.
- Acceptance: PFW is clearly separate; stable target frame rate on representative hardware; no duplicate renderer/provider/polling; final hero closely matches `03-target-ui.png`.
- Risks: premature effects, bundle growth, low-power GPU behavior, over-polish changing semantics.
- Review artifact: final 1672×941 DEMO/OFFLINE/STALE screenshots, PFW on/off screenshots, 20-second interaction video, performance profile.

Do not advance from one pass to the next without explicit visual approval.

## Current file strategy

Strong recommendation: **visually rewrite `AgentWorldScene.jsx` while preserving domain/model/movement logic**. Incremental refactoring would retain the primitive geometry assumptions, monolithic component, mixed camera/lighting/architecture/workstation/robot concerns, and visual debt. The rewrite should happen behind the same component interface so `AgentWorldView`, canonical data, filters, source modes, and tests remain stable.

### Files definitely preserved

- `agentWorldModel.js`
- `agentWorldModel.test.js`
- `spatialWorld.js` destination/routing semantics, refactored only through tested adapters
- `spatialWorld.test.js`
- `workstationRegistry.js` as the canonical registry boundary, with transforms/spec expanded
- `workstationRegistry.test.js`
- `AGENT_WORLD_V2.md`
- `OperationsProvider` integration and application-level mount
- `sim/pathfinding.js`
- canonical domain contracts, registries, selectors, and normalization
- reference images and this blueprint

### Files likely rewritten

- `AgentWorldScene.jsx` visual implementation, retaining its external props contract
- `AgentWorldView.jsx` HUD/inspector markup during Pass F, retaining canonical behavior
- `styles/agent-world.css` during Pass F
- procedural demo visual population only, without changing DEMO semantics

### Files possibly retired later

- Any primitive `CampusPod`, `Bridge`, `Workstation`, `DisplayGraphic`, and current procedural `Robot` implementations embedded in `AgentWorldScene.jsx`
- Older product wrappers `sim/HQSimulatorView.jsx` and legacy visual/HQ renderer surfaces after a separate deprecation audit
- Legacy sprite rendering paths only after Agent World V2 production acceptance

Do not retire `sim/pathfinding.js` or proven movement concepts. Do not delete legacy systems as part of a visual pass.
