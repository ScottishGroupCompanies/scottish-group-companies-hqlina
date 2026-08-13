from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE_BLEND = ROOT / "art/agent-world/blender/AgentWorld_AssetLibrary_v001.blend"
MODEL_DIR = ROOT / "frontend/public/agent-world/models/v1"
PREVIEW_DIR = ROOT / "frontend/src/agentWorld/reference/asset-previews"
VERSION = 1

COLLECTIONS = ("00_REFERENCE", "01_ARCHITECTURE", "02_BRIDGES", "03_WORKSTATIONS", "04_ROBOT", "05_PROPS", "06_PREVIEW_SCENE", "90_LIGHTING", "99_EXPORT")
FORWARD_AXIS = "-Y"

ASSETS = {
    "AW_CommandCore": {"kind":"architecture", "anchors":["ANCHOR_CAMERA_FOCUS","ANCHOR_ENTRY_N","ANCHOR_ENTRY_S","ANCHOR_ENTRY_E","ANCHOR_ENTRY_W","ANCHOR_WORK_01","ANCHOR_WORK_02","ANCHOR_WORK_03","ANCHOR_WORK_04","ANCHOR_COMMAND_TABLE"]},
    "AW_CompanyStudio": {"kind":"architecture", "anchors":["ANCHOR_CAMERA_FOCUS","ANCHOR_ENTRY","ANCHOR_WORK_01","ANCHOR_WORK_02","ANCHOR_WORK_03","ANCHOR_WORK_04","ANCHOR_DISPLAY_WALL"]},
    "AW_ReviewGallery": {"kind":"architecture", "anchors":["ANCHOR_ENTRY","ANCHOR_EXIT","ANCHOR_REVIEW_01","ANCHOR_REVIEW_02","ANCHOR_CAMERA_FOCUS","ANCHOR_SCREEN_MAIN"]},
    "AW_DeliveryBay": {"kind":"architecture", "anchors":["ANCHOR_ENTRY","ANCHOR_DELIVERY_01","ANCHOR_DELIVERY_02","ANCHOR_CAMERA_FOCUS","ANCHOR_SCREEN_MAIN"]},
    "AW_RecoveryLab": {"kind":"architecture", "anchors":["ANCHOR_ENTRY","ANCHOR_RECOVERY_01","ANCHOR_RECOVERY_02","ANCHOR_CAMERA_FOCUS","ANCHOR_DIAGNOSTIC_SCREEN"]},
    "AW_CompatibilityLab": {"kind":"architecture", "anchors":["ANCHOR_ENTRY","ANCHOR_WORK_01","ANCHOR_WORK_02","ANCHOR_CAMERA_FOCUS"]},
    "AW_Bridge_Straight": {"kind":"bridge", "anchors":["ANCHOR_START","ANCHOR_END"]},
    "AW_Bridge_Curved": {"kind":"bridge", "anchors":["ANCHOR_START","ANCHOR_CURVE_MID","ANCHOR_END"]},
    "AW_Bridge_Junction": {"kind":"bridge", "anchors":["ANCHOR_START","ANCHOR_END"]},
}

for name, station_type in (("Research","research"),("Writing","writing"),("Creative","creative"),("Automation","automation"),("Publishing","publishing"),("Approval","approval"),("Recovery","recovery"),("Command","command")):
    ASSETS[f"AW_WS_{name}"] = {"kind":"workstation", "workstation_type":station_type, "anchors":["ANCHOR_AGENT_INTERACT","ANCHOR_CAMERA_FOCUS"], "screens":["SCREEN_01","SCREEN_02","SCREEN_03"]}

ASSETS["AW_Robot_V2"] = {"kind":"robot", "anchors":[], "animations":[]}
