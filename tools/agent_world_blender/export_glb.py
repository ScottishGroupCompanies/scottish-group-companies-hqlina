import bpy
from config import MODEL_DIR

def export_assets(assets):
    MODEL_DIR.mkdir(parents=True,exist_ok=True)
    for name,root in assets.items():
        objects=(root,*root.children_recursive); original_names={obj:obj.name for obj in objects}
        try:
            # Blender object names are global. Contract nodes therefore use
            # asset-qualified authoring names and receive stable public names
            # only for the duration of their isolated export.
            for obj in objects:
                if 'export_name' in obj: obj.name=obj['export_name']
            bpy.ops.object.select_all(action='DESELECT')
            for obj in objects: obj.select_set(True)
            bpy.context.view_layer.objects.active=root
            bpy.ops.export_scene.gltf(filepath=str(MODEL_DIR/f"{name}.glb"),export_format='GLB',use_selection=True,export_extras=True,export_animations=True,export_cameras=False,export_lights=False)
        finally:
            for obj,original_name in original_names.items(): obj.name=original_name
