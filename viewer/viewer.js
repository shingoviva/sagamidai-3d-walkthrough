'use strict';

const view = document.querySelector('#view');
const unit = 0.03832;
const rise = 2.7;
const ceiling = 2.43;
const eye = 1.62;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#b9cdd9');
scene.fog = new THREE.Fog('#bcccd4', 23, 65);
const camera = new THREE.PerspectiveCamera(68, 1, 0.035, 43);
camera.rotation.order = 'YXZ';
const collisions = [[], [], []];
const keys = new Set();
const roomSelect = document.querySelector('#room');
const locationLabel = document.querySelector('#location');
const levels = [...document.querySelectorAll('[data-floor]')];
let floor = 0;
let yaw = 0;
let pitch = 0;
let renderer;
let daylight;
let ambient;
let bounce;
const pointers = new Map();
const floorTargets = [];
const stairTargets = [];
const picker = new THREE.Raycaster();
const map = document.querySelector('#map');
const mapPanel = document.querySelector('#map-panel');
const mapToggle = document.querySelector('#map-toggle');
const plan = new Image();
const sourcePlan = 'https://www.arthousing.net/sys/ielove/upload/52193_2.jpg';
const hosted = location.protocol === 'https:' || location.protocol === 'http:';
const planLink=document.querySelector('#plan-link');
if (hosted) planLink.href=sourcePlan;
else plan.addEventListener('error',()=>{ plan.src=sourcePlan; planLink.href=sourcePlan; },{once:true});
plan.src = hosted ? sourcePlan : 'floor-plan.jpg';
let route = [];
let routeFacing = false;
let doorArrival = null;
let autoStair = null;
let pinching = false;

const rooms = [
  [['玄関',24,239,0],['リビング・ダイニング',94,161,3.02],['キッチン',67,94,2.34],
   ['洗面脱衣室',70,42,0],['浴室',31,47,0.61],['階段下',133,145,0],['トイレ',109,30,0],['玄関ポーチ',28,282,0]],
  [['洋室 約6.8帖',40,174,2.88],['和室 約7帖',46,70,0.9],['ホール',109,72,-1],
   ['洋室 約5.3帖',112,223,2.5],['階段下',133,147,0],['バルコニー',56,267,3.14],['トイレ',132,29,0]],
  [['洋室 約9帖',58,112,2.98],['洋室 約6.5帖',68,42,0.78],['ホール',108,112,0],
   ['納戸 約2.5帖',113,155,3.08],['バルコニー',79,223,3.14]]
];

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({color, roughness: 0.8, envMapIntensity:0.27, ...options});
}

function woodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  let seed = 41;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let plank = 0; plank < 8; plank++) {
    const x = plank * 32;
    const tone = 77 + rand() * 5;
    ctx.fillStyle = `hsl(34 38% ${tone}%)`;
    ctx.fillRect(x, 0, 32, 512);
    ctx.fillStyle = '#543e301f';
    ctx.fillRect(x, 0, 1, 512);
    ctx.fillRect(x, (plank * 109) % 512, 32, 1);
    for (let line = 0; line < 18; line++) {
      const start = x + 2 + rand() * 28;
      ctx.strokeStyle = line % 2 ? '#48301913' : '#fff5d021';
      ctx.beginPath();
      ctx.moveTo(start, 0);
      ctx.bezierCurveTo(start + 2, 160, start - 2, 355, start, 512);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function grain(color, variation, weave = false) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const pixels=ctx.createImageData(128,128);
  let seed=317;
  for (let y=0;y<128;y++) for (let x=0;x<128;x++) {
    seed=(seed*1664525+1013904223)>>>0;
    const i=(y*128+x)*4;
    const strand=weave ? Math.sin(x*Math.PI/2)*0.65+Math.sin((y+x%4)*Math.PI/4)*0.35 : 0;
    const shade=variation*((seed/4294967296-0.5)*0.65+strand);
    for (let c=0;c<3;c++) pixels.data[i+c]=Math.round(color[c]+shade);
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.anisotropy=8;
  return tex;
}

// Diffuse second-bounce approximation from lit floor patches. Each patch is
// bounded by its room to avoid washing out an adjacent room through a wall.
const roomPatches=[
  [0,0,137,146,254,106,225,0.80], [0,0,63,96,135,28,95,0.39],
  [0,0,0,45,61,22,28,0.26], [0,47,0,95,61,70,19,0.27],
  [0,98,0,119,39,109,18,0.19],
  [1,0,0,71,108,27,40,0.52], [1,0,157,71,254,49,225,0.56],
  [1,74,181,145,254,120,227,0.49], [1,97,0,145,60,128,24,0.23],
  [2,0,0,119,60,48,21,0.56], [2,0,89,96,190,53,163,0.73],
  [2,99,136,145,190,125,157,0.31]
];
const indirectStrength={value:1};
const indirectTint={value:new THREE.Color('#ffe1be')};
const plaster = grain([237,234,229],9);
const plasterRelief = grain([127,127,127],28);
plasterRelief.colorSpace=THREE.NoColorSpace;

function roomShading(mat, baseboard = false) {
  mat.onBeforeCompile=shader=>{
    shader.uniforms.houseBounce=indirectStrength;
    shader.uniforms.houseTint=indirectTint;
    shader.vertexShader='varying vec3 vHousePosition;\n'+shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvHousePosition=(modelMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader=`
varying vec3 vHousePosition;
uniform float houseBounce;
uniform vec3 houseTint;
vec2 roomLight(vec2 p, float level, vec4 bounds, vec2 lightCenter, float roomLevel, float power) {
  if (abs(level-roomLevel)>0.5) return vec2(0.0);
  if (any(lessThan(p,bounds.xy-vec2(2.1)))||any(greaterThan(p,bounds.zw+vec2(2.1)))) return vec2(0.0);
  vec2 edge=max(vec2(0.0),min(p-bounds.xy,bounds.zw-p));
  float corner=(1.0-smoothstep(0.0,19.0,edge.x))*(1.0-smoothstep(0.0,19.0,edge.y));
  vec2 distance=(p-lightCenter)*0.03832;
  return vec2(power/(1.0+dot(distance,distance)*0.42),corner);
}
`+shader.fragmentShader;
    if (baseboard) shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
#include <color_fragment>
float wallY=mod(vHousePosition.y+0.0001,2.7);
float board=(1.0-smoothstep(0.066,0.073,wallY))*smoothstep(0.002,0.006,wallY);
vec3 woodEdge=vec3(0.365,0.238,0.157)*(0.92+0.08*sin(wallY*155.0));
diffuseColor.rgb=mix(diffuseColor.rgb,woodEdge,board);
float crown=smoothstep(2.389,2.395,wallY)*(1.0-smoothstep(2.427,2.431,wallY));
diffuseColor.rgb=mix(diffuseColor.rgb,woodEdge*0.31,crown);
float plasterCloud=sin(vHousePosition.x*4.1+sin(vHousePosition.z*7.0))*sin(wallY*7.0+vHousePosition.z*3.0);
diffuseColor.rgb*=1.0+plasterCloud*0.016*(1.0-board);
`);
    const n=value=>Number(value).toFixed(3);
    const patches=roomPatches.map(([f,a,b,c,d,x,z,power])=>
      `fill=max(fill,roomLight(planPos,level,vec4(${[a,b,c,d].map(n)}),vec2(${n(x)},${n(z)}),${n(f)},${n(power)}));`).join('\n');
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
vec2 planPos=vHousePosition.xz/0.03832;
float level=floor((vHousePosition.y+0.002)/2.7);
float h=mod(vHousePosition.y+0.002,2.7);
vec2 fill=vec2(0.0);
${patches}
float indirect=fill.x*houseBounce*(0.46+0.54*exp(-h*0.36));
float occlusion=1.0-fill.y*(0.21+0.12*exp(-h*4.0));
outgoingLight=outgoingLight*occlusion+diffuseColor.rgb*houseTint*indirect*0.47;
#include <opaque_fragment>
`);
  };
  mat.customProgramCacheKey=()=>baseboard?'house-plaster':'house-bounce';
}

const timber = woodTexture();
const mats = {
  wall:material('#ffffff',{map:plaster,bumpMap:plasterRelief,bumpScale:0.0034,side:THREE.DoubleSide}), ceiling:material('#f7f3ea',{side:THREE.DoubleSide}), trim:material('#4b352c'),
  frame:material('#272526',{metalness:0.25}), wood:material('#e1c2a1',{map:timber,roughness:0.58,envMapIntensity:0.34}),
  tile:material('#ffffff',{map:grain([181,174,166],15)}), outside:material('#aeb3b1'), tatami:material('#ffffff',{map:grain([162,160,121],23,true)}),
  tatamiEdge:material('#444e3c'), exterior:material('#e2ded5'), roof:material('#434b50'),
  white:material('#fffdf9'), cabinet:material('#504943'), fabric:material('#99928a'),
  pane:material('#b7d7e2',{transparent:true,opacity:0.13,roughness:0.15,depthWrite:false}),
  frost:material('#b8ced8',{transparent:true,opacity:0.55,roughness:0.8,depthWrite:false}),
  shoji:material('#e5dfce',{transparent:true,opacity:0.78,roughness:0.92,depthWrite:false,
                          emissive:'#a0947b',emissiveIntensity:0.13})
};

roomShading(mats.wall,true);
for (const mat of [mats.wood,mats.tile,mats.tatami,mats.ceiling]) roomShading(mat);

function box(x1, z1, x2, z2, y1, y2, mat, casts = true) {
  if (x2 <= x1 || z2 <= z1 || y2 <= y1) return;
  const width = (x2-x1)*unit;
  const depth = (z2-z1)*unit;
  const geo = new THREE.BoxGeometry(width,y2-y1,depth);
  if (mat.map) {
    const uv = geo.attributes.uv;
    const repeats = [[depth,y2-y1],[depth,y2-y1],[width,depth],[width,depth],[width,y2-y1],[width,y2-y1]];
    for (let face=0;face<6;face++) {
      const [u,v]=repeats[face];
      const proportions=mat===mats.wood ? [0.85,2.4] : mat===mats.wall ? [0.235,0.235] : [0.44,0.44];
      for (let i=face*4;i<face*4+4;i++) uv.setXY(i,uv.getX(i)*u/proportions[0],uv.getY(i)*v/proportions[1]);
    }
  }
  const mesh = new THREE.Mesh(geo,mat);
  mesh.position.set((x1+x2)*unit/2,(y1+y2)/2,(z1+z2)*unit/2);
  mesh.castShadow = casts;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function wallSpan(dir, fixed, a, b, y1, y2, mat, thickness = 3) {
  const half = thickness/2;
  return dir === 'h' ? box(a,fixed-half,b,fixed+half,y1,y2,mat)
                     : box(fixed-half,a,fixed+half,b,y1,y2,mat);
}

function wallHit(f,dir,fixed,a,b) {
  if (b > a) collisions[f].push(dir === 'h'
    ? [a,fixed-1.5,b,fixed+1.5] : [fixed-1.5,a,fixed+1.5,b]);
}

function glazing(f,dir,fixed,a,b,sill,head,kind) {
  const base = f*rise;
  const pane = wallSpan(dir,fixed,a,b,base+sill,base+head,mats[kind === 'clear' ? 'pane' : kind],0.28);
  if (pane) pane.castShadow = false;
  const mat = kind === 'shoji' ? mats.trim : mats.frame;
  wallSpan(dir,fixed,a-0.22,b+0.22,base+sill-0.018,base+sill+0.048,mat,4.1);
  wallSpan(dir,fixed,a-0.22,b+0.22,base+head-0.05,base+head+0.018,mat,4.1);
  const balconyBank=f===2&&dir==='h'&&fixed===191;
  const spacing = kind === 'shoji' ? 8 : (b-a)/(balconyBank?4:2);
  for (let pos = a; pos < b-1; pos += spacing) wallSpan(dir,fixed,pos,pos+1,base+sill,base+head,mat,3.3);
  wallSpan(dir,fixed,b-1,b,base+sill,base+head,mat,3.3);
  if (kind === 'clear' && sill < 0.12 && (f===0||balconyBank)) {
    wallSpan(dir,fixed,a+1,b-1,base+0.72,base+0.754,mat,3.45);
    if (f===0&&dir==='h') wallSpan(dir,fixed,a+1,b-1,base+1.70,base+1.727,mat,3.45);
  }
  if (kind === 'shoji') {
    for (let level = sill+0.25; level < head; level+=0.25) wallSpan(dir,fixed,a,b,base+level,base+level+0.023,mat,3.4);
  }
}

function addWall(f,[x1,z1,x2,z2]) {
  const horizontal = z1 === z2;
  const dir = horizontal ? 'h' : 'v';
  const fixed = horizontal ? z1 : x1;
  const start = horizontal ? x1 : z1;
  const end = horizontal ? x2 : z2;
  const base = f*rise;
  const exterior = (dir === 'v' && [0,146].includes(fixed)) ||
    (dir === 'h' && [0, f===2 ? 191 : 255].includes(fixed));
  const fill = (a,b,bottom,top) => {
    wallSpan(dir,fixed,a,b,base+bottom,base+top,mats.wall,dir==='h'?3:3.12);
    if (exterior) {
      const sign = fixed === 0 ? -1 : 1;
      wallSpan(dir,fixed+sign*1.55,a,b,base+bottom,base+top,mats.exterior,0.4);
    }
  };
  const windows = house.windows[f].filter(w => w[0]===dir && w[1]===fixed && w[2]>=start && w[3]<=end);
  let cursor = start;
  for (const [, ,a,b,sill,head,kind] of windows) {
    fill(cursor,a,0,rise);
    fill(a,b,0,sill);
    fill(a,b,head,rise);
    glazing(f,dir,fixed,a,b,sill,head,kind);
    cursor = b;
  }
  fill(cursor,end,0,exterior ? rise : ceiling);
  // Sliding balcony doors are left open in the walkthrough.
  const walkThrough = windows.find(w => w[0]==='h' && w[1]===255 && f===1 && w[2]===27);
  if (walkThrough) {
    const [, ,a,b] = walkThrough;
    wallHit(f,dir,fixed,start,(a+b)/2);
    wallHit(f,dir,fixed,b,end);
    for (const mesh of scene.children) {
      if (mesh.material === mats.pane && Math.abs(mesh.position.z-fixed*unit)<0.001 &&
          Math.abs(mesh.position.x-(a+b)*unit/2)<0.001 && mesh.position.y>base) mesh.visible = false;
    }
  } else wallHit(f,dir,fixed,start,end);
}

for (let f=0;f<3;f++) {
  const base = f*rise;
  for (const [finish,x1,z1,x2,z2] of house.floors[f]) {
    const slab=box(x1,z1,x2,z2,base-0.19,base,mats[finish]);
    slab.userData.targetFloor=f;
    floorTargets.push(slab);
    if (finish!=='outside' && !(f===0&&x1===121&&z1===86)) {
      box(x1,z1,x2,z2,base+ceiling,base+ceiling+0.08,mats.ceiling);
    }
  }
  for (const segment of house.walls[f]) addWall(f,segment);
  if (f>0) {
    const front = f===1 ? 255 : 191;
    const end = f===1 ? 278 : 255;
    for (const [dir,fixed,a,b] of [['v',0,front,end],['v',146,front,end],['h',end,0,146]]) {
      wallSpan(dir,fixed,a,b,base,base+0.93,mats.outside,2.8);
      wallSpan(dir,fixed,a,b,base+1.02,base+1.07,mats.frame,3.2);
      for (let pos=a+2;pos<b;pos+=Math.max(14,(b-a)/4)) {
        wallSpan(dir,fixed,pos,pos+0.85,base+0.04,base+1.035,mats.frame,3.45);
      }
      wallHit(f,dir,fixed,a,b);
    }
  }
}

const flights = [[135,85],[135,77]];
for (let f=0;f<flights.length;f++) {
  const [start,end] = flights[f];
  const steps = 13;
  for (let i=0;i<steps;i++) {
    const lower = f*rise + i*rise/steps;
    const far = start + (end-start)*(i+1)/steps;
    const near = start + (end-start)*i/steps;
    const tread=box(122,far+0.035,145,near-0.035,lower-0.05,lower+rise/steps,mats.wood);
    tread.userData.flight=f;
    tread.receiveShadow=false;
    stairTargets.push(tread);
    const nosing=box(122.15,near-0.61,144.85,near+0.16,lower+rise/steps-0.024,lower+rise/steps+0.004,mats.trim);
    nosing.receiveShadow=false;
    nosing.userData.flight=f;
    stairTargets.push(nosing);
  }
  const rail = box(121.5,end,122.7,start,f*rise+0.91,f*rise+0.96,mats.trim);
  rail.rotation.x = Math.atan2(rise,(start-end)*unit);
  rail.scale.z = Math.hypot(rise,(start-end)*unit)/((start-end)*unit);
  rail.position.y += rise/2;
  rail.receiveShadow=false;
}

// Fittings and finishes observed in the listing photos.
box(0,0,146,191,3*rise,3*rise+0.15,mats.roof);
const cabinetStone=material('#ffffff',{map:grain([126,124,119],28),roughness:0.64});
const worktop=material('#f4f3ee',{roughness:0.40,envMapIntensity:0.4});
const hood=material('#d4d6d4',{roughness:0.38,metalness:0.28,envMapIntensity:0.50});
box(1,112,65,132,0.038,0.86,cabinetStone);
box(0.75,111.4,66.5,130.15,0.86,0.9,worktop);
box(25,130.8,68,133.2,0.012,1.095,mats.wall);
box(24.75,130.2,68.3,134.22,1.095,1.138,mats.wood);
collisions[0].push([1,111.4,66.5,132],[25,130.8,68,133.2],[3,63,69,79]);
box(4,114,26,129,0.905,0.925,mats.frame);
box(34,114,58,130,0.903,0.914,hood);
box(52,116,54,118,0.918,1.105,hood);
box(51.6,115.1,54.35,118.8,1.10,1.122,hood);
box(3,64,69,78,0.038,0.83,cabinetStone);
box(2.5,63.8,69.7,79,0.83,0.873,worktop);
box(3,64,62,75.5,1.85,2.41,cabinetStone);
box(3,111,30,128,1.61,1.74,hood);
box(7,111.4,25,120,1.743,2.415,hood);
for (const y of [0.31,0.57]) {
  box(4,78.03,61,78.31,y,y+0.016,mats.frame);
  box(3,111.62,64,111.96,y,y+0.016,mats.frame);
}
for (const x of [19,37,53]) {
  box(x,78.08,x+0.30,78.31,0.042,0.83,mats.frame);
  box(x,75.55,x+0.27,75.72,1.86,2.4,mats.frame);
}
const ceilingLight=material('#f8f7f0',{emissive:'#d8d4c8',emissiveIntensity:0.36});
for (const [x,z] of [[48,165],[105,221],[48,88]]) {
  box(x-2,z-2,x+2,z+2,2.36,2.424,ceilingLight);
}
box(1,198,11,233,0.14,0.98,mats.wood);
const walnut=material('#5a3b2c',{map:timber,roughness:0.63});
const closetBack=material('#ece7dd');
const porcelain=material('#faf8f2',{roughness:0.24,envMapIntensity:0.42});
const metal=material('#c9ccca',{metalness:0.68,roughness:0.29,envMapIntensity:0.58});
const bathAccent=material('#ffffff',{map:grain([91,88,85],30,true),roughness:0.42});
const mirror=material('#b6c0ba',{metalness:0.28,roughness:0.19});
const doorWood=material('#49362a',{map:timber,roughness:0.58});
const jamb=material('#49392d');

function oval(x,z,height,width,thickness,depth,mat) {
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,28,16),mat);
  mesh.scale.set(width,thickness,depth);
  mesh.position.set(x*unit,height,z*unit);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  scene.add(mesh);
}

// Openings traced from the two plan drawings. For hinged leaves, the pivot and
// swing side are independent. The positions of sliding leaves are their pockets.
const doors = [];
function doorway(f, dir, fixed, start, end, options) {
  const {type='hinge', pivot='start', side=1, finish='wood', frame=true,
    defaultOpen=true, passage=true, enter=null, label} = options;
  const level=f*rise;
  if (frame) {
    wallSpan(dir,fixed,start,end,level+2.035,level+ceiling,mats.wall,3.08);
    wallSpan(dir,fixed,start,end,level+2.01,level+2.052,jamb,3.85);
    for (const pos of [start,end-0.85]) wallSpan(dir,fixed,pos,pos+0.85,level+0.01,level+2.01,jamb,3.81);
  }

  const isHorizontal=dir==='h';
  const sign=pivot==='end'?-1:1;
  const clearance=finish==='entrance'?0.18:0.65;
  const anchor=(sign===1?start:end)+sign*clearance;
  const span=end-start-2*clearance;
  const width=type==='fold'?span*0.5:span;
  const closedAngle=isHorizontal ? (sign===1?0:Math.PI) : (sign===1?-Math.PI/2:Math.PI/2);
  const openAngle=isHorizontal ? -side*Math.PI/2 : (side===1?0:Math.PI);
  const leaf=new THREE.Group();
  const closed=new THREE.Vector3((isHorizontal?anchor:fixed)*unit,0,(isHorizontal?fixed:anchor)*unit);
  const open=closed.clone();
  if (type==='slide') {
    open.x+=(isHorizontal?side*span:2.35)*unit;
    open.z+=(isHorizontal?2.35:side*span)*unit;
    closed.x+=(isHorizontal?0:2.35)*unit;
    closed.z+=(isHorizontal?2.35:0)*unit;
  }
  const delta=type==='slide'?0:Math.atan2(Math.sin(openAngle-closedAngle),Math.cos(openAngle-closedAngle));
  const door={floor:f,dir,fixed,start,end,label,leaf,closed,open,closedAngle,delta,
    span,width,type,passage,enter,amount:Number(defaultOpen),target:Number(defaultOpen)};
  function part(a,b,y1,y2,mat,thickness=1.05,parent=leaf) {
    const mesh=box(a,-thickness/2,b,thickness/2,level+y1,level+y2,mat);
    if (!mesh) return;
    mesh.userData.door=door;
    parent.add(mesh);
  }
  if (finish==='entrance') {
    const inset=width*0.25;
    const jambWidth=width>14?4.1:4.5;
    part(0,inset,0.022,1.995,mats.frame);
    part(inset+jambWidth,width,0.022,1.995,mats.frame);
    part(inset,inset+jambWidth,0.16,1.86,mats.frost,0.40);
    for (const h of [0.026,1.86]) part(inset,inset+jambWidth,h,h+0.15,mats.frame);
    if (width>14) for (let h=0.26;h<1.86;h+=0.12) {
      part(inset,inset+jambWidth,h,h+0.013,mats.frame,0.62);
    }
  } else if (finish==='glass') {
    part(0,1.05,0.022,1.995,doorWood);
    part(width-1.05,width,0.022,1.995,doorWood);
    part(1.05,width-1.05,0.09,1.95,mats.frost,0.43);
    for (const h of [0.026,0.47,0.96,1.45,1.943]) part(1.05,width-1.05,h,h+0.052,doorWood);
    if (width>18) part(width/2-0.48,width/2+0.48,0.08,1.944,doorWood);
  } else {
    part(0,width,0.026,1.995,finish==='white'?porcelain:doorWood);
  }
  part(width-2.9,width-1.2,0.94,0.973,metal,1.8);
  if (type==='fold') {
    const panel=new THREE.Group();
    panel.position.x=width*unit;
    part(0.15,width-0.16,0.026,1.995,finish==='white'?porcelain:doorWood,0.8,panel);
    leaf.add(panel);
    door.panel=panel;
  }
  scene.add(leaf);
  doors.push(door);
  positionDoor(door);
  return door;
}

function positionDoor(door) {
  door.leaf.position.copy(door.closed).lerp(door.open,door.amount);
  door.leaf.rotation.y=door.closedAngle+door.delta*door.amount;
  if (door.panel) door.panel.rotation.y=-door.delta*door.amount*1.91;
}

wallSpan('h',255,9,42,2.035,ceiling,mats.wall,3.08);
wallSpan('h',255,9,42,2.01,2.052,jamb,3.85);
for (const x of [9,41.15]) wallSpan('h',255,x,x+0.85,0.01,2.01,jamb,3.81);
doorway(0,'h',255,9,20,{side:1,finish:'entrance',frame:false,defaultOpen:false,label:'玄関の子扉'});
doorway(0,'h',255,20,42,{pivot:'end',side:1,finish:'entrance',frame:false,defaultOpen:false,enter:[30,240],label:'玄関の扉'});
doorway(0,'v',47,191,214,{side:1,finish:'glass',label:'LDKの扉'});
doorway(0,'v',46,30,50,{type:'fold',side:-1,finish:'white',label:'浴室の折れ戸'});
doorway(0,'v',96,39,59,{type:'slide',side:-1,finish:'white',label:'洗面室の引き戸'});
doorway(0,'h',39,101,116,{side:1,finish:'wood',defaultOpen:false,enter:[109,30],label:'1階トイレの扉'});
doorway(0,'h',40,125,143,{type:'fold',side:1,finish:'wood',defaultOpen:false,passage:false,label:'1階北側収納の折れ戸'});
doorway(0,'v',121,63,78,{side:-1,finish:'wood',defaultOpen:false,passage:false,label:'1階ホール収納の扉'});
doorway(1,'v',72,66,93,{type:'slide',side:1,finish:'white',label:'和室の引き戸'});
doorway(1,'v',72,132,153,{side:-1,label:'6.8帖洋室の扉'});
doorway(1,'h',157,75,96,{side:1,label:'5.3帖洋室の扉'});
doorway(1,'v',117,18,34,{side:-1,defaultOpen:false,enter:[132,29],label:'2階トイレの扉'});
doorway(2,'h',61,98,119,{type:'slide',side:-1,label:'6.5帖洋室の引き戸'});
doorway(2,'v',97,90,113,{pivot:'end',side:-1,label:'9帖洋室の扉'});
doorway(2,'h',135,98,119,{type:'slide',side:1,label:'書斎の引き戸'});
doorway(2,'h',191,97,119,{pivot:'end',side:1,finish:'glass',label:'書斎バルコニーの扉'});

function closet(f,dir,front,a,b,back,style) {
  const y=f*rise;
  const lo=Math.min(front,back);
  const hi=Math.max(front,back);
  const side=(p,q,r,s,bt,top,mat)=>dir==='h'
    ? box(p,r,q,s,y+bt,y+top,mat)
    : box(r,p,s,q,y+bt,y+top,mat);
  const framing=style==='wardrobe'?walnut:mats.trim;
  for (const edge of [a,b-1.35]) side(edge,edge+1.35,lo+0.07,hi-0.07,0.014,2.15,framing);
  side(a+1.4,b-1.4,back-0.5,back+0.5,0.017,2.11,closetBack);
  side(a+1.4,b-1.4,lo+0.25,hi-0.25,1.72,1.76,closetBack);
  side(a+1.4,b-1.4,lo+0.3,hi-0.3,0.018,0.041,framing);
  const direction=front>back?1:-1;
  const center=(a+b)/2;
  const label=style==='wardrobe'?'クローゼットの扉':'押し入れの扉';
  const options={defaultOpen:false,passage:false,frame:false,label};
  if (style==='sliding') {
    const movable=doorway(f,dir,front,a+0.5,center+0.55,{...options,type:'slide',side:1,finish:'white'});
    const fixed=side(center-0.42,b-0.55,front-0.7,front+0.33,0.028,2.0,porcelain);
    fixed.userData.door=movable;
    side(a+1.45,b-1.4,lo+0.31,hi-0.31,0.82,0.86,closetBack);
  } else {
    const type=style==='wardrobe'?'fold':'hinge';
    const finish=style==='wardrobe'?'wood':'white';
    const left=doorway(f,dir,front,a+0.55,center+0.38,{...options,type,side:direction,finish});
    const right=doorway(f,dir,front,center-0.38,b-0.55,{...options,type,pivot:'end',side:direction,finish});
    left.partner=right;
    right.partner=left;
    if (style==='wardrobe') {
      const rod=(front+back)/2;
      side(a+1.5,b-1.5,rod-0.27,rod+0.27,1.58,1.604,metal);
    } else side(a+1.45,b-1.4,lo+0.31,hi-0.31,0.82,0.86,closetBack);
  }
  collisions[f].push(dir==='h'?[a,lo,b,hi]:[lo,a,hi,b]);
}

closet(1,'v',72,4,34,97,'double');
closet(1,'h',109,23,71,130,'sliding');
closet(1,'h',157,2,50,133,'wardrobe');
closet(1,'h',181,97,145,159,'wardrobe');
closet(2,'v',119,2,59,145,'wardrobe');
closet(2,'h',88,2,48,63,'wardrobe');
closet(2,'h',88,49,94,63,'wardrobe');

// A white tub with an open bowl, charcoal shower accent wall and fittings.
box(2,2,44,30,0.014,0.129,porcelain);
for (const x of [2,41]) box(x,2.1,x+3,29.9,0.127,0.519,porcelain);
for (const z of [2,27]) box(5,z,41,z+3,0.127,0.52,porcelain);
box(9,8,38,24,0.131,0.16,porcelain);
box(1.73,31,2.26,61,0.024,2.37,bathAccent);
box(2.35,44,2.72,54,0.88,1.82,mirror);
box(3,44,9,54,0.65,0.69,mats.frame);
box(2.9,36.89,3.61,37.47,0.83,1.95,metal);
box(3,35.25,5.6,38.3,1.94,1.992,metal);
box(6,13,8.5,15.7,0.52,0.63,metal);
box(14,60.05,32,60.35,0.94,0.985,metal);
collisions[0].push([2,1,44,30]);

for (const [f,x,z,width] of [[0,47,3,27],[1,98,3,17]]) {
  const y=f*rise;
  box(x,z,x+width,z+13,y+0.026,y+0.785,bathAccent);
  box(x-0.45,z-0.3,x+width+0.45,z+14,y+0.785,y+0.84,porcelain);
  oval(x+width/2,z+7,y+0.84,width*unit*0.27,0.013,0.13,mirror);
  box(x+width/2-0.5,z+3,x+width/2+0.5,z+4.1,y+0.84,y+0.989,metal);
  box(x+1,z+0.1,x+width-1,z+1.3,y+1.04,y+1.83,mirror);
  collisions[f].push([x-0.45,z,x+width+0.45,z+14]);
}
for (const [f,x,z] of [[0,108,6],[1,133,7]]) {
  const y=f*rise;
  box(x-4.2,z-3,x+4.2,z+2.4,y+0.36,y+0.74,porcelain);
  oval(x,z+9,y+0.17,0.128,0.167,0.20,porcelain);
  oval(x,z+9,y+0.34,0.175,0.128,0.261,porcelain);
  oval(x,z+10,y+0.445,0.163,0.038,0.225,porcelain);
  box(x+7,z+9,x+9,z+14,y+0.64,y+0.681,porcelain);
  collisions[f].push([x-4.3,z-3,x+4.3,z+16]);
}
for (const x of [2,25,48,70]) box(x,1,x+0.65,108,rise+0.001,rise+0.008,mats.tatamiEdge,false);
for (const [a,b,z] of [[2,25,54],[25,48,36],[48,70,72]]) box(a,z,b,z+0.75,rise+0.001,rise+0.008,mats.tatamiEdge,false);
// Movable items carry their own footprint so they can be placed later
// without modifying walls, navigation geometry or built-in fixtures.
for (const item of house.furniture) {
  const {floor:f,footprint,height,color}=item;
  const base=f*rise;
  box(...footprint,base,base+height,material(color));
  collisions[f].push(footprint);
}

box(-7,255,153,259,2.21,2.34,mats.roof);
box(-7,259,153,267,2.15,2.25,mats.roof);
box(-280,-310,430,535,-0.38,-0.24,material('#9b9d8e'),false);
box(-12,270,153,356,-0.25,-0.22,material('#bab8b0'),false);
box(-12,356,153,405,-0.251,-0.223,material('#757a7c'),false);

const lightStates = {
  morning: [-24,17,23,'#fff0d6',2.75,'#c4dcf4',1.28,0.48],
  noon: [0,21,26,'#fff4e4',2.65,'#d4e5f6',1.30,0.43],
  late: [29,11,11,'#ffce97',2.6,'#c6d7ef',1.14,0.46],
  cloud: [-9,23,22,'#d4e1f3',0.24,'#d1deec',1.62,0.51]
};
function setLight(mode) {
  const [x,y,z,sunColor,sunPower,skyColor,skyPower,fill] = lightStates[mode];
  daylight.position.set(x,y,z);
  daylight.color.set(sunColor);
  daylight.intensity=sunPower;
  ambient.color.set(skyColor);
  ambient.intensity=skyPower*0.64;
  bounce.intensity=fill*0.39;
  indirectStrength.value={morning:1.12,noon:1.31,late:1.03,cloud:0.74}[mode];
  indirectTint.value.set(mode==='late'?'#ffd0a5':mode==='cloud'?'#dae7f1':'#ffe2c5');
  renderer.shadowMap.needsUpdate=true;
}

function markFloor(f) {
  if (roomSelect.dataset.floor === String(f)) return;
  floor=f;
  levels.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===f)));
  roomSelect.dataset.floor=String(f);
  roomSelect.replaceChildren(...rooms[f].map(([name],i)=>new Option(name,i)));
  document.querySelector('#stairs').replaceChildren(...[f-1,f+1].filter(dest=>dest>=0&&dest<=2).map(dest=>{
    const button=document.createElement('button');
    button.textContent=`階段 ${dest>f?'↑':'↓'} ${dest+1}階`;
    button.addEventListener('click',()=>{ takeStairs(dest); button.blur(); });
    return button;
  }));
  locationLabel.textContent=`${f+1}階`;
}

