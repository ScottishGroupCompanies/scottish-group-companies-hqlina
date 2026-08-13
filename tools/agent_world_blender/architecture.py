import math
import bpy

def cube(name, scale, loc, mat, bevel=.08):
    bpy.ops.mesh.primitive_cube_add(location=loc); obj=bpy.context.object; obj.name=name; obj.scale=scale; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    mod=obj.modifiers.new("PrecisionBevel","BEVEL"); mod.width=bevel; mod.segments=3; obj.data.materials.append(mat); return obj

def cylinder(name, radius, depth, loc, mat, vertices=64):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius,depth=depth,location=loc); obj=bpy.context.object; obj.name=name; obj.data.materials.append(mat); mod=obj.modifiers.new("EdgeBevel","BEVEL"); mod.width=min(.08,depth*.22); mod.segments=3; return obj

def torus(name, major, minor, loc, mat):
    bpy.ops.mesh.primitive_torus_add(major_radius=major,minor_radius=minor,major_segments=64,minor_segments=10,location=loc); obj=bpy.context.object; obj.name=name; obj.data.materials.append(mat); return obj

def anchor(name, loc):
    obj=bpy.data.objects.new(name,None); obj.empty_display_type='PLAIN_AXES'; obj.location=loc; obj["anchor_role"]=name; bpy.context.collection.objects.link(obj); return obj

def parent(obj, root): obj.parent=root; return obj

ARCH_SPECS={
    "AW_CommandCore": dict(radius=3.35,width=6.6,height=2.35,accent="MAT_AW_Emissive_Blue",hero=True),
    "AW_CompanyStudio": dict(radius=2.75,width=5.4,height=1.8,accent="MAT_AW_Emissive_Rose"),
    "AW_ReviewGallery": dict(radius=2.15,width=4.2,height=1.75,accent="MAT_AW_Emissive_Lavender"),
    "AW_DeliveryBay": dict(radius=2.25,width=4.4,height=1.7,accent="MAT_AW_Emissive_Coral"),
    "AW_RecoveryLab": dict(radius=2.2,width=4.3,height=1.75,accent="MAT_AW_Emissive_Error"),
    "AW_CompatibilityLab": dict(radius=1.65,width=3.1,height=1.55,accent="MAT_AW_Emissive_Teal"),
}

