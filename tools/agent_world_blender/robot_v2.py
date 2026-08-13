import math
import bpy
from architecture import cube, cylinder

def uv_sphere(name, scale, loc, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,location=loc); obj=bpy.context.object; obj.name=name; obj.scale=scale; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); obj.data.materials.append(mat)
    for polygon in obj.data.polygons: polygon.use_smooth=True
    subdivision=obj.modifiers.new("HeroSurface","SUBSURF"); subdivision.levels=1; subdivision.render_levels=1
    return obj

def torus(name, major, minor, loc, mat, rotation=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major,minor_radius=minor,major_segments=64,minor_segments=12,location=loc,rotation=rotation)
    obj=bpy.context.object; obj.name=name; obj.data.materials.append(mat)
    for polygon in obj.data.polygons: polygon.use_smooth=True
    return obj

def part(obj, root):
    obj.parent=root; return obj

def build_robot(materials):
    root=bpy.data.objects.new("AW_Robot_V2",None); bpy.context.collection.objects.link(root); root["aw_asset_type"]="robot"; root["aw_version"]=1
    ivory=materials["MAT_AW_Ivory_Ceramic"]; trim=materials["MAT_AW_Ivory_Trim"]; dark=materials["MAT_AW_Metal_Dark"]
    satin=materials["MAT_AW_Metal_Satin"]; glass=materials["MAT_AW_FaceGlass"]; teal=materials["MAT_AW_Emissive_Teal"]
    part(cylinder("RobotRoot",.34,.13,(0,0,.065),dark,64),root)
    part(torus("DriveLight",.25,.024,(0,0,.125),teal),root)
    part(cylinder("LowerChassis",.27,.16,(0,0,.23),trim,96),root)
    part(torus("WaistSeam",.255,.018,(0,0,.345),dark),root)
    part(uv_sphere("Body",(.40,.30,.48),(0,0,.66),ivory),root)
    part(uv_sphere("TorsoFrontShell",(.34,.08,.36),(0,-.285,.68),ivory),root)
    part(cube("ChestGlass",(.115,.016,.055),(0,-.374,.70),glass,.05),root)
    status=part(cube("StatusLight",(.075,.012,.012),(0,-.394,.70),materials["MAT_AW_Emissive_Rose"],.01),root)
    part(cube("TorsoSeam_L",(.012,.016,.23),(-.25,-.35,.69),trim,.01),root); part(cube("TorsoSeam_R",(.012,.016,.23),(.25,-.35,.69),trim,.01),root)
    part(cube("SpinePanel",(.10,.025,.22),(0,.294,.67),dark,.05),root)
    part(cylinder("Neck",.145,.13,(0,0,1.055),satin,64),root)
    part(torus("NeckLight",.13,.014,(0,0,1.12),teal),root)
    part(uv_sphere("Head",(.47,.365,.30),(0,0,1.31),ivory),root)
    part(uv_sphere("FaceGlass",(.385,.075,.19),(0,-.342,1.30),glass),root)
    part(cube("VisorLowerSeal",(.31,.018,.022),(0,-.414,1.15),trim,.018),root)
    part(cube("CrownSeam",(.27,.20,.018),(0,.0,1.596),trim,.025),root)
    part(cube("Eyes",(.16,.012,.018),(0,-.421,1.31),teal,.014),root)
    for x in (-.15,.15):
        part(cylinder(f"VisorEmitter_{'L' if x<0 else 'R'}",.022,.02,(x,-.422,1.29),teal,24),root).rotation_euler.x=math.pi/2
    for x in (-.45,.45):
        suffix="L" if x<0 else "R"
        part(cylinder(f"HeadPivot_{suffix}",.082,.038,(x,0,1.31),dark,64),root).rotation_euler.y=math.pi/2
        part(torus(f"HeadHalo_{suffix}",.06,.010,(x,0,1.31),teal,(0,math.pi/2,0)),root)
    for side in (-1,1):
        suffix="L" if side<0 else "R"; x=side*.45
        part(cylinder(f"ShoulderJoint_{suffix}",.105,.10,(x,0,.82),dark,64),root).rotation_euler.y=math.pi/2
        part(uv_sphere(f"Shoulder_{suffix}",(.145,.135,.15),(side*.51,0,.82),ivory),root)
        part(cube(f"ShoulderSeam_{suffix}",(.105,.012,.018),(side*.53,-.137,.85),trim,.01),root)
        part(cylinder(f"Arm_{suffix}",.075,.27,(side*.54,0,.61),ivory,64),root)
        part(uv_sphere(f"Elbow_{suffix}",(.092,.092,.092),(side*.54,0,.445),dark),root)
        part(cylinder(f"Forearm_{suffix}",.092,.27,(side*.54,-.012,.29),ivory,64),root)
        part(cube(f"ForearmPanel_{suffix}",(.045,.088,.08),(side*.54,-.055,.30),trim,.035),root)
        part(uv_sphere(f"Hand_{suffix}",(.083,.078,.09),(side*.54,-.02,.10),satin),root)
    return {"AW_Robot_V2":root}
