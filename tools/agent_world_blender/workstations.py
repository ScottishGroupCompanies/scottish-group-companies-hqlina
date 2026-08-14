import math
import bpy
from architecture import cube, cylinder

PROFILES = {
    "Research": dict(accent="MAT_AW_Emissive_Teal", screens=3, width=1.08, style="array"),
    "Writing": dict(accent="MAT_AW_Emissive_Neutral", screens=2, width=.88, style="desk"),
    "Creative": dict(accent="MAT_AW_Emissive_Rose", screens=2, width=1.02, style="canvas"),
    "Automation": dict(accent="MAT_AW_Emissive_Amber", screens=3, width=1.0, style="rack"),
    "Publishing": dict(accent="MAT_AW_Emissive_Coral", screens=2, width=.98, style="delivery"),
    "Approval": dict(accent="MAT_AW_Emissive_Lavender", screens=2, width=1.04, style="review"),
    "Recovery": dict(accent="MAT_AW_Emissive_Error", screens=3, width=.98, style="diagnostic"),
    "Command": dict(accent="MAT_AW_Emissive_Blue", screens=3, width=1.2, style="command"),
}

def parent(obj, root): obj.parent=root; return obj

def screen(root, name, x, y, z, sx, sz, materials, accent, tilt=0):
    arm=parent(cylinder(f"{root.name}_{name}_Arm",.035,.48,(x,y-.11,z-.24),materials["MAT_AW_Metal_Satin"],24),root); arm.rotation_euler.x=math.radians(tilt)
    panel=parent(cube(f"{root.name}_{name}",(sx,.045,sz),(x,y,z),materials["MAT_AW_ScreenGlass"],.045),root); panel["screen_role"]=name; panel["export_name"]=name
    parent(cube(f"{root.name}_{name}_Header",(sx*.72,.012,.018),(x,y-.052,z+sz*.72),accent,.012),root)
    return panel

def build_workstations(materials):
    assets={}; slate=materials["MAT_AW_Structure_Slate"]; dark=materials["MAT_AW_Metal_Dark"]; satin=materials["MAT_AW_Metal_Satin"]
    for label,p in PROFILES.items():
        name=f"AW_WS_{label}"; root=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(root); root["aw_asset_type"]="workstation"; root["workstation_type"]=label.lower(); root["aw_version"]=1
        accent=materials[p["accent"]]; w=p["width"]
        parent(cube(f"{name}_Plinth",(w,.52,.11),(0,0,.11),dark,.08),root)
        parent(cube(f"{name}_Console",(w*.9,.44,.2),(0,-.02,.34),slate,.12),root)
        parent(cube(f"{name}_TaskSurface",(w*.82,.5,.045),(0,-.08,.58),materials["MAT_AW_Ivory_Trim"],.035),root)
        parent(cube(f"{name}_LightRail",(w*.7,.025,.018),(0,-.535,.43),accent,.012),root)
        for x in (-w*.72,w*.72): parent(cylinder(f"{name}_Dock_{x:+.2f}",.09,.055,(x,-.2,.245),satin,32),root)
        count=p["screens"]
        for i in range(count):
            x=(i-(count-1)/2)*.57
            screen(root,f"SCREEN_{i+1:02}",x,.32,.98,.25 if count==3 else .31,.29,materials,accent)
        if count==2: screen(root,"SCREEN_03",0,.29,.7,.16,.12,materials,accent)
        style=p["style"]
        if style=="array":
            for x in (-.7,.7): parent(cylinder(f"{name}_Sensor_{x}",.055,.42,(x,.16,.9),satin,24),root)
            parent(cube(f"{name}_DataTray",(.62,.25,.035),(0,-.23,.64),accent,.025),root)
        elif style=="desk":
            parent(cube(f"{name}_Keyboard",(.42,.18,.025),(0,-.34,.64),dark,.018),root); parent(cube(f"{name}_DocumentDock",(.16,.2,.035),(.55,-.24,.65),accent,.025),root)
        elif style=="canvas":
            parent(cube(f"{name}_PenSurface",(.54,.31,.035),(0,-.27,.66),materials["MAT_AW_ScreenGlass"],.04),root); parent(cylinder(f"{name}_ToolDial",.1,.035,(.7,-.3,.64),accent,32),root)
        elif style=="rack":
            for z in (.38,.53,.68): parent(cube(f"{name}_Rack_{z}",(.12,.12,.045),(.72,.06,z),dark,.025),root); parent(cube(f"{name}_RackLight_{z}",(.07,.012,.012),(.72,-.065,z),accent,.008),root)
        elif style=="delivery":
            parent(cube(f"{name}_OutputDock",(.42,.28,.11),(0,-.31,.7),dark,.055),root); parent(cube(f"{name}_OutputSlot",(.3,.02,.018),(0,-.6,.72),accent,.01),root)
        elif style=="review":
            ring=parent(cylinder(f"{name}_ReviewHalo",.48,.035,(0,-.02,.65),accent,64),root); parent(cylinder(f"{name}_DecisionDial",.16,.04,(0,-.32,.68),satin,48),root)
        elif style=="diagnostic":
            parent(cube(f"{name}_ServiceBay",(.34,.2,.16),(0,-.32,.71),dark,.06),root)
            for x in (-.22,0,.22): parent(cube(f"{name}_Probe_{x}",(.025,.16,.025),(x,-.38,.88),accent,.012),root)
        elif style=="command":
            parent(cylinder(f"{name}_CommandRing",.62,.055,(0,0,.67),accent,64),root); parent(cube(f"{name}_HoloTable",(.62,.3,.035),(0,-.12,.76),materials["MAT_AW_Glass_Clear"],.06),root)
            for x in (-.78,.78): parent(cube(f"{name}_Wing_{x}",(.18,.35,.12),(x,0,.48),slate,.08),root)
        assets[name]=root
    return assets