def build_architecture(materials):
    navy=materials["MAT_AW_Structure_Navy"]; slate=materials["MAT_AW_Structure_Slate"]; dark=materials["MAT_AW_Metal_Dark"]
    metal=materials["MAT_AW_Metal_Satin"]; deck=materials["MAT_AW_Deck_Inset"]; glass=materials["MAT_AW_Glass_Smoked"]
    assets={}
    for name,spec in ARCH_SPECS.items():
        r=spec["radius"]; h=spec["height"]; accent=materials[spec["accent"]]; hero=spec.get("hero",False)
        root=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(root); root["aw_asset_type"]="architecture"; root["aw_version"]=1
        parent(cylinder(f"{name}_Foundation",r,.24,(0,0,.12),dark,96),root)
        parent(cylinder(f"{name}_Floor",r*.96,.18,(0,0,.31),navy,96),root)
        parent(cylinder(f"{name}_DeckInset",r*.78,.08,(0,0,.45),deck,96),root)
        parent(torus(f"{name}_PerimeterTrim",r*.88,.045,(0,0,.48),metal),root)
        parent(torus(f"{name}_LightRing",r*.72,.028,(0,0,.5),accent),root)
        parent(cylinder(f"{name}_CentralDais",r*(.36 if hero else .28),.18,(0,0,.58),slate,64),root)
        wall_y=r*.57
        parent(cube(f"{name}_DisplayWall",(spec["width"]*.34,.09,h*.42),(0,wall_y,h*.49+.43),dark,.06),root)
        parent(cube(f"{name}_DisplayGlass",(spec["width"]*.30,.035,h*.31),(0,wall_y-.105,h*.5+.44),glass,.05),root)
        parent(cube(f"{name}_DisplayHeader",(spec["width"]*.28,.025,.035),(0,wall_y-.15,h*.78+.44),accent,.018),root)
        arc_count=11 if hero else 9
        for i in range(arc_count):
            a=math.pi*(.08+.84*i/(arc_count-1)); x=math.cos(a)*r*.89; y=math.sin(a)*r*.89
            post=parent(cube(f"{name}_Post_{i:02}",(.055,.055,h*.48),(x,y,h*.48+.46),metal,.018),root); post.rotation_euler.z=a
            if i%2==0: parent(cube(f"{name}_PostLight_{i:02}",(.018,.065,h*.28),(x,y-.025,h*.5+.48),accent,.008),root).rotation_euler.z=a
        for i in range(arc_count-1):
            a=math.pi*(.08+.84*(i+.5)/(arc_count-1)); x=math.cos(a)*r*.885; y=math.sin(a)*r*.885
            panel=parent(cube(f"{name}_GlassPanel_{i:02}",(r*.12,.025,h*.31),(x,y,h*.55+.45),glass,.025),root); panel.rotation_euler.z=a-math.pi/2
        parent(torus(f"{name}_CanopyRail",r*.89,.045,(0,0,h+.37),metal),root)
        if hero:
            parent(cylinder(f"{name}_InnerOperationalRing",1.52,.11,(0,0,.61),slate,96),root)
            parent(torus(f"{name}_InnerOperationalLight",1.28,.032,(0,0,.69),accent),root)
            parent(cylinder(f"{name}_OrchestrationTable",.82,.20,(0,0,.78),dark,96),root)
            parent(cylinder(f"{name}_TableGlass",.69,.035,(0,0,.905),materials["MAT_AW_Glass_Clear"],96),root)
            parent(torus(f"{name}_TableInterface",.56,.025,(0,0,.94),accent),root)
            parent(cylinder(f"{name}_CommandTower",.42,1.42,(0,0,1.48),dark,64),root)
            parent(cylinder(f"{name}_CommandCrown",.92,.15,(0,0,2.18),metal,64),root)
            parent(torus(f"{name}_CommandHalo",1.22,.055,(0,0,2.42),accent),root)
            parent(torus(f"{name}_SuspendedCanopy",2.15,.065,(0,0,2.60),metal),root)
            for a in (0,math.pi/2,math.pi,3*math.pi/2):
                parent(cube(f"{name}_RadialBeam_{a:.2f}",(r*.34,.045,.045),(math.cos(a)*r*.34,math.sin(a)*r*.34,2.31),metal,.018),root).rotation_euler.z=a
            for index,a in enumerate((-.72,-.24,.24,.72)):
                x=math.sin(a)*1.72; y=-math.cos(a)*1.72
                parent(cube(f"{name}_VerticalDisplay_{index}",(.31,.035,.48),(x,y,1.42),glass,.05),root).rotation_euler.z=-a
                parent(cube(f"{name}_DisplayLight_{index}",(.22,.014,.018),(x,y-.04,1.78),accent,.01),root).rotation_euler.z=-a
            for index,a in enumerate((-.78,0,.78)):
                x=math.sin(a)*2.38; y=-math.cos(a)*2.38
                bay=parent(cube(f"{name}_IntegratedBay_{index}",(.46,.32,.18),(x,y,.72),slate,.09),root); bay.rotation_euler.z=-a
                panel=parent(cube(f"{name}_BayScreen_{index}",(.28,.025,.18),(x,y-.27,.98),glass,.04),root); panel.rotation_euler.z=-a
            for index,a in enumerate((0,math.pi/2,math.pi,3*math.pi/2)):
                x=math.cos(a)*3.30; y=math.sin(a)*3.30
                landing=parent(cube(f"{name}_BridgeLanding_{index}",(.72,.62,.12),(x,y,.34),slate,.08),root); landing.rotation_euler.z=a
        assets[name]=root
    return assets

def build_bridges(materials):
    assets={}; slate=materials["MAT_AW_Structure_Slate"]; dark=materials["MAT_AW_Metal_Dark"]; metal=materials["MAT_AW_Metal_Satin"]; accent=materials["MAT_AW_Emissive_Teal"]
    for name,length in (("AW_Bridge_Straight",4.0),("AW_Bridge_Curved",4.2),("AW_Bridge_Junction",2.4)):
        root=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(root); root["aw_asset_type"]="bridge"; root["aw_version"]=1
        parent(cube(f"{name}_Underframe",(length/2,.62,.10),(0,0,.1),dark,.06),root)
        parent(cube(f"{name}_Deck",(length/2,.54,.075),(0,0,.25),slate,.07),root)
        parent(cube(f"{name}_CenterLight",(length*.44,.022,.012),(0,0,.34),accent,.008),root)
        bays=max(3,int(length/.7))
        for side in (-1,1):
            parent(cube(f"{name}_RailTop_{side}",(length/2,.035,.035),(0,side*.55,.78),metal,.014),root)
            parent(cube(f"{name}_EdgeLight_{side}",(length*.46,.018,.018),(0,side*.57,.39),accent,.008),root)
            for i in range(bays+1):
                x=-length/2+length*i/bays
                post=parent(cube(f"{name}_RailPost_{side}_{i}",(.028,.028,.24),(x,side*.55,.55),metal,.01),root); post.rotation_euler.y=math.radians(-12*side)
        for x in (-length*.38,0,length*.38): parent(cube(f"{name}_CrossBrace_{x}",(.035,.58,.045),(x,0,.04),metal,.012),root)
        assets[name]=root
    return assets