function go(f,index=0) {
  route=[]; autoStair=null; doorArrival=null;
  markFloor(f);
  const [name,x,z,angle]=rooms[f][index];
  camera.position.set(x*unit,f*rise+eye,z*unit);
  yaw=angle; pitch=f===0&&name!=='浴室'?-0.10:-0.23;
  camera.rotation.set(pitch,yaw,0);
  roomSelect.value=String(index);
  locationLabel.textContent=`${f+1}階 · ${name}`;
}

function blocked(f,x,z) {
  const radius=3.05;
  const maxZ=f===0?288:f===1?276:253;
  if (x<2 || x>144 || z<2 || z>maxZ) return true;
  if (f===0 && z>257 && x>48) return true;
  if (f===1 && x>=97 && x<121 && z>82 && z<135) return true;
  if (collisions[f].some(([a,b,c,d]) => x+radius>a && x-radius<c && z+radius>b && z-radius<d)) return true;
  return doors.some(door=>{
    if (!door.passage || door.floor!==f || door.amount>=0.99) return false;
    const cross=door.dir==='h'?z:x;
    const length=door.dir==='h'?x:z;
    return Math.abs(cross-door.fixed)<radius+1 && length>door.start-radius && length<door.end+radius;
  });
}

// Follow the stair treads in either direction, with the actual floor groups changing at the landings.
function elevation(x,z) {
  const previous = camera.position.y-eye;
  if (x>=122) {
    for (let f=0;f<flights.length;f++) {
      const [start,end]=flights[f];
      if (z>end-1 && z<start+1 && previous>f*rise-0.2 && previous<(f+1)*rise+0.2) {
        const climbing = f===floor && previous < (f+1)*rise-0.12;
        const descending = f+1===floor && previous > f*rise+0.12;
        if ((climbing || descending) && Math.abs(z-(start-(previous-f*rise)/rise*(start-end)))<7) {
          return f*rise + THREE.MathUtils.clamp((start-z)/(start-end),0,1)*rise;
        }
      }
    }
  }
  return Math.round(previous/rise)*rise;
}

