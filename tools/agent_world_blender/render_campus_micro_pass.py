"""Render only final campus-continuity review frames from the saved master."""

import sys
from pathlib import Path

import bpy

HERE=Path(__file__).resolve().parent
if str(HERE) not in sys.path: sys.path.insert(0,str(HERE))

from config import ASSETS
from render_previews import setup_preview, campus_assembly, campus_wide_clean, command_core_hero
from validate_glb import validate_all


def main():
    assets={name:bpy.data.objects.get(name) for name in ASSETS}
    missing=[name for name,obj in assets.items() if obj is None]
    if missing: raise RuntimeError(f'Master blend missing asset roots: {missing}')
    camera=setup_preview()
    campus_assembly(assets,camera)
    campus_wide_clean(camera)
    command_core_hero(assets,camera)
    if validate_all(): raise SystemExit('GLB validation failed')


if __name__=='__main__': main()
