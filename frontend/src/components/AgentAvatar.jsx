/**
 * V2 Agent Avatars — larger, clearer pixel characters (16×24 logical px → scaled)
 * Each rendered as SVG. Colors driven by brand. Size prop = render size.
 */

/* 16-column x 24-row pixel grids, row-by-row, color codes:
   H=hair/hat, S=skin, C=clothing, A=accent, _=transparent */
const AVATARS = {
  'director': (brand) => ({
    w:8,h:12,
    pixels:[
      // Head
      {x:2,y:0,c:brand},{x:3,y:0,c:brand},{x:4,y:0,c:brand},{x:5,y:0,c:brand},
      {x:1,y:1,c:'#f0c8a0'},{x:2,y:1,c:'#f0c8a0'},{x:3,y:1,c:'#f0c8a0'},
      {x:4,y:1,c:'#f0c8a0'},{x:5,y:1,c:'#f0c8a0'},{x:6,y:1,c:'#f0c8a0'},
      {x:1,y:2,c:'#f0c8a0'},{x:2,y:2,c:'#f0c8a0'},{x:3,y:2,c:'#d4a080'},
      {x:4,y:2,c:'#d4a080'},{x:5,y:2,c:'#f0c8a0'},{x:6,y:2,c:'#f0c8a0'},
      {x:2,y:3,c:'#f0c8a0'},{x:3,y:3,c:'#f0c8a0'},{x:4,y:3,c:'#f0c8a0'},{x:5,y:3,c:'#f0c8a0'},
      // Neck
      {x:3,y:4,c:'#f0c8a0'},{x:4,y:4,c:'#f0c8a0'},
      // Suit
      {x:1,y:5,c:brand},{x:2,y:5,c:brand},{x:3,y:5,c:'#e8e8e8'},{x:4,y:5,c:'#e8e8e8'},{x:5,y:5,c:brand},{x:6,y:5,c:brand},
      {x:1,y:6,c:brand},{x:2,y:6,c:brand},{x:3,y:6,c:'#B8824A'},{x:4,y:6,c:'#B8824A'},{x:5,y:6,c:brand},{x:6,y:6,c:brand},
      {x:1,y:7,c:brand},{x:2,y:7,c:brand},{x:3,y:7,c:'#B8824A'},{x:4,y:7,c:'#B8824A'},{x:5,y:7,c:brand},{x:6,y:7,c:brand},
      // Arms
      {x:0,y:5,c:brand},{x:0,y:6,c:brand},{x:0,y:7,c:brand},
      {x:7,y:5,c:brand},{x:7,y:6,c:brand},{x:7,y:7,c:brand},
      {x:0,y:8,c:'#f0c8a0'},{x:7,y:8,c:'#f0c8a0'},
      // Legs
      {x:2,y:9,c:'#1a1a2e'},{x:3,y:9,c:'#1a1a2e'},{x:4,y:9,c:'#1a1a2e'},{x:5,y:9,c:'#1a1a2e'},
      {x:2,y:10,c:'#1a1a2e'},{x:3,y:10,c:'#1a1a2e'},{x:4,y:10,c:'#1a1a2e'},{x:5,y:10,c:'#1a1a2e'},
      {x:2,y:11,c:'#0d0d18'},{x:3,y:11,c:'#0d0d18'},{x:4,y:11,c:'#0d0d18'},{x:5,y:11,c:'#0d0d18'},
    ]
  }),
  'ssg-lead': (brand) => ({
    w:8,h:12,
    pixels:[
      {x:2,y:0,c:brand},{x:3,y:0,c:brand},{x:4,y:0,c:brand},{x:5,y:0,c:brand},
      {x:1,y:0,c:brand},{x:6,y:0,c:brand},
      {x:1,y:1,c:'#f5c8b0'},{x:2,y:1,c:'#f5c8b0'},{x:3,y:1,c:'#f5c8b0'},{x:4,y:1,c:'#f5c8b0'},{x:5,y:1,c:'#f5c8b0'},{x:6,y:1,c:'#f5c8b0'},
      {x:0,y:1,c:brand},{x:7,y:1,c:brand},
      {x:1,y:2,c:brand},{x:2,y:2,c:'#f5c8b0'},{x:3,y:2,c:'#f5c8b0'},{x:4,y:2,c:'#f5c8b0'},{x:5,y:2,c:'#f5c8b0'},{x:6,y:2,c:brand},
      {x:2,y:3,c:'#f5c8b0'},{x:3,y:3,c:'#f5c8b0'},{x:4,y:3,c:'#f5c8b0'},{x:5,y:3,c:'#f5c8b0'},
      {x:3,y:4,c:'#f5c8b0'},{x:4,y:4,c:'#f5c8b0'},
      // Apron
      {x:1,y:5,c:brand},{x:2,y:5,c:'#e8d5f5'},{x:3,y:5,c:'#e8d5f5'},{x:4,y:5,c:'#e8d5f5'},{x:5,y:5,c:'#e8d5f5'},{x:6,y:5,c:brand},
      {x:0,y:5,c:brand},{x:7,y:5,c:brand},
      {x:1,y:6,c:brand},{x:2,y:6,c:'#e8d5f5'},{x:3,y:6,c:'#e8d5f5'},{x:4,y:6,c:'#e8d5f5'},{x:5,y:6,c:'#e8d5f5'},{x:6,y:6,c:brand},
      {x:0,y:6,c:'#f5c8b0'},{x:7,y:6,c:'#f5c8b0'},
      {x:1,y:7,c:brand},{x:2,y:7,c:'#e8d5f5'},{x:3,y:7,c:'#e8d5f5'},{x:4,y:7,c:'#e8d5f5'},{x:5,y:7,c:'#e8d5f5'},{x:6,y:7,c:brand},
      {x:0,y:7,c:'#f5c8b0'},{x:7,y:7,c:'#f5c8b0'},
      {x:2,y:9,c:brand},{x:3,y:9,c:brand},{x:4,y:9,c:brand},{x:5,y:9,c:brand},
      {x:2,y:10,c:brand},{x:5,y:10,c:brand},
      {x:2,y:11,c:'#0d0d18'},{x:5,y:11,c:'#0d0d18'},
    ]
  }),
};