function move(dt) {
  const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
  const side=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  if (!forward&&!side) return;
  const factor=dt*1.72/Math.hypot(forward,side);
  const x=camera.position.x/unit, z=camera.position.z/unit;
  let nx=x+(side*Math.cos(yaw)-forward*Math.sin(yaw))*factor/unit;
  let nz=z+(-side*Math.sin(yaw)-forward*Math.cos(yaw))*factor/unit;
  if (Math.abs(camera.position.y-eye-floor*rise)>0.1 && x>=122) {
    nx=THREE.MathUtils.clamp(nx,124.7,142.3);
  }
  const base=elevation(nx,nz);
  const upper=Math.round(base/rise);
  const onStairs=Math.abs(base-upper*rise)>0.035 && nx>=122;
  if (!onStairs || nx>143) {
    if (blocked(upper,nx,z)) nx=x;
    if (blocked(upper,nx,nz)) nz=z;
  }
  if (nx===x && nz===z) return;
  const y=elevation(nx,nz);
  camera.position.set(nx*unit,eye+y,nz*unit);
  if (Math.abs(y-upper*rise)<0.075) markFloor(upper);
  locationLabel.textContent=onStairs?'階段':`${floor+1}階`;
}

function walkable(f,x,z) {
  return !blocked(f,x,z) && house.floors[f].some(([,a,b,c,d])=>
    x>=a-0.8 && x<=c+0.8 && z>=b-0.8 && z<=d+0.8);
}

