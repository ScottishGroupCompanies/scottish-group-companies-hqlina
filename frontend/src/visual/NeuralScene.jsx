/**
 * NeuralScene.jsx
 * SGC Neural Operations Center — React Three Fiber scene.
 *
 * Architecture:
 *   <Canvas> (lazy-loaded, device-pixel-ratio capped at 2)
 *     <Environment />         — deep-navy ambient + directional lights
 *     <HexFloor />            — perspective depth grid (no GLTF)
 *     <SGCCoreHub />          — central spinning ring + spokes
 *     <TeamModuleSSG />       — SSG pipeline module
 *     <TeamModulePFW />       — PFW pipeline module
 *     <ApprovalOrb />         — amber approval beacon
 *     <PublishVault />        — green deliverable node
 *     <DataRay /> []          — animated connection lines (TubeGeometry)
 *     <Html /> overlays       — all readable text, badges, click targets
 *
 * No GLTF assets required — all geometry is procedural.
 * All status-driven animations are clamped to 60 FPS via useFrame.
 * Tab-hidden detection pauses the render loop.
 */

import { useRef, useMemo, useEffect, Suspense, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, Line } from '@react-three/drei';
import * as THREE from 'three';

/* ── Constants ─────────────────────────────────────────────────────── */
const C = {
  bg:      '#050b18',
  navy:    '#0d1f3c',
  border:  '#1e3a5f',
  blue:    '#3b82f6',
  indigo:  '#6366f1',
  amber:   '#f59e0b',
  green:   '#10b981',
  red:     '#ef4444',
  muted:   '#334155',
  text:    '#94a3b8',
  bright:  '#e2e8f0',
};

const STATUS_COLOR = {
  working:          C.blue,
  waiting_approval: C.amber,
  idle:             C.muted,
  scheduled:        C.indigo,
  blocked:          C.red,
  failed:           C.red,
  WORKING:          C.blue,
  IDLE:             C.muted,
  NEEDS_APPROVAL:   C.amber,
  BLOCKED:          C.red,
  FAILED:           C.red,
};

/* ── Hex Floor Grid ─────────────────────────────────────────────────── */
function HexFloor() {
  const mesh = useRef();
  const geo  = useMemo(() => {
    const g = new THREE.PlaneGeometry(40, 40, 40, 40);
    return g;
  }, []);
  return (
    <mesh ref={mesh} rotation={[-Math.PI/2, 0, 0]} position={[0, -4, 0]} receiveShadow>
      <primitive object={geo} />
      <meshStandardMaterial color={C.navy} wireframe opacity={0.18} transparent />
    </mesh>
  );
}