// Generic fallback pattern (used for most agents with brand color)
function genericPixels(brand, hairColor, skinTone='#f0c8a0'){
  return [
    // Hair
    {x:2,y:0,c:hairColor},{x:3,y:0,c:hairColor},{x:4,y:0,c:hairColor},{x:5,y:0,c:hairColor},
    // Head
    {x:1,y:1,c:skinTone},{x:2,y:1,c:skinTone},{x:3,y:1,c:skinTone},{x:4,y:1,c:skinTone},{x:5,y:1,c:skinTone},{x:6,y:1,c:skinTone},
    {x:1,y:2,c:skinTone},{x:2,y:2,c:skinTone},{x:3,y:2,c:skinTone},{x:4,y:2,c:skinTone},{x:5,y:2,c:skinTone},{x:6,y:2,c:skinTone},
    {x:2,y:3,c:skinTone},{x:3,y:3,c:skinTone},{x:4,y:3,c:skinTone},{x:5,y:3,c:skinTone},
    {x:3,y:4,c:skinTone},{x:4,y:4,c:skinTone},
    // Body
    {x:1,y:5,c:brand},{x:2,y:5,c:brand},{x:3,y:5,c:brand},{x:4,y:5,c:brand},{x:5,y:5,c:brand},{x:6,y:5,c:brand},
    {x:0,y:5,c:brand},{x:7,y:5,c:brand},
    {x:1,y:6,c:brand},{x:2,y:6,c:brand},{x:3,y:6,c:brand},{x:4,y:6,c:brand},{x:5,y:6,c:brand},{x:6,y:6,c:brand},
    {x:0,y:6,c:skinTone},{x:7,y:6,c:skinTone},
    {x:1,y:7,c:brand},{x:2,y:7,c:brand},{x:3,y:7,c:brand},{x:4,y:7,c:brand},{x:5,y:7,c:brand},{x:6,y:7,c:brand},
    {x:0,y:7,c:skinTone},{x:7,y:7,c:skinTone},
    // Legs
    {x:2,y:9,c:'#1e2030'},{x:3,y:9,c:'#1e2030'},{x:4,y:9,c:'#1e2030'},{x:5,y:9,c:'#1e2030'},
    {x:2,y:10,c:'#1e2030'},{x:3,y:10,c:'#1e2030'},{x:4,y:10,c:'#1e2030'},{x:5,y:10,c:'#1e2030'},
    {x:2,y:11,c:'#0d0e18'},{x:3,y:11,c:'#0d0e18'},{x:4,y:11,c:'#0d0e18'},{x:5,y:11,c:'#0d0e18'},
  ];
}

const AGENT_STYLES = {
  'sgc-director':              {hair:'#1a1010',skin:'#e8c090'},
  'ssg-brand-lead':            {hair:'#7B4F9E',skin:'#f5c8b0'},
  'ssg-church-restoration':    {hair:'#3a2010',skin:'#d4a878'},
  'ssg-classes':               {hair:'#D97706',skin:'#f0c8a0'},
  'swt-brand-lead':            {hair:'#0a1a2a',skin:'#c8d4e0'},
  'shi-brand-lead':            {hair:'#4a2a10',skin:'#dca97a'},
  'picture-framing-brand-lead':{hair:'#BE185D',skin:'#f5c8b0'},
  'web-builder':               {hair:'#101828',skin:'#c8d0e0'},
  'content-seo':               {hair:'#1a3a10',skin:'#a8c5a0'},
  'qa-controller':             {hair:'#0a0a10',skin:'#e8d0d0'},
};

export function AgentAvatar({ profileId, color, size=48, animClass='' }){
  const style = AGENT_STYLES[profileId] || {hair:'#1a1a1a',skin:'#f0c8a0'};
  let pixels;
  if(profileId==='sgc-director') pixels = AVATARS['director'](color).pixels;
  else if(profileId==='ssg-brand-lead') pixels = AVATARS['ssg-lead'](color).pixels;
  else pixels = genericPixels(color, style.hair, style.skin);

  const W=8, H=12;

  return (
    <div className={animClass} style={{display:'inline-block',imageRendering:'pixelated',width:size,height:size*H/W}}>
      <svg width={size} height={size*H/W} viewBox={`0 0 ${W} ${H}`}
        style={{imageRendering:'pixelated',display:'block'}}>
        {pixels.map(({x,y,c},i)=>
          <rect key={i} x={x} y={y} width={1} height={1} fill={c}/>
        )}
      </svg>
    </div>
  );
}