function clearPath(f,a,b) {
  const n=Math.max(1,Math.ceil(a.distanceTo(b)));
  for (let i=1;i<=n;i++) {
    const t=i/n;
    if (!walkable(f,THREE.MathUtils.lerp(a.x,b.x,t),THREE.MathUtils.lerp(a.y,b.y,t))) return false;
  }
  return true;
}

function findPath(f,from,to) {
  if (!walkable(f,to.x,to.y)) return null;
  if (clearPath(f,from,to)) return [to];
  const step=2;
  const stride=74;
  const index=(i,j)=>j*stride+i;
  const point=id=>new THREE.Vector2(id%stride*step,Math.floor(id/stride)*step);
  const nearest=p=> {
    const i=Math.round(p.x/step), j=Math.round(p.y/step);
    let best=-1, min=Infinity;
    for (let x=i-2;x<=i+2;x++) for (let z=j-2;z<=j+2;z++) {
      if (x<0||x>=stride||z<0||z>=147) continue;
      const key=index(x,z), candidate=point(key);
      const d=candidate.distanceToSquared(p);
      if (d<min && walkable(f,candidate.x,candidate.y) && clearPath(f,p,candidate)) {
        best=key; min=d;
      }
    }
    return best;
  };
  const first=nearest(from), last=nearest(to);
  if (first<0||last<0) return null;
  const prev=new Int32Array(147*stride).fill(-1);
  const queue=[first];
  prev[first]=first;
  for (let pos=0;pos<queue.length && prev[last]===-1;pos++) {
    const key=queue[pos], p=point(key);
    for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const q=p.clone().add(new THREE.Vector2(dx*step,dz*step));
      if (q.x<0||q.x>146||q.y<0||q.y>292||!clearPath(f,p,q)) continue;
      const next=index(q.x/step,q.y/step);
      if (prev[next]!==-1) continue;
      prev[next]=key; queue.push(next);
    }
  }
  if (prev[last]===-1) return null;
  const path=[to];
  for (let key=last;key!==first;key=prev[key]) path.push(point(key));
  path.push(point(first));
  path.reverse();
  const smoothed=[];
  let start=from;
  for (let i=0;i<path.length;i++) {
    while (i+1<path.length && clearPath(f,start,path[i+1])) i++;
    start=path[i]; smoothed.push(start);
  }
  return smoothed;
}

