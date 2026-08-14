import json, struct, sys
from pathlib import Path
from config import ASSETS, MODEL_DIR

def read_glb(path):
    data=path.read_bytes()
    if len(data)<20 or data[:4]!=b'glTF': raise ValueError('invalid GLB header')
    version,total=struct.unpack_from('<II',data,4)
    if version!=2 or total!=len(data): raise ValueError('invalid GLB version/length')
    length,kind=struct.unpack_from('<I4s',data,12)
    if kind!=b'JSON': raise ValueError('missing JSON chunk')
    return json.loads(data[20:20+length].decode('utf-8').rstrip('\x00 '))

def validate_one(name,spec):
    path=MODEL_DIR/f'{name}.glb'; errors=[]
    if not path.exists() or path.stat().st_size==0: return ["missing or empty"]
    try: doc=read_glb(path)
    except Exception as exc: return [str(exc)]
    nodes={node.get('name') for node in doc.get('nodes',[])}; materials={mat.get('name') for mat in doc.get('materials',[])}
    for anchor in spec.get('anchors',[]):
        if anchor not in nodes: errors.append(f'missing node {anchor}')
    for screen in spec.get('screens',[]):
        if screen not in nodes: errors.append(f'missing screen {screen}')
    if spec['kind']=='robot' and not {'RobotRoot','Body','Head','FaceGlass','Eyes','StatusLight'}.issubset(nodes): errors.append('robot hierarchy incomplete')
    if spec['kind']=='workstation' and 'MAT_AW_ScreenGlass' not in materials: errors.append('screen material missing')
    expected=set(spec.get('animations',[])); actual={item.get('name') for item in doc.get('animations',[])}
    if expected-actual: errors.append(f'missing animations {sorted(expected-actual)}')
    return errors

def validate_all():
    failed=False; print('| Asset | Result |'); print('| --- | --- |')
    for name,spec in ASSETS.items():
        errors=validate_one(name,spec); failed|=bool(errors); print(f"| {name} | {'; '.join(errors) if errors else 'PASS'} |")
    return 1 if failed else 0

if __name__=='__main__': sys.exit(validate_all())
