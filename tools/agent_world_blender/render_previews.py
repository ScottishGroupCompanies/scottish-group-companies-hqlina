import math

import bpy
from mathutils import Vector

from config import ASSETS, PREVIEW_DIR
from architecture import cube, cylinder


def look_at(camera, target):
    camera.rotation_euler=(Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler()


def set_visible(root, visible):
    root.hide_render=not visible
    for child in root.children_recursive: child.hide_render=not visible


def place(root, location, rotation=0.0, scale=1.0):
    root.location=location; root.rotation_euler=(0,0,rotation); root.scale=(scale,scale,scale)


def setup_preview():
    scene=bpy.context.scene; scene.render.engine='BLENDER_EEVEE_NEXT'; scene.render.resolution_x=1280; scene.render.resolution_y=720; scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'; scene.render.film_transparent=False
    scene.view_settings.look='AgX - Medium High Contrast'
    if scene.world is None: scene.world=bpy.data.worlds.new('AW_PreviewWorld')
    scene.world.use_nodes=True; background=scene.world.node_tree.nodes.get('Background'); background.inputs['Color'].default_value=(.009,.014,.028,1); background.inputs['Strength'].default_value=.34
    bpy.ops.mesh.primitive_plane_add(size=80,location=(0,0,-.03)); ground=bpy.context.object; ground.name='AW_PREVIEW_GROUND'; ground['preview_only']=True
    material=bpy.data.materials.new('MAT_AW_PreviewGround'); material.diffuse_color=(.004,.012,.024,1); material.use_nodes=True
    bsdf=material.node_tree.nodes.get('Principled BSDF'); bsdf.inputs['Base Color'].default_value=(.004,.012,.024,1); bsdf.inputs['Roughness'].default_value=.3; bsdf.inputs['Metallic'].default_value=.35; ground.data.materials.append(material)
    for location,energy,color,size in (((5,-7,9),1450,(1,.78,.84),5),((-6,-2,6),1150,(.45,.58,1),5),((0,5,7),1250,(.72,.38,.68),4),((0,-1,10),750,(.72,.76,1),6)):
        bpy.ops.object.light_add(type='AREA',location=location); light=bpy.context.object; light.data.energy=energy; light.data.color=color; light.data.shape='DISK'; light.data.size=size; look_at(light,(0,0,0))
    bpy.ops.object.camera_add(); camera=bpy.context.object; camera.name='AW_PREVIEW_CAMERA'; scene.camera=camera; camera.data.lens=52
    return camera


def render(camera, name, location, target, lens=52):
    camera.location=location; camera.data.lens=lens; look_at(camera,target)
    PREVIEW_DIR.mkdir(parents=True,exist_ok=True); bpy.context.scene.render.filepath=str(PREVIEW_DIR/name); bpy.ops.render.render(write_still=True)


def reset_assets(assets):
    for obj in list(bpy.data.objects):
        if obj.get('hero_preview_only'): bpy.data.objects.remove(obj,do_unlink=True)
    for root in assets.values(): set_visible(root,False); place(root,(0,0,0))


def preview_part(obj):
    obj['hero_preview_only']=True
    return obj


def duplicate_hierarchy(root, label, location, rotation=0.0, scale=1.0):
    source=(root,*root.children_recursive); copies={}
    for obj in source:
        clone=obj.copy()
        if obj.data: clone.data=obj.data
        clone.name=f"PREVIEW_{label}_{obj.name}"; clone['hero_preview_only']=True
        bpy.context.collection.objects.link(clone); copies[obj]=clone
    for obj,clone in copies.items(): clone.parent=copies.get(obj.parent)
    clone_root=copies[root]; clone_root.location=location; clone_root.rotation_euler=(0,0,rotation); clone_root.scale=(scale,scale,scale)
    return clone_root


def robot_front(assets,camera):
    reset_assets(assets); robot=assets['AW_Robot_V2']; set_visible(robot,True); place(robot,(0,0,0))
    render(camera,'01_robot_front.png',(0,-4.0,1.45),(0,0,.78),72)


def robot_threequarter(assets,camera):
    reset_assets(assets); robot=assets['AW_Robot_V2']; set_visible(robot,True); place(robot,(0,0,0),math.radians(-12))
    render(camera,'02_robot_threequarter.png',(3.1,-3.9,2.2),(0,0,.8),64)


def workstation_overview(assets,camera):
    reset_assets(assets)
    names=[name for name,spec in ASSETS.items() if spec['kind']=='workstation']
    for index,name in enumerate(names):
        row=index//4; column=index%4; root=assets[name]; set_visible(root,True); place(root,((column-1.5)*2.65,(row-.5)*2.65,0),math.radians(7*(column-1.5)))
    render(camera,'03_workstations_overview.png',(9.5,-13,8.8),(0,0,.65),58)


def architecture_overview(assets,camera):
    reset_assets(assets)
    layout={'AW_CommandCore':((0,2.0,0),0,.86),'AW_CompanyStudio':((-4.7,.3,0),.25,.72),'AW_ReviewGallery':((4.5,.2,0),-.25,.78),'AW_DeliveryBay':((-3.1,-4.5,0),.12,.7),'AW_RecoveryLab':((3.2,-4.3,0),-.12,.72),'AW_CompatibilityLab':((0,-5.7,0),0,.72)}
    for name,(location,rotation,scale) in layout.items(): root=assets[name]; set_visible(root,True); place(root,location,rotation,scale)
    render(camera,'04_architecture_kit.png',(12,-17,14),(0,-1.2,.7),55)


def campus_assembly(assets,camera):
    reset_assets(assets)
    layout={
        'AW_CommandCore':((0,.5,0),0,1.26),
        'AW_CompanyStudio':((-5.6,4.0,0),-.16,.82),'AW_ReviewGallery':((5.7,.5,0),-.18,.86),
        'AW_DeliveryBay':((-.4,-5.1,0),0,.78),'AW_RecoveryLab':((5.3,-4.5,0),-.12,.82),
        'AW_CompatibilityLab':((8.2,4.8,.04),-.3,.58),
        'AW_Bridge_Straight':((0,4.9,.1),math.pi/2,1.20),'AW_Bridge_Curved':((-3.4,-1.8,.1),-.68,1.0),'AW_Bridge_Junction':((3.7,-1.7,.1),.68,1.0),
        'AW_WS_Command':((0,.1,.78),0,.88),'AW_WS_Approval':((5.8,-.1,.55),0,.64),
        'AW_WS_Publishing':((-.5,-5.0,.5),0,.62),'AW_WS_Recovery':((5.2,-4.4,.52),0,.62),
        'AW_Robot_V2':((0,-1.4,.72),0,.9),
    }
    for name,(location,rotation,scale) in layout.items(): root=assets[name]; set_visible(root,True); place(root,location,rotation,scale)
    duplicate_hierarchy(assets['AW_CompanyStudio'],'SWT',(5.4,4.0,0),.16,.84)
    duplicate_hierarchy(assets['AW_CompanyStudio'],'SHI',(-5.1,-3.5,0),.10,.78)
    for label,name,loc,rot in (
        ('SSG_RESEARCH','AW_WS_Research',(-6.5,3.7,.48),-.1),('SSG_WRITING','AW_WS_Writing',(-5.2,4.4,.48),.1),('SSG_CREATIVE','AW_WS_Creative',(-4.5,3.2,.48),.2),
        ('SWT_RESEARCH','AW_WS_Research',(4.7,3.5,.48),-.2),('SWT_CREATIVE','AW_WS_Creative',(5.9,4.4,.48),0),('SWT_AUTOMATION','AW_WS_Automation',(6.7,3.2,.48),.2),
        ('SHI_RESEARCH','AW_WS_Research',(-6.2,-3.8,.46),-.1),('SHI_WRITING','AW_WS_Writing',(-5.0,-3.0,.46),.1),('SHI_PUBLISH','AW_WS_Publishing',(-4.2,-4.1,.46),.2)):
        duplicate_hierarchy(assets[name],label,loc,rot,.55)
    duplicate_hierarchy(assets['AW_WS_Command'],'CORE_SUPPORT_L',(-1.45,1.0,.68),-.45,.54)
    duplicate_hierarchy(assets['AW_WS_Command'],'CORE_SUPPORT_R',(1.45,1.0,.68),.45,.54)
    duplicate_hierarchy(assets['AW_WS_Approval'],'REVIEW_SUPPORT',(5.1,1.5,.48),-.25,.54)
    duplicate_hierarchy(assets['AW_WS_Publishing'],'DELIVERY_SUPPORT',(.8,-4.6,.46),.15,.55)
    duplicate_hierarchy(assets['AW_WS_Recovery'],'RECOVERY_SUPPORT',(4.4,-3.8,.48),-.2,.54)
    duplicate_hierarchy(assets['AW_Robot_V2'],'CAMPUS_ROBOT_SSG',(-3.8,2.2,.46),-.25,.62)
    duplicate_hierarchy(assets['AW_Robot_V2'],'CAMPUS_ROBOT_SWT',(3.9,2.3,.46),.25,.62)
    duplicate_hierarchy(assets['AW_Robot_V2'],'CAMPUS_ROBOT_SHI',(-3.2,-3.5,.45),.1,.60)
    floor_mat=bpy.data.materials['MAT_AW_Structure_Navy']; inset=bpy.data.materials['MAT_AW_Deck_Inset']; metal=bpy.data.materials['MAT_AW_Metal_Satin']; glass=bpy.data.materials['MAT_AW_Glass_Smoked']; light=bpy.data.materials['MAT_AW_Emissive_Lavender']
    # Overlapping plates form a readable circulation spine without becoming a
    # single featureless slab. Each studio extension has a distinct footprint.
    fields=(
        ((0,0,.07),(5.7,2.7,.10),0),((0,3.0,.06),(6.1,1.35,.08),0),
        ((-3.2,-2.55,.06),(3.8,1.55,.08),-.14),((3.25,-2.45,.06),(3.65,1.45,.08),.14),
        ((-6.55,3.85,.12),(2.65,.95,.10),-.16), # SSG analytical wing
        ((5.95,3.78,.11),(3.05,1.35,.09),.12),  # SWT broad creative wing
        ((-5.15,-4.35,.11),(2.9,1.05,.09),.08), # SHI production extension
        ((4.55,.15,.08),(2.45,.9,.075),-.08),   # formal review connection
        ((1.15,-4.35,.08),(2.15,.72,.075),.06), # downstream delivery deck
        ((4.35,-3.55,.08),(1.95,.62,.075),-.14),# controlled recovery link
    )
    for i,(loc,scale,rot) in enumerate(fields):
        field=preview_part(cube(f'CampusFloorField_{i}',scale,loc,floor_mat,.14)); field.rotation_euler.z=rot
        trim=preview_part(cube(f'CampusFloorInset_{i}',(scale[0]*.88,scale[1]*.82,.025),(loc[0],loc[1],loc[2]+.13),inset,.08)); trim.rotation_euler.z=rot
    # Transition plates visually absorb bridge ends into the shared structure.
    for i,(loc,scale,rot) in enumerate((((0,4.65,.23),(1.1,.82,.12),0),((-3.35,-1.7,.23),(1.2,.78,.12),-.55),((3.45,-1.6,.23),(1.2,.78,.12),.55),((7.15,3.55,.16),(1.45,.42,.08),-.22))):
        landing=preview_part(cube(f'CampusIntegratedLanding_{i}',scale,loc,inset,.12)); landing.rotation_euler.z=rot
    for i,(x,y,sx,sy,rot) in enumerate(((-3.7,2.25,2.7,.045,-.14),(3.7,2.25,2.7,.045,.14),(-3.15,-2.0,2.45,.045,-.12),(3.15,-2.0,2.35,.045,.12),(-.1,-3.65,1.65,.045,.02))):
        rail=preview_part(cube(f'CampusSharedRail_{i}',(sx,sy,.055),(x,y,.65),metal,.018)); rail.rotation_euler.z=rot
        partition=preview_part(cube(f'CampusGlassPartition_{i}',(sx*.72,.025,.34),(x,y,.95),glass,.03)); partition.rotation_euler.z=rot
    for i,(loc,scale,rot) in enumerate((((0,2.7,.34),(4.8,.018,.018),0),((-2.8,-2.6,.33),(2.4,.018,.016),-.15),((2.8,-2.55,.33),(2.35,.018,.016),.15))):
        channel=preview_part(cube(f'CampusCirculationLight_{i}',scale,loc,light,.008)); channel.rotation_euler.z=rot
    render(camera,'05_campus_asset_assembly.png',(14.2,-20.0,15.8),(0,.15,.95),58)


def campus_wide_clean(camera):
    render(camera,'07_campus_wide_clean.png',(16.8,-23.5,18.4),(0,.25,.85),60)


def command_core_hero(assets,camera):
    reset_assets(assets)
    core=assets['AW_CommandCore']; set_visible(core,True); place(core,(0,0,0),0,1.0)
    for name,loc,rot,scale in (
        ('AW_WS_Command',(0,-.6,.58),0,.76),('AW_WS_Research',(-1.75,-.45,.52),-.25,.62),
        ('AW_WS_Automation',(1.75,-.45,.52),.25,.62),('AW_Robot_V2',(0,-1.75,.55),0,.82)):
        root=assets[name]; set_visible(root,True); place(root,loc,rot,scale)
    duplicate_hierarchy(assets['AW_Robot_V2'],'CORE_ROBOT_L',(-2.15,.55,.54),-.4,.72)
    duplicate_hierarchy(assets['AW_Robot_V2'],'CORE_ROBOT_R',(2.15,.55,.54),.4,.72)
    render(camera,'06_command_core_hero.png',(8.8,-12.5,7.2),(0,.1,1.15),62)


def render_previews(assets):
    camera=setup_preview(); robot_front(assets,camera); robot_threequarter(assets,camera); workstation_overview(assets,camera); architecture_overview(assets,camera); campus_assembly(assets,camera); campus_wide_clean(camera); command_core_hero(assets,camera)