function walkTo(x,z,faceTravel=false) {
  if (Math.abs(camera.position.y-eye-floor*rise)>0.09) return false;
  const from=new THREE.Vector2(camera.position.x/unit,camera.position.z/unit);
  const path=findPath(floor,from,new THREE.Vector2(x,z));
  if (!path) {
    locationLabel.textContent=`${floor+1}階 · 通れる床をタップ`;
    return false;
  }
  route=path;
  routeFacing=faceTravel;
  autoStair=null;
  return true;
}

function takeStairs(destination) {
  if (Math.abs(destination-floor)!==1) return;
  const flight=Math.min(floor,destination);
  const [low,high]=flights[flight];
  const up=destination>floor;
  const start=up?low+5:high-5;
  const finish=up?high-5:low+5;
  if (!walkTo(133,start,true)) return;
  autoStair={destination,flight,start,finish,progress:0};
  locationLabel.textContent=`階段で${destination+1}階へ`;
}

function turnTowards(target,dt) {
  const angle=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw));
  const eased=angle*(-Math.expm1(-dt*4.2));
  yaw+=THREE.MathUtils.clamp(eased,-dt*1.38,dt*1.38);
  pitch+=(-0.14-pitch)*(-Math.expm1(-dt*2.2));
  camera.rotation.set(pitch,yaw,0);
  return Math.abs(angle);
}

