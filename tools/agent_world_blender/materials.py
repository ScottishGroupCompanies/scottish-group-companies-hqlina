import bpy

MATERIALS = {
    "MAT_AW_Structure_Navy": ((0.008,0.018,0.034,1),.55,.28), "MAT_AW_Structure_Slate": ((.025,.055,.085,1),.45,.32),
    "MAT_AW_Metal_Satin": ((.32,.38,.43,1),.34,.72), "MAT_AW_Metal_Dark": ((.025,.035,.045,1),.3,.78),
    "MAT_AW_Ivory_Ceramic": ((.81,.8,.76,1),.28,.06), "MAT_AW_FaceGlass": ((.004,.012,.02,1),.16,.18),
    "MAT_AW_ScreenGlass": ((.002,.008,.016,1),.16,.18), "MAT_AW_Glass_Smoked": ((.015,.035,.055,1),.12,.08),
    "MAT_AW_Glass_Clear": ((.35,.48,.55,1),.08,.02), "MAT_AW_Emissive_Neutral": ((.5,.48,.48,1),.4,.05),
    "MAT_AW_Emissive_Rose": ((.48,.23,.34,1),.4,.05), "MAT_AW_Emissive_Mauve": ((.38,.2,.38,1),.4,.05),
    "MAT_AW_Emissive_Lavender": ((.32,.22,.62,1),.4,.05), "MAT_AW_Emissive_Teal": ((.12,.58,.5,1),.4,.05),
    "MAT_AW_Emissive_Coral": ((.58,.22,.24,1),.4,.05), "MAT_AW_Emissive_Error": ((.62,.08,.12,1),.4,.05),
    "MAT_AW_Ivory_Trim": ((.56,.55,.51,1),.24,.18), "MAT_AW_Rubber_Dark": ((.012,.016,.022,1),.72,.05),
    "MAT_AW_Deck_Inset": ((.012,.028,.044,1),.5,.42),
    "MAT_AW_Emissive_Blue": ((.08,.32,.72,1),.32,.06), "MAT_AW_Emissive_Amber": ((.75,.32,.08,1),.32,.06),
}

def build_materials():
    result={}
    for name,(color,roughness,metallic) in MATERIALS.items():
        mat=bpy.data.materials.get(name) or bpy.data.materials.new(name)
        mat.use_nodes=True; bsdf=mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value=color; bsdf.inputs["Roughness"].default_value=roughness; bsdf.inputs["Metallic"].default_value=metallic
        if "Glass" in name: bsdf.inputs["Transmission Weight"].default_value=.48; bsdf.inputs["Coat Weight"].default_value=.35
        if "Emissive" in name: bsdf.inputs["Emission Color"].default_value=color; bsdf.inputs["Emission Strength"].default_value=2.2
        if "Ceramic" in name or "Ivory_Trim" in name: bsdf.inputs["Coat Weight"].default_value=.42; bsdf.inputs["Coat Roughness"].default_value=.18
        result[name]=mat
    return result
