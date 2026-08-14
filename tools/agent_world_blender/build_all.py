import bpy, sys
from pathlib import Path

HERE=Path(__file__).resolve().parent
if str(HERE) not in sys.path: sys.path.insert(0,str(HERE))
from config import ASSETS, COLLECTIONS, SOURCE_BLEND
from materials import build_materials
from architecture import anchor, build_architecture, build_bridges
from workstations import build_workstations
from robot_v2 import build_robot
from animations import build_robot_animations
from export_glb import export_assets
from render_previews import render_previews
from validate_glb import validate_all

def reset_file():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.unit_settings.system='METRIC'; bpy.context.scene.unit_settings.scale_length=1.0
    for name in COLLECTIONS:
        collection=bpy.data.collections.new(name); bpy.context.scene.collection.children.link(collection)

def add_contract_nodes(assets):
    for name,root in assets.items():
        spec=ASSETS[name]
        for index,node_name in enumerate(spec.get('anchors',[])):
            node=anchor(f"{name}_{node_name}",(0,(index%4-1.5)*.55,.15+index//4*.45)); node.parent=root; node['export_name']=node_name
        root['aw_asset_type']=spec['kind']; root['aw_version']=1
        if spec.get('workstation_type'): root['workstation_type']=spec['workstation_type']; root['interaction_radius']=.8

def organize_collections(assets):
    targets={
        'architecture':'01_ARCHITECTURE', 'bridge':'02_BRIDGES',
        'workstation':'03_WORKSTATIONS', 'robot':'04_ROBOT',
    }
    for name,root in assets.items():
        target=bpy.data.collections[targets[ASSETS[name]['kind']]]
        for obj in (root,*root.children_recursive):
            for source in tuple(obj.users_collection): source.objects.unlink(obj)
            target.objects.link(obj)

def main():
    reset_file(); materials=build_materials(); assets={}
    assets.update(build_architecture(materials)); assets.update(build_bridges(materials)); assets.update(build_workstations(materials)); assets.update(build_robot(materials))
    add_contract_nodes(assets); organize_collections(assets); build_robot_animations(assets['AW_Robot_V2'])
    SOURCE_BLEND.parent.mkdir(parents=True,exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE_BLEND))
    export_assets(assets); render_previews(assets)
    if validate_all(): raise SystemExit('GLB validation failed')

if __name__=='__main__': main()