function routeHeading() {
  const origin=new THREE.Vector2(camera.position.x/unit,camera.position.z/unit);
  let previous=origin;
  let distanceLeft=12;
  for (const next of route) {
    const length=previous.distanceTo(next);
    if (length>=distanceLeft) {
      previous=previous.clone().lerp(next,distanceLeft/length);
      break;
    }
    previous=next;
    distanceLeft-=length;
  }
  return Math.atan2(origin.x-previous.x,origin.y-previous.y);
}

function followRoute(dt) {
  if (route.length) {
    const next=route[0];
    const dx=next.x*unit-camera.position.x, dz=next.y*unit-camera.position.z;
    const d=Math.hypot(dx,dz);
    const turn=routeFacing&&d>0.015?turnTowards(routeHeading(),dt):0;
    const speed=1.85*(1-0.78*THREE.MathUtils.smoothstep(turn,0.45,1.9));
    const step=speed*dt;
    if (d<=step) {
      camera.position.x=next.x*unit;
      camera.position.z=next.y*unit;
      route.shift();
      if (!route.length&&!autoStair) locationLabel.textContent=`${floor+1}階`;
    } else {
      camera.position.x+=dx*step/d;
      camera.position.z+=dz*step/d;
    }
  } else if (autoStair) {
    const stair=autoStair;
    const [low,high]=flights[stair.flight];
    stair.progress=Math.min(1,stair.progress+dt/2.22);
    const z=THREE.MathUtils.lerp(stair.start,stair.finish,stair.progress);
    const y=(stair.flight+THREE.MathUtils.clamp((low-z)/(low-high),0,1))*rise;
    camera.position.set(133*unit,eye+y,z*unit);
    const direction=stair.destination===stair.flight+1?0:Math.PI;
    turnTowards(direction,dt);
    if (stair.progress>=1) {
      markFloor(stair.destination);
      autoStair=null;
    }
  }
}

function tapSurface(event) {
  const bounds=renderer.domElement.getBoundingClientRect();
  picker.setFromCamera(new THREE.Vector2(
    (event.clientX-bounds.left)/bounds.width*2-1,
    1-(event.clientY-bounds.top)/bounds.height*2),camera);
  const hit=picker.intersectObjects(scene.children,true).find(({object})=>object.visible &&
    (object.userData.door || (object.material!==mats.pane && object.material!==mats.frost && object.material!==mats.shoji)));
  if (!hit) return;
  const {targetFloor,flight,door}=hit.object.userData;
  if (door && door.floor===floor && hit.distance<3.65) {
    const closing=door.target===1;
    const cross=door.dir==='h'?camera.position.z/unit:camera.position.x/unit;
    const length=door.dir==='h'?camera.position.x/unit:camera.position.z/unit;
    if (closing && door.passage && Math.abs(cross-door.fixed)<7 && length>door.start-3 && length<door.end+3) return;
    door.target=closing?0:1;
    if (door.partner) door.partner.target=door.target;
    const arrival=door.enter;
    const openingFromOutside=arrival && (cross-door.fixed)*
      ((door.dir==='h'?arrival[1]:arrival[0])-door.fixed)<0;
    doorArrival=!closing&&openingFromOutside?door:null;
    route=[];
    autoStair=null;
    locationLabel.textContent=door.label;
  } else if (flight!==undefined && (floor===flight||floor===flight+1)) {
    takeStairs(floor===flight?floor+1:floor-1);
  } else if (targetFloor===floor && hit.face.normal.y>0.9) {
    walkTo(hit.point.x/unit,hit.point.z/unit);
  }
}

function setFov(value) {
  camera.fov=THREE.MathUtils.clamp(value,38,95);
  camera.updateProjectionMatrix();
}

function mapGeometry() {
  const depth=[292,280,257][floor];
  const width=map.height*146/depth;
  return {depth,width,left:(map.width-width)/2};
}

