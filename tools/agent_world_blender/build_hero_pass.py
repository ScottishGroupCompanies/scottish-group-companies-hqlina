"""Targeted Robot V3 / Command Core refinement build.

Builds the complete authoring scene so assembly previews remain representative,
but re-exports only the two GLBs changed by the hero pass.
"""

import sys
from pathlib import Path

import bpy

HERE=Path(__file__).resolve().parent
if str(HERE) not in sys.path: sys.path.insert(0,str(HERE))

from build_all import reset_file, add_contract_nodes, organize_collections
from config import SOURCE_BLEND
from materials import build_materials
from architecture import build_architecture, build_bridges
from workstations import build_workstations
from robot_v2 import build_robot
from animations import build_robot_animations
from export_glb import export_assets
from render_previews import render_previews
from validate_glb import validate_all


def main():
    reset_file(); materials=build_materials(); assets={}
    assets.update(build_architecture(materials)); assets.update(build_bridges(materials))
    assets.update(build_workstations(materials)); assets.update(build_robot(materials))
    add_contract_nodes(assets); organize_collections(assets); build_robot_animations(assets['AW_Robot_V2'])
    SOURCE_BLEND.parent.mkdir(parents=True,exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE_BLEND))
    export_assets({name:assets[name] for name in ('AW_CommandCore','AW_Robot_V2')})
    render_previews(assets)
    if validate_all(): raise SystemExit('GLB validation failed')


if __name__=='__main__': main()
