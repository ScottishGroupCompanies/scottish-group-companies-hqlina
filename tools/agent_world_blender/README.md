# Agent World Blender generator

Run with Blender 4.x:

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --python tools/agent_world_blender/build_all.py
```

The script resets only its new Blender process, writes the master source to `art/agent-world/blender/`, exports individual GLBs to `frontend/public/agent-world/models/v1/`, renders review PNGs, and validates every binary. It does not touch runtime scene code.

Blender conventions: metric, 1 unit = 1 meter, Z-up authoring, `-Y` forward. glTF export performs Y-up conversion. Architecture origins are logical floor centers; workstations and Robot V2 use ground-contact origins; bridge origins are centered.

Robot animation clips are intentionally deferred until rig motion can be visually reviewed. Do not ship auto-generated broken clips.