function drawMap() {
  const ctx=map.getContext('2d');
  const {depth,width,left}=mapGeometry();
  const scale=map.height/depth;
  ctx.clearRect(0,0,map.width,map.height);
  if (plan.complete && plan.naturalWidth) {
    ctx.drawImage(plan,[85,340,596][floor],29,146,depth,left,0,width,map.height);
  } else {
    const colors={wood:'#eddac1',tile:'#ccdfe5',tatami:'#c2cda9',outside:'#dedfdb'};
    for (const [finish,x,z,u,v] of house.floors[floor]) {
      ctx.fillStyle=colors[finish];
      ctx.fillRect(left+x*scale,z*scale,(u-x)*scale,(v-z)*scale);
    }
    ctx.strokeStyle='#3a3d35';
    ctx.lineWidth=1.25;
    ctx.beginPath();
    for (const [x,z,u,v] of house.walls[floor]) {
      ctx.moveTo(left+x*scale,z*scale); ctx.lineTo(left+u*scale,v*scale);
    }
    ctx.stroke();
  }
  if (route.length) {
    ctx.beginPath();
    ctx.moveTo(left+camera.position.x/unit*scale,camera.position.z/unit*scale);
    for (const p of route) ctx.lineTo(left+p.x*scale,p.y*scale);
    ctx.strokeStyle='#1f745a'; ctx.lineWidth=2;
    ctx.stroke();
  }
  const x=left+camera.position.x/unit*scale, y=camera.position.z/unit*scale;
  ctx.strokeStyle='white';
  ctx.fillStyle='#235947';
  ctx.lineWidth=1.5;
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(-yaw);
  ctx.beginPath();
  ctx.moveTo(0,-7); ctx.lineTo(4,4); ctx.lineTo(-4,4); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function tapMap(event) {
  const bounds=map.getBoundingClientRect();
  const {depth,width,left}=mapGeometry();
  const x=((event.clientX-bounds.left)*map.width/bounds.width-left)*146/width;
  const z=(event.clientY-bounds.top)*depth/bounds.height;
  if (x<0||x>146||z<0||z>depth) return;
  if (x>=122&&z>=83&&z<=133&&floor<2) {
    takeStairs(floor+1);
    return;
  }
  // Utility labels and wall edges often lie just off the walkable surface.
  const candidates=[new THREE.Vector2(x,z)];
  for (let r=3;r<=14;r+=3) for (let i=0;i<8;i++) {
    candidates.push(new THREE.Vector2(x+r*Math.cos(i*Math.PI/4),z+r*Math.sin(i*Math.PI/4)));
  }
  for (const p of candidates) if (walkable(floor,p.x,p.y) && walkTo(p.x,p.y,true)) return;
}

function installControls() {
  const canvas=renderer.domElement;
  map.addEventListener('click',tapMap);
  mapToggle.addEventListener('click',()=>{
    mapPanel.hidden=!mapPanel.hidden;
    mapToggle.setAttribute('aria-expanded',String(!mapPanel.hidden));
    if (!mapPanel.hidden) drawMap();
  });
  canvas.setAttribute('aria-label','床タップで移動、ドラッグで見回し、ピンチで画角を変更');
  canvas.addEventListener('pointerdown',event=>{
    if (event.button>0 && event.pointerType==='mouse') return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,moved:false,startX:event.clientX,startY:event.clientY});
    if (pointers.size>1) pinching=true;
  });
  canvas.addEventListener('pointermove',event=>{
    const finger=pointers.get(event.pointerId);
    if (!finger) return;
    const other=[...pointers.entries()].find(([id])=>id!==event.pointerId)?.[1];
    if (other) {
      const before=Math.hypot(finger.x-other.x,finger.y-other.y);
      const after=Math.hypot(event.clientX-other.x,event.clientY-other.y);
      if (before>4&&after>4) setFov(THREE.MathUtils.radToDeg(2*Math.atan(
        Math.tan(THREE.MathUtils.degToRad(camera.fov)/2)*before/after)));
    } else if (!pinching) {
      if (Math.hypot(event.clientX-finger.startX,event.clientY-finger.startY)>6) finger.moved=true;
      if (finger.moved) {
        yaw+=(event.clientX-finger.x)*0.0042;
        pitch=THREE.MathUtils.clamp(pitch+(event.clientY-finger.y)*0.0042,-1.43,1.43);
        camera.rotation.set(pitch,yaw,0);
      }
    }
    finger.x=event.clientX; finger.y=event.clientY;
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,event=>{
    const finger=pointers.get(event.pointerId);
    if (type==='pointerup' && finger && !finger.moved && !pinching) tapSurface(event);
    pointers.delete(event.pointerId);
    if (pointers.size===0) pinching=false;
  });
  canvas.addEventListener('wheel',event=>{
    event.preventDefault();
    setFov(camera.fov+THREE.MathUtils.clamp(event.deltaY,-100,100)*0.045);
  },{passive:false});
  window.addEventListener('keydown', event=>{
    if (!/^(Key[WASD]|Arrow(Up|Left|Down|Right))$/.test(event.code) ||
        /SELECT|BUTTON|SUMMARY/.test(event.target.tagName)) return;
    event.preventDefault();
    route=[]; autoStair=null;
    keys.add(event.code);
  });
  window.addEventListener('keyup',event=>keys.delete(event.code));
  window.addEventListener('blur',()=>keys.clear());
  for (const button of document.querySelectorAll('[data-key]')) {
    button.addEventListener('pointerdown',event=>{
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      route=[]; autoStair=null;
      keys.add(button.dataset.key);
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      button.addEventListener(type,()=>keys.delete(button.dataset.key));
    }
    button.addEventListener('click',event=>{
      if (event.detail===0) {
        route=[]; autoStair=null;
      keys.add(button.dataset.key);
        move(0.12);
        keys.delete(button.dataset.key);
      }
    });
  }
  levels.forEach((button,i)=>button.addEventListener('click',()=>{go(i); button.blur();}));
  roomSelect.addEventListener('change',()=>{
    const index=Number(roomSelect.value);
    const [name,x,z]=rooms[floor][index];
    if (name==='トイレ') {
      const door=doors.find(item=>item.floor===floor&&item.enter?.[0]===x&&item.enter[1]===z);
      if (door?.amount<1) {
        door.target=1;
        doorArrival=door;
        route=[];
        autoStair=null;
      } else walkTo(x,z,true);
    } else go(floor,index);
    roomSelect.blur();
  });
  document.querySelector('#light').addEventListener('change',event=>{setLight(event.target.value); event.target.blur();});
}

function daylightReflections() {
  const sky=document.createElement('canvas');
  sky.width=256;
  sky.height=128;
  const ctx=sky.getContext('2d');
  const base=ctx.createLinearGradient(0,0,0,128);
  base.addColorStop(0,'#7b9fbc');
  base.addColorStop(0.45,'#b1c1c8');
  base.addColorStop(0.52,'#d6d2c2');
  base.addColorStop(0.65,'#877b6d');
  base.addColorStop(1,'#554e46');
  ctx.fillStyle=base;
  ctx.fillRect(0,0,256,128);
  const diffuse=ctx.createRadialGradient(184,45,4,184,45,46);
  diffuse.addColorStop(0,'#f4ece2');
  diffuse.addColorStop(1,'#f4ece200');
  ctx.fillStyle=diffuse;
  ctx.fillRect(0,0,256,128);
  const texture=new THREE.CanvasTexture(sky);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.mapping=THREE.EquirectangularReflectionMapping;
  return texture;
}

function advanceDoors(dt) {
  let animated=false;
  for (const door of doors) if (door.amount!==door.target) {
    const difference=door.target-door.amount;
    door.amount+=Math.sign(difference)*Math.min(Math.abs(difference),dt*2.9);
    positionDoor(door);
    animated=true;
  }
  if (doorArrival?.amount===1) {
    const point=doorArrival.enter;
    doorArrival=null;
    if (!keys.size) walkTo(...point,true);
  }
  return animated;
}

function start() {
  renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.65));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  scene.environment=daylightReflections();
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.10;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  view.append(renderer.domElement);
  ambient=new THREE.HemisphereLight('#c8e1f9','#9f826e',1.32);
  scene.add(ambient);
  bounce=new THREE.AmbientLight('#fff1da',0.47);
  scene.add(bounce);
  daylight=new THREE.DirectionalLight('#fff3dc',3);
  daylight.target.position.set(2.8,1.9,4.2);
  daylight.castShadow=true;
  daylight.shadow.mapSize.set(2048,2048);
  Object.assign(daylight.shadow.camera,{left:-9,right:9,top:10,bottom:-10,near:0.5,far:60});
  daylight.shadow.normalBias=0.028;
  daylight.shadow.bias=-0.00042;
  scene.add(daylight,daylight.target);
  const resize=()=>{
    camera.aspect=view.clientWidth/view.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(view.clientWidth,view.clientHeight,false);
    renderer.shadowMap.needsUpdate=true;
  };
  window.addEventListener('resize',resize);
  resize();
  installControls();
  setLight('noon');
  go(0,rooms[0].length-1);
  locationLabel.textContent='玄関ポーチ · 扉をタップ';
  if (view.clientWidth<660) setFov(77);
  let last=performance.now();
  let previousFrame="";
  renderer.setAnimationLoop(now=>{
    const dt=Math.min((now-last)/1000,0.04);
    if (route.length||autoStair) followRoute(dt); else move(dt);
    if (!mapPanel.hidden) drawMap();
    last=now;
    const frame=[camera.position.x,camera.position.y,camera.position.z,yaw,pitch,camera.fov,camera.aspect].join(',');
    const animated=advanceDoors(dt);
    if (animated) renderer.shadowMap.needsUpdate=true;
    if (frame!==previousFrame || renderer.shadowMap.needsUpdate) {
      renderer.render(scene,camera);
      previousFrame=frame;
      view.dataset.ready='true';
    }
  });
}

try { start(); }
catch (error) {
  console.error(error);
  const info=document.createElement('p');
  info.id='error';
  info.textContent='3D表示を開始できませんでした。WebGLに対応したブラウザで開いてください。';
  view.replaceChildren(info);
}