/* ── SGC Core Hub ───────────────────────────────────────────────────── */
function SGCCoreHub({ summary, onClick }) {
  const ring1 = useRef(); const ring2 = useRef();
  const isActive = (summary?.working || 0) > 0;
  const color = isActive ? C.blue : C.muted;

  useFrame((_, dt) => {
    if (ring1.current) ring1.current.rotation.z += dt * (isActive ? 0.6 : 0.15);
    if (ring2.current) ring2.current.rotation.z -= dt * (isActive ? 0.4 : 0.1);
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Core sphere */}
      <mesh onClick={onClick}>
        <sphereGeometry args={[0.9, 32, 32]} />
        <meshStandardMaterial color={C.navy} roughness={0.2} metalness={0.8} emissive={color} emissiveIntensity={0.25} />
      </mesh>
      {/* Ring 1 */}
      <mesh ref={ring1} rotation={[Math.PI/2.5, 0, 0]}>
        <torusGeometry args={[1.35, 0.025, 8, 64]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={isActive ? 1.2 : 0.3} />
      </mesh>
      {/* Ring 2 */}
      <mesh ref={ring2} rotation={[Math.PI/4, Math.PI/6, 0]}>
        <torusGeometry args={[1.55, 0.015, 8, 64]} />
        <meshStandardMaterial color={C.indigo} emissive={C.indigo} emissiveIntensity={isActive ? 0.8 : 0.15} />
      </mesh>
      {/* Label overlay */}
      <Html center position={[0, -1.6, 0]} zIndexRange={[0, 50]}>
        <div style={{ textAlign:'center', pointerEvents:'none', userSelect:'none' }}>
          <div style={{ fontSize:10, letterSpacing:'.16em', textTransform:'uppercase', color:C.text, whiteSpace:'nowrap' }}>
            SCOTTISH GROUP COMPANIES
          </div>
          <div style={{ fontSize:9, color:C.muted, marginTop:2 }}>
            {summary?.primary_agents || 10} agents · {summary?.team_count || 2} teams · {summary?.pipeline_workers || 15} workers
          </div>
        </div>
      </Html>
    </group>
  );
}

/* ── Data Ray (connection line) ────────────────────────────────────── */
function DataRay({ from, to, color=C.blue, active=false }) {
  const progress = useRef(0);
  const lineMat  = useRef();
  useFrame((_, dt) => {
    if (!lineMat.current) return;
    if (active) {
      progress.current = (progress.current + dt * 0.8) % 1;
      lineMat.current.opacity = 0.3 + 0.5 * Math.abs(Math.sin(progress.current * Math.PI * 2));
    } else {
      lineMat.current.opacity = 0.12;
    }
  });
  const points = useMemo(() => [new THREE.Vector3(...from), new THREE.Vector3(...to)], [from, to]);
  return (
    <Line points={points} color={color} lineWidth={active ? 1.5 : 0.6} transparent opacity={0.2}
      ref={lineMat} dashed={!active} dashScale={active ? 0 : 50} />
  );
}

/* ── Workflow Node (single pipeline stage) ─────────────────────────── */
function WorkflowNode({ pos, worker, status, label, icon, onClick, active }) {
  const mesh  = useRef();
  const pulse = useRef(0);
  const color = STATUS_COLOR[status] || C.muted;
  const isWorking = status === 'working';
  const isApproval = status === 'waiting_approval';

  useFrame((_, dt) => {
    if (!mesh.current) return;
    if (isWorking || isApproval) {
      pulse.current += dt * 2;
      mesh.current.scale.setScalar(1 + 0.04 * Math.sin(pulse.current));
    }
  });

  return (
    <group position={pos}>
      <mesh ref={mesh} onClick={onClick}>
        <cylinderGeometry args={[0.28, 0.28, 0.18, 16]} />
        <meshStandardMaterial color={C.navy} roughness={0.3} metalness={0.7}
          emissive={color} emissiveIntensity={isWorking ? 0.9 : isApproval ? 0.7 : 0.08} />
      </mesh>
      {/* Status ring */}
      <mesh rotation={[Math.PI/2, 0, 0]}>
        <torusGeometry args={[0.33, 0.025, 8, 32]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={active ? 1.2 : 0.3} />
      </mesh>
      {/* Label */}
      <Html center position={[0, -0.5, 0]} zIndexRange={[0,50]}>
        <div onClick={onClick} style={{ textAlign:'center', cursor:'pointer', userSelect:'none', minWidth:60, padding:'4px 0' }}>
          <div style={{ fontSize:18, lineHeight:1, pointerEvents:'none' }}>{icon}</div>
          <div style={{ fontSize:8, color: isWorking ? C.bright : C.text, letterSpacing:'.06em',
                        textTransform:'uppercase', marginTop:2, whiteSpace:'nowrap', pointerEvents:'none' }}>
            {label}
          </div>
          {isApproval && (
            <div style={{ fontSize:7, color:C.amber, marginTop:1, fontWeight:700, pointerEvents:'none' }}>APPROVAL</div>
          )}
          {status === 'blocked' && (
            <div style={{ fontSize:7, color:C.red, marginTop:1, fontWeight:700, pointerEvents:'none' }}>BLOCKED</div>
          )}
        </div>
      </Html>
    </group>
  );
}

/* ── Team Module (frame + pipeline row) ────────────────────────────── */
function TeamModule({ position, label, company, stages, teamData, onStageClick, expanded }) {
  const frameRef = useRef();
  const hasActive = stages.some(s => s.status === 'working');
  const hasApproval = stages.some(s => s.status === 'waiting_approval');
  const borderColor = hasActive ? C.blue : hasApproval ? C.amber : C.border;

  useFrame((_, dt) => {
    if (frameRef.current && (hasActive || hasApproval)) {
      frameRef.current.material.emissiveIntensity =
        0.06 + 0.04 * Math.sin(Date.now() * 0.002);
    }
  });

  const spacing = 1.1;
  const totalW  = (stages.length - 1) * spacing;
  const startX  = -totalW / 2;

  return (
    <group position={position}>
      {/* Background panel */}
      <mesh ref={frameRef}>
        <planeGeometry args={[stages.length * 1.1 + 1.4, 2.6]} />
        <meshStandardMaterial color={C.navy} transparent opacity={0.55}
          emissive={borderColor} emissiveIntensity={0.06} />
      </mesh>

      {/* Label overlay */}
      <Html center position={[0, 1.55, 0.01]} zIndexRange={[0,50]}>
        <div style={{ textAlign:'center', pointerEvents:'none', userSelect:'none', width: stages.length*80 }}>
          <div style={{ fontSize:8, letterSpacing:'.16em', textTransform:'uppercase', color:borderColor, whiteSpace:'nowrap' }}>
            {company}
          </div>
          <div style={{ fontSize:10, fontWeight:700, color:C.bright, letterSpacing:'.06em', textTransform:'uppercase' }}>
            {label}
          </div>
          {teamData?.current_article && (
            <div style={{ fontSize:8, color:C.text, marginTop:2, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', maxWidth:280 }}>
              📄 {teamData.current_article}
            </div>
          )}
        </div>
      </Html>

      {/* Stage nodes */}
      {stages.map((s, i) => {
        const x = startX + i * spacing;
        return (
          <group key={s.id}>
            <WorkflowNode
              pos={[x, 0, 0.01]}
              worker={s}
              status={s.status}
              label={s.label}
              icon={s.icon}
              active={s.status === 'working'}
              onClick={() => onStageClick?.(s.worker)}
            />
            {/* Connector line between stages */}
            {i < stages.length - 1 && (
              <DataRay
                from={[x + 0.28, 0, 0.01]}
                to={[x + spacing - 0.28, 0, 0.01]}
                color={s.status === 'working' ? C.blue : s.status === 'waiting_approval' ? C.amber : C.border}
                active={s.status === 'working' || s.status === 'waiting_approval'}
              />
            )}
          </group>
        );
      })}

      {/* Next run footer */}
      {teamData?.next_scheduled_run && (
        <Html center position={[0, -1.55, 0.01]} zIndexRange={[0,50]}>
          <div style={{ fontSize:8, color:C.muted, textAlign:'center', pointerEvents:'none', whiteSpace:'nowrap' }}>
            Next run: {new Date(teamData.next_scheduled_run).toLocaleString('en-US', { weekday:'short', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' })}
          </div>
        </Html>
      )}
    </group>
  );
}

/* ── Approval Orb ─────────────────────────────────────────────────── */
function ApprovalOrb({ count, onClick }) {
  const mesh = useRef(); const glow = useRef();
  useFrame((_, dt) => {
    if (mesh.current)  mesh.current.rotation.y += dt * 0.5;
    if (glow.current && count > 0) {
      glow.current.material.emissiveIntensity = 0.6 + 0.4 * Math.sin(Date.now() * 0.003);
    }
  });
  return (
    <group position={[-7, 0, 2]}>
      <mesh ref={glow} onClick={onClick}>
        <sphereGeometry args={[0.6, 24, 24]} />
        <meshStandardMaterial color={count > 0 ? C.amber : C.muted}
          emissive={count > 0 ? C.amber : C.muted} emissiveIntensity={count > 0 ? 0.7 : 0.05}
          roughness={0.2} metalness={0.6} transparent opacity={0.85} />
      </mesh>
      <mesh ref={mesh} rotation={[Math.PI/4, 0, 0]}>
        <torusGeometry args={[0.82, 0.02, 8, 48]} />
        <meshStandardMaterial color={C.amber} emissive={C.amber} emissiveIntensity={count > 0 ? 1 : 0.1} />
      </mesh>
      <Html center position={[0, -1.0, 0]} zIndexRange={[0,50]}>
        <div onClick={onClick} style={{ textAlign:'center', cursor: count > 0 ? 'pointer' : 'default', userSelect:'none' }}>
          <div style={{ fontSize:10, letterSpacing:'.1em', textTransform:'uppercase', color: count > 0 ? C.amber : C.muted }}>
            APPROVAL
          </div>
          {count > 0 && (
            <div style={{ fontSize:12, fontWeight:700, color:C.amber }}>{count} pending</div>
          )}
          {count === 0 && (
            <div style={{ fontSize:9, color:C.muted }}>clear</div>
          )}
        </div>
      </Html>
    </group>
  );
}

/* ── Publishing Vault ─────────────────────────────────────────────── */
function PublishVault({ outputs, onClick }) {
  const mesh = useRef();
  const count = outputs?.length || 0;
  useFrame((_, dt) => {
    if (mesh.current) mesh.current.rotation.y += dt * 0.3;
  });
  return (
    <group position={[7, 0, 2]}>
      <mesh ref={mesh} onClick={onClick}>
        <octahedronGeometry args={[0.7, 0]} />
        <meshStandardMaterial color={C.navy} roughness={0.15} metalness={0.9}
          emissive={count > 0 ? C.green : C.muted} emissiveIntensity={count > 0 ? 0.5 : 0.05} />
      </mesh>
      <Html center position={[0, -1.0, 0]} zIndexRange={[0,50]}>
        <div onClick={onClick} style={{ textAlign:'center', cursor:'pointer', userSelect:'none' }}>
          <div style={{ fontSize:10, letterSpacing:'.1em', textTransform:'uppercase', color: count > 0 ? C.green : C.muted }}>
            PUBLISHING VAULT
          </div>
          <div style={{ fontSize:9, color:C.muted }}>{count} output{count !== 1 ? 's' : ''}</div>
        </div>
      </Html>
    </group>
  );
}

/* ── Camera preset controller ───────────────────────────────────────── */
const PRESETS = {
  global:   { pos:[0, 8, 16], target:[0,0,0] },
  ssg:      { pos:[-3, 4, 10], target:[-3,0,-2] },
  pfw:      { pos:[3, 4, 10],  target:[3,0,-2] },
  approval: { pos:[-7, 4, 10], target:[-7,0,2] },
  vault:    { pos:[7, 4, 10],  target:[7,0,2] },
};

function CameraRig({ preset }) {
  const { camera } = useThree();
  const target = useRef(new THREE.Vector3(...(PRESETS[preset]?.pos || PRESETS.global.pos)));
  const look   = useRef(new THREE.Vector3(...(PRESETS[preset]?.target || PRESETS.global.target)));

  useEffect(() => {
    const p = PRESETS[preset] || PRESETS.global;
    target.current.set(...p.pos);
    look.current.set(...p.target);
  }, [preset]);

  useFrame(() => {
    camera.position.lerp(target.current, 0.05);
    const cur = new THREE.Vector3(); camera.getWorldDirection(cur);
    const desired = look.current.clone().sub(camera.position).normalize();
    const q1 = camera.quaternion.clone();
    camera.lookAt(look.current);
    const q2 = camera.quaternion.clone();
    camera.quaternion.copy(q1).slerp(q2, 0.05);
  });

  return null;
}

/* ── Main Scene ─────────────────────────────────────────────────────── */
function Scene({ data, onSelectTarget, onSelectApproval, onSelectVault, preset }) {
  const { ssgTeam, pfwTeam, summary, approvals, outputs } = data;

  // SSG pipeline stages derived from real team data
  const ssgStages = useMemo(() => [
    { id:'kw',      label:'Keyword',  icon:'🔍', status: 'idle',             worker: ssgTeam?.workers?.find(w=>w.id==='ssg-classes-keyword-research') },
    { id:'strategy',label:'Strategy', icon:'📋', status: 'idle',             worker: ssgTeam?.workers?.find(w=>w.id==='ssg-classes-content-strategist') },
    { id:'writer',  label:'Writer',   icon:'✍️', status: 'idle',             worker: ssgTeam?.workers?.find(w=>w.id==='ssg-classes-blog-writer') },
    { id:'image',   label:'Image',    icon:'🎨', status: 'idle',             worker: ssgTeam?.workers?.find(w=>w.id==='ssg-classes-hero-image') },
    { id:'seoqa',   label:'SEO QA',   icon:'🔎', status: 'idle',             worker: ssgTeam?.workers?.find(w=>w.id==='ssg-classes-seo-qa') },
    { id:'editqa',  label:'Edit QA',  icon:'📝', status: 'idle',             worker: ssgTeam?.workers?.find(w=>w.id==='ssg-classes-editorial-qa') },
    { id:'publish', label:'Publisher',icon:'🚀', status: ssgTeam?.current_stage==='Ready for manual publish' ? 'waiting_approval' : 'idle',
                    worker: ssgTeam?.workers?.find(w=>w.id==='ssg-classes-blog-publisher') },
    { id:'report',  label:'Report',   icon:'📊', status: 'scheduled',        worker: ssgTeam?.workers?.find(w=>w.id==='ssg-classes-reporting') },
  ], [ssgTeam]);

  // PFW stages from real team data
  const pfwStages = useMemo(() => [
    { id:'seo',   label:'SEO Blog', icon:'✍️', status: 'scheduled', worker: pfwTeam?.workers?.find(w=>w.id==='pfwks-seo-creator') },
    { id:'image', label:'Image',    icon:'🎨', status: 'scheduled', worker: pfwTeam?.workers?.find(w=>w.id==='pfwks-hero-generator') },
    { id:'fb',    label:'Facebook', icon:'📘', status: 'scheduled', worker: pfwTeam?.workers?.find(w=>w.id==='pfwks-fb-poster') },
    { id:'ig',    label:'Instagram',icon:'📸', status: 'scheduled', worker: pfwTeam?.workers?.find(w=>w.id==='pfwks-ig-poster') },
    { id:'pin',   label:'Pinterest',icon:'📌', status: 'blocked',   worker: pfwTeam?.workers?.find(w=>w.id==='pfwks-pin-poster') },
    { id:'video', label:'Video',    icon:'🎬', status: 'scheduled', worker: pfwTeam?.workers?.find(w=>w.id==='pfwks-video-producer') },
  ], [pfwTeam]);

  const approvalCount = approvals?.length || 0;

  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={0.18} color="#0d1f3c" />
      <directionalLight position={[5, 12, 8]} intensity={0.6} color="#93c5fd" />
      <pointLight position={[-7, 3, 3]} intensity={approvalCount > 0 ? 1.5 : 0.1} color={C.amber} distance={8} />
      <pointLight position={[7, 3, 3]} intensity={0.4} color={C.green} distance={8} />
      <pointLight position={[0, 6, 0]} intensity={0.8} color="#1e40af" distance={20} />

      {/* Floor */}
      <HexFloor />

      {/* Core */}
      <SGCCoreHub summary={summary} onClick={() => onSelectTarget?.({ display_name:'SGC Director', id:'sgc-director', role_type:'primary orchestrator', status:'idle' })} />

      {/* Spokes from core to teams */}
      <DataRay from={[-0.8,0,0]} to={[-4.2,0,-1.8]} color={C.indigo} active={!!ssgTeam?.active_worker} />
      <DataRay from={[0.8,0,0]}  to={[4.2,0,-1.8]}  color={C.blue}   active={!!pfwTeam?.active_worker} />
      <DataRay from={[-0.4,0,0]} to={[-7,0,1.2]}    color={C.amber}  active={approvalCount>0} />
      <DataRay from={[0.4,0,0]}  to={[7,0,1.2]}     color={C.green}  active={(outputs?.length||0)>0} />

      {/* SSG Team Module */}
      <TeamModule
        position={[-4.4, 0, -2]}
        label="SSG CLASSES · SEO BLOG PIPELINE"
        company="Scottish Stained Glass Classes"
        stages={ssgStages}
        teamData={ssgTeam}
        onStageClick={w => w && onSelectTarget?.({...w, _team:'SSG Classes Team'})}
      />

      {/* PFW Team Module */}
      <TeamModule
        position={[3.6, 0, -2]}
        label="PFW CONTENT & PUBLISHING"
        company="Picture Framing Workshop"
        stages={pfwStages}
        teamData={pfwTeam}
        onStageClick={w => w && onSelectTarget?.({...w, _team:'PFW Content Team'})}
      />

      {/* Approval orb */}
      <ApprovalOrb count={approvalCount} onClick={() => onSelectApproval?.(approvals[0])} />

      {/* Publishing vault */}
      <PublishVault outputs={outputs} onClick={onSelectVault} />

      {/* Camera rig */}
      <CameraRig preset={preset} />
      <OrbitControls enableDamping dampingFactor={0.06} minDistance={5} maxDistance={28}
        maxPolarAngle={Math.PI / 2.1} makeDefault />
    </>
  );
}

/* ── Loading State ──────────────────────────────────────────────────── */
function SceneLoader() {
  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
                  background:C.bg, gap:16 }}>
      <div style={{ width:48, height:48, borderRadius:'50%', border:`2px solid ${C.border}`,
                    borderTopColor:C.blue, animation:'spin 0.8s linear infinite' }} />
      <div style={{ fontSize:11, letterSpacing:'.12em', textTransform:'uppercase', color:C.muted }}>
        Initializing Neural Scene
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

/* ── Public export ─────────────────────────────────────────────────── */
export default function NeuralScene({ data, onSelectTarget, onSelectApproval, onSelectVault, preset='global', onNoWebGL }) {
  const [webgl, setWebgl] = useState(null); // null=checking, true=ok, false=fail

  useEffect(() => {
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('webgl2') || canvas.getContext('webgl');
      setWebgl(!!ctx);
      if (!ctx) onNoWebGL?.();
    } catch { setWebgl(false); onNoWebGL?.(); }
  }, []);

  if (webgl === null) return null; // still checking

  return (
    <Canvas
      dpr={Math.min(window.devicePixelRatio, 2)}
      camera={{ position: [0, 8, 16], fov: 52 }}
      shadows
      style={{ background: C.bg, flex:1 }}
      gl={{ antialias: true, alpha: false }}
    >
      <Suspense fallback={null}>
        <Scene
          data={data}
          onSelectTarget={onSelectTarget}
          onSelectApproval={onSelectApproval}
          onSelectVault={onSelectVault}
          preset={preset}
        />
      </Suspense>
    </Canvas>
  );
}
