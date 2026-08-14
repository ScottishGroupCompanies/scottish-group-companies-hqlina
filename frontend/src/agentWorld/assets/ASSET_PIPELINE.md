# Agent World asset pipeline

Status: production source pipeline prepared; binaries are absent until Blender is installed and the generator succeeds. These assets are not wired into `AgentWorldScene`.

## Source of truth

Priority: `reference/03-target-ui.png`, then `02-design-system.png`, then `01-master-concept.png`. The material, Robot V2, workstation, camera, and performance specifications in `MASTER_VISUAL_BLUEPRINT.md` remain authoritative.

## Blender and folders

- Required Blender: 4.x, executable supplied explicitly or `/Applications/Blender.app/Contents/MacOS/Blender`.
- Source: `art/agent-world/blender/AgentWorld_AssetLibrary_v001.blend`.
- Generator: `tools/agent_world_blender/`.
- Runtime outputs: `frontend/public/agent-world/models/v1/`.
- Review renders: `frontend/src/agentWorld/reference/asset-previews/`.

Metric authoring uses 1 Blender unit = 1 meter and Blender Z-up. glTF export handles Y-up conversion. Local forward is `-Y`. Architecture origins are floor/composition centers; workstations and robots use ground-contact origin; bridge origin is center.

## Names and contracts

Files use `AW_*`. Objects use semantic PascalCase or uppercase anchors. Anchors are empty nodes named `ANCHOR_*`, exported with extras. Every workstation exposes `SCREEN_01`, `SCREEN_02`, and `SCREEN_03`; architecture-specific surfaces may use semantic names such as `SCREEN_MAIN` or `SCREEN_DIAGNOSTIC`. All use `MAT_AW_ScreenGlass`. Runtime may replace their material/texture; no fake metrics are baked.

Robot nodes: `RobotRoot`, `Body`, `Head`, `FaceGlass`, `Eyes`, `StatusLight`, `Shoulder_L/R`, `Arm_L/R`, `Hand_L/R`. Planned in-place clips: `Idle`, `Walk`, `Work`, `Wait`, `Blocked`, `Failed`; v1 defers them until rig QA.

Materials are named exactly in `materials.py`. The palette excludes mustard/gold and uses physically plausible navy/slate structure, satin metal, ivory ceramic, smoked glass, dusty rose/mauve/lavender, healthy teal, and localized coral/error emission.

## Export and budgets

GLB, selected asset hierarchy, materials, animations when approved, custom properties/extras, applied scale, no reference planes/cameras/lights. Target triangles: Robot 10–25k; workstation 5–15k; studio 20–50k; Command 30–70k; operational pod 15–40k; bridge 2–10k. Prefer procedural PBR values; textures are 1K by default, 2K only with review approval.

## Regeneration

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --python tools/agent_world_blender/build_all.py
```

Then validate independently:

```bash
python3 tools/agent_world_blender/validate_glb.py
```

The validator reads GLB v2 JSON chunks with the Python standard library and checks expected anchors, screen meshes, materials, and robot hierarchy. Preview renders must be compared with `03-target-ui.png`; raw primitive-looking results fail review even when validation passes.
