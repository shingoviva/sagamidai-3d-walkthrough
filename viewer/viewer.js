'use strict';

const view = document.querySelector('#view');
const unit = 0.03832;
const rise = 2.7;
// In the oblique LDK photograph the right sash meets the skirting.
// Correct the plan before building openings, light portals and mesh screens.
const livingSash=house.windows[0].find(([axis,line,start])=>axis==='v'&&line===146&&start===197);
if(livingSash)livingSash[4]=.06;
// Align the north screen head and west transom rail with the fusuma lintel.
const washitsuHead=1.997;
for(const w of house.windows[1])if(w[6]==='shoji')
  w[5]=washitsuHead+(w[0]==='v'?.285:.058);
const flights = [[135,85],[135,77]];
const ceiling = 2.43;
const eye = 1.21;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#b9cdd9');
scene.fog = new THREE.Fog('#dbe7eb', 10, 32);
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
const viewToggle = document.querySelector('#view-toggle');
const wideToggle = document.querySelector('#wide-toggle');
const mobileUi=window.matchMedia('(max-width: 660px), (max-height: 490px) and (pointer: coarse)');
const mobilePanels=[...document.querySelectorAll('[data-mobile-panel]')];
const sheetBackdrop=document.querySelector('#sheet-backdrop');
const mapHint=document.querySelector('#map-hint');
let baseFov=68;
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
const floorViews = new Map();
let autoStair = null;
let pinching = false;

const rooms = [
  [['玄関',24,239,-0.52],['リビング・ダイニング',94,161,3.02],['キッチン',67,94,2.34],
   ['洗面脱衣室',70,42,0],['浴室',31,47,1.06],['階段下',133,145,0],['トイレ',109,30,0],['玄関ポーチ',26,340,0]],
  [['洋室 約6.8帖',40,174,2.88],['和室 約7帖',46,70,0.9],['ホール',109,72,1.84],
   ['洋室 約5.3帖',112,223,2.5],['階段下',133,147,0],['バルコニー',56,267,3.14],['トイレ',132,29,0]],
  [['洋室 約9帖',58,112,2.98],['洋室 約6.5帖',68,42,0.78],['ホール',108,112,0],
   ['納戸 約2.5帖',113,155,3.08],['バルコニー',79,223,3.14]]
];

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({color, roughness: 0.8, envMapIntensity:0.18, ...options});
}

const textureJobs=[],surfaces={},reflective=new Set();
const loader=new THREE.TextureLoader();
const referenceWhite=new THREE.Color('#d8d8d8');
for(const [key,set] of Object.entries(surfaceMaps)){
  const entry=surfaces[key]={};
  for(const channel of ['color','normal','rough']){
    textureJobs.push(new Promise(resolve=>{
      const tex=loader.load(set[channel],()=>resolve(true),()=>{
        console.warn('Material map unavailable',key,channel);
        const c=document.createElement('canvas');
        c.width=c.height=1;
        const ctx=c.getContext('2d');
        ctx.fillStyle={color:'#d8d8d8',normal:'#8080ff',rough:'#c0c0c0'}[channel];
        ctx.fillRect(0,0,1,1);
        tex.image=c; tex.needsUpdate=true; resolve(false);
      });
      tex.name=set.source+' '+channel;
      tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
      tex.colorSpace=channel==='color'?THREE.SRGBColorSpace:THREE.NoColorSpace;
      tex.anisotropy=4;
      entry[channel]=tex;
    }));
  }
}
function finish(name,options={}){
  const f=finishes[name],maps=surfaces[f.map];
  const base=new THREE.Color(f.base);
  const props={color:base,metalness:f.metal||0,roughness:f.rough,envMapIntensity:f.metal?1.12:.18};
  if(maps){
    // Texture modulation is centered at 216 sRGB and 192/255 roughness.
    base.multiplyScalar(1/referenceWhite.r);
    Object.assign(props,{map:maps.color,normalMap:maps.normal,normalScale:new THREE.Vector2(f.relief,f.relief),
      roughnessMap:maps.rough,roughness:f.rough*255/192});
  }
  if(f.opacity) Object.assign(props,{transparent:true,opacity:f.opacity,depthWrite:false});
  const physical=f.ior||f.coat;
  if(physical) Object.assign(props,{ior:f.ior||1.5,clearcoat:f.coat||0,clearcoatRoughness:f.polish||0});
  const mat=new (physical?THREE.MeshPhysicalMaterial:THREE.MeshStandardMaterial)({...props,...options});
  mat.name=name;
  mat.userData.size=f.size;
  if(f.metal||f.coat||f.ior) {
    reflective.add(mat);
    if(!f.metal) mat.envMapIntensity=f.opacity ? .54 : .32;
  }
  if(name==='glazing') mat.envMapIntensity=.92;
  if(!f.opacity) roomShading(mat,name==='wallpaper');
  else if(f.ior){
    const clear=name==='glazing';
    mat.customProgramCacheKey=()=>clear?'clear-sheet-v2':mat.userData.wired?'wired-frost':mat.userData.lites?'interior-lites':mat.userData.diffuser?'satin-pane':'diffusing-sheet';
    mat.onBeforeCompile=shader=>{
      const wired=mat.userData.wired,etched=wired||mat.userData.diffuser;
      if(etched){
        shader.vertexShader='varying vec2 glassCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          glassCoord=vec2(position.x+position.z,position.y);
        `);
        shader.uniforms.nightGlass=nightAmount;
        shader.fragmentShader='varying vec2 glassCoord; uniform float nightGlass;\n'+shader.fragmentShader;
      }
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float grazing=pow(1.0-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),5.);
        ${clear?`
          // Unpolarized two-interface approximation. Three's specular term
          // already includes Fresnel; compensate for straight-alpha blending.
          float mu=clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
          float eta=1.52;
          float ct=sqrt(1.-(1.-mu*mu)/(eta*eta));
          float rs=(mu-eta*ct)/(mu+eta*ct);
          float rp=(eta*mu-ct)/(eta*mu+ct);
          float front=.5*(rs*rs+rp*rp);
          float sheet=2.*front/(1.+front);
          float coverage=max(diffuseColor.a,sheet);
          vec3 reflection=reflectedLight.indirectSpecular*(2./(1.+front))
                         +reflectedLight.directSpecular;
          float correction=front/(.04258+.95742*grazing);
          // Slight absorption in the longer optical path near grazing views.
          coverage=clamp(coverage+.009*(1.-mu),0.,1.);
          outgoingLight=(reflection*correction+vec3(.006,.012,.011)*reflectedLight.indirectDiffuse)/coverage;
          diffuseColor.a=coverage;
        `:etched?`
          // Filter transmitted radiance with the existing environment mip chain.
          // No second refraction pass, including on mobile.
          vec3 scatter=vec3(.56,.64,.70);
          #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
            vec3 thru=inverseTransformDirection(-normalize(vViewPosition),viewMatrix);
            scatter=textureCubeUV(envMap,thru,.56).rgb;
          #endif
          vec2 grainCell=floor(glassCoord*730.);
          float seed=fract(52.982*fract(dot(grainCell,vec2(.06711,.00584))));
          float grainFade=1.-smoothstep(.001,.004,length(fwidth(glassCoord)));
          outgoingLight=(.65*outgoingLight+.45*min(scatter,vec3(1.45))+
             vec3(.064,.084,.112))*(1.+(seed-.5)*.12*grainFade);
          diffuseColor.a=mix(diffuseColor.a,.99,grazing);
          ${mat.userData.lites?`
            // Satin glazing: the recessed perimeter receives less skylight.
            float y=glassCoord.y+1.03;
            float x=glassCoord.x;
            float horizontal=min(abs(x)-.0165,.341-abs(x));
            float vertical=min(min(abs(y-.57),abs(y-1.03)),abs(y-1.49));
            float edge=min(horizontal,min(vertical-.02,min(y-.13,1.93-y)));
            float shade=exp(-max(edge,0.)*54.);
            float skyWash=smoothstep(.18,1.86,y);
            outgoingLight*=mix(vec3(.69,.71,.72),vec3(1.19,1.22,1.23),skyWash)*(1.-.36*shade);
            outgoingLight+=reflectedLight.indirectSpecular*1.45;
            diffuseColor.a=mix(.79,.97,max(grazing,.69*shade));
          `:''}
          ${wired?`
            outgoingLight*=mix(vec3(1.),vec3(.22,.28,.39),nightGlass);
            // Embedded diagonal wires with pixel-footprint coverage.
            vec2 q=vec2(glassCoord.x+glassCoord.y,glassCoord.x-glassCoord.y)/.067;
            vec2 pixel=max(fwidth(q),vec2(.0005));
            vec2 line=(1.-smoothstep(vec2(.0),.014+pixel*.68,abs(fract(q+.5)-.5)))*min(vec2(1.),.022/pixel);
            float mesh=max(line.x,line.y)*(1.-smoothstep(.32,.78,max(pixel.x,pixel.y)));
            outgoingLight=mix(outgoingLight,vec3(.065,.071,.076),mesh*.87);
            diffuseColor.a=mix(diffuseColor.a,1.,mesh);
          `:''}
        `:`diffuseColor.a=mix(diffuseColor.a,1.,grazing);`}
        #include <opaque_fragment>
      `);
    };
  }
  return mat;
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

// Plan-space irradiance atlas. Integrate samples across the actual glazing,
// rejecting rays intercepted by a partition. G/B encode wall proximity by axis.
function daylightAtlas(onlyFloor=-1){
  const w=151,h=262,pixels=new Uint8Array(w*h*3*4);
  house.walls.forEach((walls,f)=>{
    if(onlyFloor>=0&&onlyFloor!==f)return;
    const lights=[];
    for(const [dir,line,a,b,sill,head,kind] of house.windows[f]){
      const count=Math.ceil((b-a)/6);
      const skyFraction=windowSky(dir==='h',line,(a+b)/2,f*rise+(sill+head)/2);
      const rail=curtainRails.find(r=>r.f===f&&r.dir===dir&&r.line===line&&r.a===a);
      const transmission=rail?.state==='closed' ? .085 : rail?.state==='open' ? .8 : 1;
      const flux=transmission*(head-sill)*(b-a)*unit*(kind==='clear'?1:0.56)*skyFraction/count;
      for(let i=0;i<count;i++){
        const u=a+(i+0.5)*(b-a)/count,v=line===0?1:line-1;
        lights.push(dir==='h'?[u,v,flux,true]:[v,u,flux,false]);
      }
    }
    // Contact shadows baked once per plan in the unused atlas channel.
    const bases=[[[1,198,11,233],[2,2,44,30],[47,3,74,16],[104,4,112,21]],
      [[2,133,50,157],[97,159,145,181],[72,4,97,34],[129,5,137,22],[98,3,115,16]],
      [[2,63,94,88],[119,2,145,59]]][f];
    const blocks=walls.filter(([a,b,c,d])=>!(a===c&&(a===0||a===146)||b===d&&(b===0||b===(f===2?191:255))));
    for(let j=0;j<h;j++) for(let i=0;i<w;i++){
      const x=i-2,z=j-2,idx=((f*h+j)*w+i)*4;
      let dx=50,dz=50,power=0;
      for(const [a,b,c,d] of walls){
        const u=Math.max(a-x,x-c,0),v=Math.max(b-z,z-d,0),r=Math.sqrt(u*u+v*v);
        if(a===c) dx=Math.min(dx,r); else dz=Math.min(dz,r);
      }
      light: for(const [lx,lz,flux,horizontal] of lights){
        const u=lx-x,v=lz-z,r2=(u*u+v*v)*unit*unit;
        if(r2>30) continue;
        for(let n=0;n<blocks.length;n++){
          const w=blocks[n],vertical=w[0]===w[2];
          const t=vertical?(w[0]-x)/u:(w[1]-z)/v;
          if(t>0&&t<1){
            const s=vertical?z+t*v:x+t*u;
            if(vertical?s>=w[1]&&s<=w[3]:s>=w[0]&&s<=w[2]) continue light;
          }
        }
        power+=flux*(0.38+Math.abs(horizontal?v:u)*unit/Math.sqrt(r2+0.5))/(1.6+r2);
      }
      pixels[idx]=Math.round(255*(1-Math.exp(-power*0.82)));
      pixels[idx+1]=255*Math.exp(-Math.max(0,dx-1.5)*0.19);
      pixels[idx+2]=255*Math.exp(-Math.max(0,dz-1.5)*0.19);
      let nearBase=35;
      for(const [a,b,c,d] of bases){
        const u=Math.max(0,a-x,x-c),v=Math.max(0,b-z,z-d);
        nearBase=Math.min(nearBase,Math.sqrt(u*u+v*v));
      }
      pixels[idx+3]=Math.round(255*(1-.5*Math.exp(-nearBase*.70)-.12*Math.exp(-nearBase*.21)));
    }
    // Soften penumbrae from finite window samples.
    for(let pass=0;pass<6;pass++){
      const src=pixels.slice(f*h*w*4,(f+1)*h*w*4);
      const stride=pass%2?4:w*4;
      for(let n=stride;n<src.length-stride;n+=4)
        pixels[f*h*w*4+n]=Math.round((src[n-stride]+2*src[n]+src[n+stride])/4);
    }
  });
  const tex=new THREE.DataTexture(pixels,w,h*3);
  tex.minFilter=tex.magFilter=THREE.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}
// True north is about 22° clockwise from the top of the plan.
// NOAA fractional-year approximation, with the calendar date in Japan.
function solarVector(hour, now=new Date()){
  const date=new Date(now.getTime()+9*3600000),year=date.getUTCFullYear();
  const jan=Date.UTC(year,0,1),days=(Date.UTC(year+1,0,1)-jan)/86400000;
  const day=Math.floor((date-jan)/86400000), g=2*Math.PI/days*(day+(hour-12)/24);
  const {sin,cos,PI}=Math,rad=PI/180,lat=35.511859*rad;
  const eq=229.18*(0.000075+0.001868*cos(g)-0.032077*sin(g)-0.014615*cos(2*g)-0.040849*sin(2*g));
  const dec=0.006918-0.399912*cos(g)+0.070257*sin(g)-0.006758*cos(2*g)+0.000907*sin(2*g)-0.002697*cos(3*g)+0.00148*sin(3*g);
  const ha=((hour-12)*15+139.414237-135+eq/4)*rad;
  const east=-cos(dec)*sin(ha);
  const north=cos(lat)*sin(dec)-sin(lat)*cos(dec)*cos(ha);
  const up=sin(lat)*sin(dec)+cos(lat)*cos(dec)*cos(ha);
  const angle=22*rad;
  return new THREE.Vector3(east*cos(angle)+north*sin(angle),up,east*sin(angle)-north*cos(angle)).normalize();
}

// Coarse diffuse GI. The three stacked volumes share one bilinear texture.
// Cache first-hit links between empty cells and facing surfaces. For each sun
// position, transport incident energy from the illuminated surfaces up to three times.
const giVolumes=[[],[],[]];
const giW=31,giD=53,giH=12,giLayer=giW*giD,giSize=giLayer*giH;
const giBytes=new Uint8Array(giSize*3*4);
const giTexture=new THREE.DataTexture(giBytes,giW,giD*giH*3);
giTexture.minFilter=giTexture.magFilter=THREE.LinearFilter;
// Cycles diffuse-only hemispheres, stored in grid order. RGB565 uses
// sqrt encoding to keep precision in darker rooms. Both site states share
// the same positions. No direct sun, shadow or exposure is baked here.
function readSkyTransfer(){
  const result=[null,null];
  if(!house.skyTransfer)return result;
  const bytes=atob(house.skyTransfer);
  delete house.skyTransfer;
  const stride=giSize*3;
  if(bytes.length!==4*stride)return result;
  return result.map((_,side)=>{
    const data=new Float32Array(3*stride);
    for(let k=0;k<stride;k++){
      const j=2*(k+side*stride),v=bytes.charCodeAt(j)+256*bytes.charCodeAt(j+1);
      data[3*k]=.25*((v>>11)/31)**2;
      data[3*k+1]=.25*(((v>>5)&63)/63)**2;
      data[3*k+2]=.25*((v&31)/31)**2;
    }
    // Older Cycles files ended the lower storeys one row inside the facade.
    // Extend only the missing diffuse sky samples from the adjacent air row.
    // Direct light, lamp visibility and bounced light use the full live grid.
    for(let f=0;f<2;f++)for(let y=0;y<giH;y++){
      const row=3*(f*giSize+y*giLayer+(giD-2)*giW);
      if(!data.subarray(row,row+3*giW).some(v=>v>0))
        data.copyWithin(row,row-3*giW,row);
    }
    return data;
  });
}
const skyTransfer=readSkyTransfer();
// At the facade, a partition can occupy both adjacent probe columns.
// Keep the sample on its room side even if the surface normal runs along
// the partition (floor, ceiling or perpendicular wall).
const facadeProbes=house.walls.map((walls,f)=>{
  const front=f===2?191:255;
  const divider=walls.find(([x,z,u,v])=>x===u&&x>0&&x<146&&v===front&&z<v);
  const [x,z]=divider??[-100,front];
  const col=t=>Math.round(t*(giW-1)/146);
  return new THREE.Vector4(x,z,col(x-1.5)-1,col(x+1.5)+1);
});
function buildTransport(f){
  const sx=146*unit/(giW-1),sz=255*unit/(giD-1),sy=ceiling/giH;
  // Use the same physical wall for both the transport grid and the shader.
  const front=f===2?191:255;
  const depth=Math.round(front*unit/sz);
  const solid=new Uint8Array(giSize);
  const index=(x,y,z)=>x+z*giW+y*giLayer;
  function block(x,y,z,u,v,w,kind){
    const lo=Math.max(0,Math.round(x/sx)),hi=Math.min(giW-1,Math.round(u/sx));
    for(let j=Math.max(0,Math.floor(y/sy));j<Math.min(giH,Math.ceil(v/sy));j++)
      for(let k=Math.max(0,Math.round(z/sz));k<=Math.min(giD-1,Math.round(w/sz));k++)
        solid.fill(kind,index(lo,j,k),index(hi,j,k)+1);
  }
  for(const [x,y,z,u,v,w] of giVolumes[f]) block(x,y-f*rise,z,u,v-f*rise,w,1);
  for(const d of doors) if(d.floor===f&&!d.passage&&!d.basket){
    const horizontal=d.dir==='h';
    const [x,z,u,w]=horizontal?[d.start,d.fixed,d.end,d.fixed]:[d.fixed,d.start,d.fixed,d.end];
    block(x*unit,0,z*unit,u*unit,2.03,w*unit,2);
  }
  if(f===0){
    block(0,0,112*unit,65*unit,0.9,132*unit,2);
    block(0,0,64*unit,69*unit,0.88,78*unit,2);
  }
  // Resolve the exterior envelope explicitly so narrow windows survive voxelisation.
  for(let y=0;y<giH;y++) for(let z=0;z<=depth;z++) for(let x=0;x<giW;x++){
    if(x&&x<giW-1&&z&&z<depth) continue;
    const horizontal=z===0||z===depth;
    const line=horizontal?(z?front:0):(x?146:0);
    const t=horizontal?x*sx/unit:z*sz/unit,h=(y+0.5)*sy;
    const win=house.windows[f].find(([dir,l,a,b,s,e])=>dir===(horizontal?'h':'v')&&l===line&&t>a&&t<b&&h>s&&h<e);
    solid[index(x,y,z)]=win?(win[6]==='clear'?3:4):1;
  }
  const blind=new Map();
  for(const rail of curtainRails)if(rail.f===f){
    const horizontal=rail.dir==='h';
    for(let i=0;i<(horizontal?giW:giD);i++){
      const u=i*(horizontal?sx:sz)/unit;
      if(u<rail.a||u>rail.b)continue;
      const key=horizontal?index(i,0,rail.line?depth:0):index(rail.line?giW-1:0,0,i);
      blind.set(key,rail);
    }
  }
  const air=[],links=[],points=[];
  // Cache unobstructed and neighborhood-occluded fractions separately so
  // lighting controls can reuse one set of visibility rays.
  const skylight=[new Float32Array(giSize),new Float32Array(giSize)];
  let skySample=0,streetSample=0;
  for(let y=0;y<giH;y++)for(let z=1;z<depth;z++)for(let x=1;x<giW-1;x++){
    const i=index(x,y,z);
    if(!solid[i]) {air.push(i);points.push(x,y,z);}
  }
  // Trace in plan space to the air cell adjoining the first solid face.
  function ray(x,y,z,dx,dy,dz,sun){
    skySample=streetSample=0;
    let last=index(x,y,z);
    for(let n=0;n<120;n++){
      x+=dx;y+=dy;z+=dz;
      const a=Math.round(x),b=Math.round(y),c=Math.round(z);
      if(b<0||b>=giH) return sun?0:last;
      const j=index(a,b,c);
      if(solid[j]){
        if(!sun){
          if(solid[j]>=3&&dy>0){
            skySample=(solid[j]===3?1:.54)*Math.min(1,dy*sy/.115+.25);
            streetSample=skySample*(blockedSky(x*sx,f*rise+(y+.5)*sy,z*sz,dx*sx,dy*sy,dz*sz) ? .19 : 1);
          }
          return last;
        }
        if(solid[j]<3)return 0;
        if(showNeighbors&&blockedSky(x*sx,f*rise+(y+.5)*sy,z*sz,dx*sx,dy*sy,dz*sz))return 0;
        if(blind.get(j%giLayer)?.state==='closed')return .025;
        return solid[j]===3?1:.18;
      }
      last=j;
    }
    return sun?0:last;
  }
  const dirs=[];
  for(let n=0;n<24;n++){
    const v=(n+0.5)/12-1,r=Math.sqrt(1-v*v),angle=n*2.399963;
    dirs.push([0.115*r*Math.cos(angle)/sx,0.115*v/sy,0.115*r*Math.sin(angle)/sz]);
  }
  // Diffuse transport uses the room finishes in linear color space.
  const reflectance=key=>new THREE.Color(finishes[key].base).toArray();
  const albedos={wall:reflectance('wallpaper'),ceiling:reflectance('ceiling'),wood:reflectance('flooring'),
    tile:reflectance('wetFloor'),tatami:reflectance('reed'),panel:reflectance('greyPanel'),door:reflectance('walnut')};
  const faces=[];
  for(let k=0;k<air.length;k++){
    const i=air[k],x=points[3*k],y=points[3*k+1],z=points[3*k+2];
    for(const [dx,dy,dz] of dirs){
      links.push(ray(x,y,z,dx,dy,dz,false));
      skylight[0][i]+=skySample/dirs.length;
      skylight[1][i]+=streetSample/dirs.length;
    }
    // Alpha is a validity weight. Solid cells have no lighting sample.
    giBytes[4*(f*giSize+i)+3]=255;
    for(const [offset,nx,ny,nz] of [[-1,1,0,0],[1,-1,0,0],[-giW,0,0,1],[giW,0,0,-1],[-giLayer,0,1,0],[giLayer,0,-1,0]]){
      const kind=solid[i+offset]??1;
      if(kind&&kind<3){
        const floorMat=ny===1&&house.floors[f].find(([,a,b,c,d])=>x*sx/unit>=a&&x*sx/unit<=c&&z*sz/unit>=b&&z*sz/unit<=d);
        const albedo=kind===2?(f===0&&z*sz/unit>62?albedos.panel:albedos.door):
          ny===1?(albedos[floorMat?.[0]]||albedos.wood):ny===-1?albedos.ceiling:albedos.wall;
        faces.push({i,x,y,z,nx,ny,nz,albedo});
      }
    }
  }
  // Keep filtering on the room side of each partition. This suppresses
  // grid-shaped bands in smooth plaster without bleeding through walls.
  const offsets=[-1,1,-giW,giW,-giLayer,giLayer];
  const neighbors=new Uint16Array(air.length*6);
  for(let k=0;k<air.length;k++) for(let n=0;n<6;n++){
    const i=air[k],j=i+offsets[n];
    neighbors[k*6+n]=solid[j]===0?j:i;
  }
  const source=new Float32Array(giSize*3),scatter=new Float32Array(source.length),sum=new Float32Array(source.length);
  // Diffuse response of the ceiling bulbs. Solve visibility once in the
  // existing room grid, keeping the wall side and the illuminated side apart.
  const lamps=lampPoints.filter(p=>p[0]===f).map(([,x,z])=>[x*unit/sx,(ceiling-.094)/sy-.5,z*unit/sz]);
  const localLight=new Float32Array(giSize);
  for(const p of faces){
    p.lamp=0;
    for(const [x,y,z] of lamps){
      const a=x-p.x,b=y-p.y,c=z-p.z;
      const dx=a*sx+p.nx*sx*.5,dy=b*sy+p.ny*sy*.5,dz=c*sz+p.nz*sz*.5;
      const dot=dx*p.nx+dy*p.ny+dz*p.nz;
      const r2=dx*dx+dy*dy+dz*dz;
      if(dot<=0||r2>=14)continue;
      const steps=Math.ceil(Math.max(Math.abs(a),Math.abs(b),Math.abs(c))*1.5);
      let clear=true;
      for(let n=1;n<=steps;n++){
        const t=n/steps;
        if(solid[index(Math.round(p.x+t*a),Math.round(p.y+t*b),Math.round(p.z+t*c))]){clear=false;break;}
      }
      if(!clear)continue;
      const flux=.32*dot/Math.sqrt(r2+.001)*(1-r2/14)**2/(r2+.16);
      p.lamp+=flux;
      localLight[p.i]=Math.max(localLight[p.i],flux);
    }
  }
  const bulb=[1,.88,.73];
  const hits=Uint16Array.from(links);
  return (sun,power,tint,sky)=>{
    const visibility=skylight[Number(showNeighbors)];
    const baked=skyTransfer[Number(showNeighbors)];
    source.fill(0);sum.fill(0);
    for(const p of faces){
      const cosine=p.nx*sun.x+p.ny*sun.y+p.nz*sun.z;
      const diffuse=visibility[p.i]*(1+p.ny*.62)*(baked ? .12 : 1);
      const energy=cosine<=0?0:cosine*power*ray(p.x,p.y,p.z,0.115*sun.x/sx,0.115*sun.y/sy,0.115*sun.z/sz,true);
      for(let c=0;c<3;c++) source[3*p.i+c]+=p.albedo[c]*(energy*tint[c]+diffuse*sky[c]+p.lamp*bulb[c]*(1+nightAmount.value*1.8));
    }
    for(let bounce=0;bounce<(quality==='light'?2:3);bounce++){
      scatter.fill(0);
      for(let k=0;k<air.length;k++){
        const dst=air[k]*3;
        for(let j=k*24;j<k*24+24;j++){
          const src=hits[j]*3;
          for(let c=0;c<3;c++) scatter[dst+c]+=source[src+c]/24;
        }
        for(let c=0;c<3;c++) sum[dst+c]+=scatter[dst+c];
      }
      source.fill(0);
      for(const p of faces) for(let c=0;c<3;c++){
        const i=p.i*3+c;
        source[i]=Math.max(source[i],scatter[i]*p.albedo[c]*0.73);
      }
    }
    // Replace most of the low-resolution sky transport, preserving the
    // real-time sun solution. Apply sky color and intensity only at runtime.
    if(baked)for(const i of air){
      for(let c=0;c<3;c++)sum[3*i+c]+=baked[3*(f*giSize+i)+c]*sky[c]*2.12;
    }
    for(const i of air)for(let c=0;c<3;c++)sum[3*i+c]+=localLight[i]*bulb[c]*(1.52+nightAmount.value*2.2);
    for(let pass=0;pass<3;pass++){
      for(let k=0;k<air.length;k++){
        const idx=air[k]*3;
        for(let c=0;c<3;c++){
          let v=sum[idx+c]*3;
          for(let n=0;n<6;n++) v+=sum[neighbors[k*6+n]*3+c];
          scatter[idx+c]=v/9;
        }
      }
      sum.set(scatter);
    }
    for(const i of air){
      const dst=4*(f*giSize+i);
      for(let c=0;c<3;c++) giBytes[dst+c]=Math.round(255*(1-Math.exp(-sum[i*3+c])));
    }
  };
}
let transport;
function updateGI(sun,power,color,sky){
  transport??=[0,1,2].map(buildTransport);
  for(const solve of transport) solve(sun,power,color.toArray(),sky.toArray());
  giTexture.needsUpdate=true;
}

const lightAtlas=daylightAtlas();
// Share the existing floor contact channel. Restore only the affected storey
// before stamping moving leaves so shadows cannot accumulate behind a door.
const staticContacts=lightAtlas.image.data.slice();
let dirtyContacts=7;
function refreshContacts(){
  const data=lightAtlas.image.data,w=151,h=262;
  for(let f=0;f<3;f++){
    if(!(dirtyContacts&(1<<f)))continue;
    const offset=4*f*w*h;
    for(let i=offset+3;i<offset+4*w*h;i+=4)data[i]=staticContacts[i];
    // Soft occlusion below the suspended drawer, integrated into the same
    // floor atlas as the toe kicks, with no extra transparent floor polygon.
    if(f===0&&dishDrawer.amount>0){
      const z=dishDrawer.leaf.position.z/unit,weight=.61*(112-z)/12.8;
      for(let j=86;j<=112;j++)for(let i=14;i<=48;i++){
        const dx=Math.max(0,Math.abs(i-31.05)-3.65),dz=Math.max(0,z+1.25-j);
        const k=4*((j+2)*w+i+2)+3;
        data[k]=Math.round(data[k]*(1-weight*Math.exp(-.047*(dx*dx+dz*dz))));
      }
    }
    function segment(x,z,angle,len){
      const dx=len*Math.cos(angle),dz=-len*Math.sin(angle);
      const left=Math.max(0,Math.floor(Math.min(x,x+dx)-6)),right=Math.min(w-1,Math.ceil(Math.max(x,x+dx)+6));
      const back=Math.max(0,Math.floor(Math.min(z,z+dz)-6)),front=Math.min(h-1,Math.ceil(Math.max(z,z+dz)+6));
      for(let j=back;j<=front;j++)for(let i=left;i<=right;i++){
        const t=THREE.MathUtils.clamp(((i-x)*dx+(j-z)*dz)/(len*len),0,1);
        const d2=(i-x-t*dx)**2+(j-z-t*dz)**2;
        const a=offset+4*(i+w*j)+3;
        const shade=.28*Math.exp(-d2*.60)+.13*Math.exp(-d2*.11);
        data[a]=Math.min(data[a],Math.round(staticContacts[a]*(1-shade)));
      }
    }
    for(const door of doors){
      if(door.floor!==f||door.sash||door.shoe||door.basket)continue;
      const x=door.leaf.position.x/unit+2,z=door.leaf.position.z/unit+2;
      const angle=door.leaf.rotation.y,len=door.width;
      segment(x,z,angle,len);
      if(door.panel)segment(x+len*Math.cos(angle),z-len*Math.sin(angle),angle+door.panel.rotation.y,len);
    }
  }
  dirtyContacts=0;
  lightAtlas.needsUpdate=true;
}
const nightAmount={value:0};
const indirectStrength={value:1};
const indirectTint={value:new THREE.Color('#ffe1be')};
const boardReflection={
  boardImage:{value:null},boardMatrix:{value:new THREE.Matrix4()},
  boardPlane:{value:new THREE.Vector2(-100,0)}
};
// Off-scene reflector shared between all wood slabs on the active level.
// Reproject the last capture while moving, then resolve the exact resting pose.
function floorCapture(){
  const plane=new THREE.Reflector(new THREE.PlaneGeometry(1,1),{
    textureWidth:256,textureHeight:256,clipBias:.0001,multisample:0
  });
  plane.rotation.x=-Math.PI/2;
  const target=plane.getRenderTarget();
  target.texture.generateMipmaps=true;
  target.texture.minFilter=THREE.LinearMipmapLinearFilter;
  const inverse=new THREE.Matrix4();
  let last=-Infinity,pending=false;
  return (now,moved,reset)=>{
    const state=boardReflection.boardPlane.value;
    const height=floor*rise;
    if(quality==='light'||camera.position.y<height+.12||pitch>camera.fov*Math.PI/360){
      state.set(-100,0);return false;
    }
    const force=height!==state.x||reset;
    pending=pending||moved||force;
    if(!pending||(!force&&moved&&now-last<(compactGPU?70:38)))return false;
    const size=quality==='high'?(compactGPU?384:640):(compactGPU?256:448);
    const w=Math.round(size*Math.min(1,camera.aspect)),h=Math.round(size/Math.max(1,camera.aspect));
    target.setSize(Math.max(64,w),Math.max(64,h));
    plane.position.y=height;
    plane.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    boardReflection.boardImage.value=null;
    state.set(-100,0);
    // This pass sees every caster and refreshes dirty shadows once for both views.
    plane.onBeforeRender(renderer,scene,camera);
    boardReflection.boardMatrix.value.multiplyMatrices(plane.material.uniforms.textureMatrix.value,inverse.copy(plane.matrixWorld).invert());
    boardReflection.boardImage.value=target.texture;
    state.set(height,Math.log2(size/256));
    pending=false;last=now;
    return true;
  };
}
function roomShading(mat, baseboard = false) {
  mat.onBeforeCompile=shader=>{
    filterSun(shader);
    if(mat.metalness>.5){
      // Suppress pinpoint glints from undersampled brushed normals.
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
        vec3 dnX=dFdx(normal),dnY=dFdy(normal);
        float variance=min(.055,.13*(dot(dnX,dnX)+dot(dnY,dnY)));
        roughnessFactor=sqrt(roughnessFactor*roughnessFactor+variance);
        #include <lights_physical_fragment>
      `);
    }
    if(mat.name==='flooring'){
      Object.assign(shader.uniforms,boardReflection);
      shader.fragmentShader='uniform sampler2D boardImage; uniform mat4 boardMatrix; uniform vec2 boardPlane;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float boardCoord=vHousePosition.x/.128125;
        float strip=floor(boardCoord);
        float footprint=max(.001,fwidth(boardCoord));
        float seam=(1.-smoothstep(.001,.005+.5*footprint,abs(fract(boardCoord+.5)-.5)))*min(1.,.009/footprint);
        float variation=fract(sin(101.37*strip+3.7)*327.37);
        roughnessFactor=clamp(roughnessFactor+(variation-.5)*.045+seam*.15,.25,.60);
      `).replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoatRoughness=clamp(material.clearcoatRoughness+.24*(roughnessFactor-.34),.17,.39);
        #endif
      `).replace('#include <opaque_fragment>',`
        // Soft room reflections on the sealed boards, without boosting diffuse sky.
        float edgeView=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        outgoingLight+=reflectedLight.indirectSpecular*(1.04+.54*edgeView);
        #if __VERSION__ >= 300
        if(abs(vHousePosition.y-boardPlane.x)<.005){
          vec4 projected=boardMatrix*vec4(vHousePosition,1.);
          vec2 st=projected.xy/max(.001,projected.w);
          vec2 border=min(st,1.-st);
          float coverage=smoothstep(.0,.048,min(border.x,border.y));
          // Keep grain modulation small enough to avoid a rippled surface.
          vec2 warp=(normal.xy-nonPerturbedNormal.xy)*.012;
          float lod=boardPlane.y+clamp(1.05+4.*(roughnessFactor-.34)+.18*projected.w,.9,3.1);
          vec3 room=textureLod(boardImage,clamp(st+warp,.0,1.),lod).rgb;
          float sheen=(.135+.26*pow(edgeView,3.))*(1.-.32*seam)*clamp(1.+(.34-roughnessFactor)*1.5,.58,1.18);
          outgoingLight=mix(outgoingLight,room,coverage*sheen);
        }
        #endif
        #include <opaque_fragment>
      `);
    }
    shader.uniforms.surfaceContrast={value:finishes[mat.name]?.contrast??1};
    shader.fragmentShader='uniform float surfaceContrast;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 untinted=diffuseColor.rgb*0.687;
      #include <map_fragment>
      diffuseColor.rgb=mix(untinted,diffuseColor.rgb,surfaceContrast);
    `);
    shader.uniforms.giField={value:giTexture};
    shader.uniforms.facadeProbes={value:facadeProbes};
    shader.uniforms.atlas={value:lightAtlas};
    shader.uniforms.houseBounce=indirectStrength;
    shader.uniforms.houseTint=indirectTint;
    shader.vertexShader='varying vec3 vHousePosition;\n'+shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvHousePosition=(modelMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader=`
varying vec3 vHousePosition;
uniform float houseBounce;
uniform vec3 houseTint;
uniform sampler2D atlas;
uniform sampler2D giField;
uniform vec4 facadeProbes[3];
vec3 sampleGI(vec3 p,vec3 n,float level){
  vec3 probe=p+n*0.21;
  vec2 plan=clamp(probe.xz/0.03832/vec2(146.,255.)*vec2(30.,52.),vec2(0.),vec2(30.,52.));
  vec2 pos=p.xz/.03832;
  float front=level<1.5?255.:191.;
  if(pos.y<=front){
    vec4 wall=level<.5?facadeProbes[0]:level<1.5?facadeProbes[1]:facadeProbes[2];
    float roomX=pos.x<wall.x?min(plan.x,wall.z):max(plan.x,wall.w);
    plan.x=mix(plan.x,roomX,smoothstep(wall.y,wall.y+5.,pos.y));
  }
  float y=clamp((probe.y-level*2.7)*12./2.43-0.5,0.,11.);
  vec2 uv=(plan+vec2(0.5,0.5+(floor(y)+12.*clamp(level,0.,2.))*53.))/vec2(31.,1908.);
  vec4 field=mix(texture2D(giField,uv),texture2D(giField,uv+vec2(0.,1./36.)),fract(y));
  // Normalize only over valid air samples. Do not fade to black inside walls.
  return field.rgb/max(0.08,field.a);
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
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`
vec2 planPos=vHousePosition.xz/0.03832;
float level=max(0.,floor((vHousePosition.y+0.002)/2.7));
float h=mod(max(0.,vHousePosition.y+0.002),2.7);
vec2 lookup=clamp(planPos+2.5,vec2(0.5),vec2(150.5,261.5));
lookup.y+=clamp(level,0.0,2.0)*262.0;
vec4 sampleLight=texture2D(atlas,lookup/vec2(151.0,786.0));
// Use the geometric normal for probe placement, not the fine wallpaper grain.
vec3 worldN=normalize(cross(dFdx(vHousePosition),dFdy(vHousePosition)));
vec3 faceAxis=abs(worldN);
float contact=dot(sampleLight.gb,vec2(1.0)-faceAxis.xz);
// One continuous contact falloff, without voxel occlusion a second time.
float ao=exp(-contact*0.26);
if(faceAxis.y>.95) {
  vec2 closeWall=pow(sampleLight.gb,vec2(4.));
  ao*=1.-.155*max(closeWall.x,closeWall.y);
}
if(h<0.01&&faceAxis.y>.95) ao*=sampleLight.a;
float edgeY=min(h,abs(2.43-h));
ao*=1.0-0.29*exp(-edgeY*10.0)*(1.0-faceAxis.y);
if(h<0.01 && level==0.0){
  vec2 cupboard=max(abs(planPos-vec2(36.,71.))-vec2(33.,7.),0.);
  vec2 island=max(abs(planPos-vec2(33.,122.))-vec2(32.,10.),0.);
  float dist=min(length(cupboard),length(island));
  ao*=1.0-0.63*exp(-dist*0.52)-0.19*exp(-dist*0.14);
}
float sky=sampleLight.r;
// Orient the diffuse sky term toward brighter window regions.
vec2 offset=worldN.xz*4.;
float facing=texture2D(atlas,(lookup+offset)/vec2(151.,786.)).r;
float daylightGain=houseBounce*max(0.,sky+clamp((facing-sky)*1.35,-.12,.14));
vec3 indirect=mix(houseTint,vec3(0.93,0.97,1.0),smoothstep(0.0,1.8,h));
vec3 giBounce=sampleGI(vHousePosition,worldN,level);
// Feed irradiance to the material BRDF. The sun, metal reflections and
// clearcoat keep their own directional response, independent of ambient AO.
irradiance*=${skyTransfer[0]?"0.445":"0.53"}+sky*0.54;
irradiance+=PI*(indirect*(0.018+daylightGain*0.39)+houseTint*0.047*exp(-h*1.25)+giBounce*0.73);
#include <lights_fragment_end>
reflectedLight.indirectDiffuse*=ao;
reflectedLight.indirectSpecular*=mix(ao,1.0,0.42);
`);
  };
  mat.customProgramCacheKey=()=>baseboard?'house-plaster':mat.name==='flooring'?'house-floor':mat.metalness>.5?'house-metal':'house-bounce';
}

const weave=grain([128,128,128],32,true);
weave.colorSpace=THREE.NoColorSpace;
const mats = {
  wall:finish('wallpaper',{side:THREE.DoubleSide}),ceiling:finish('ceiling',{side:THREE.DoubleSide}),
  trim:finish('rail'),frame:finish('sash'),wood:finish('flooring'),
  tile:finish('wetFloor'),entry:finish('entryTile'),outside:finish('balcony'),
  tatami:tatamiFinish(),
  exterior:material('#e2ded5'),roof:material('#434b50'),
  white:finish('sheet'),cabinet:finish('greyPanel'),fabric:material('#99928a'),
  pane:finish('glazing'),frost:finish('obscure'),
  shoji:finish('screen',{opacity:.985,emissive:'#c7b99f',emissiveIntensity:.57,bumpMap:weave,bumpScale:.0006})
};
shadeJoinery(mats.shoji,true);
mats.frost.userData.wired=true;
mats.frost.opacity=.985;
const satinGlass=finish('obscure',{opacity:.83,roughness:.48});
satinGlass.userData.diffuser=true;
const doorSatin=finish('obscure',{opacity:.82,roughness:.29,color:'#c6d1ca'});
doorSatin.userData.diffuser=doorSatin.userData.lites=true;
const paneThickness=.006/unit;
// The wall union is closed. Only its far side should supply shadow depth.
mats.wall.shadowSide=THREE.BackSide;

// Micro-bevels catch highlights along timber, metal and worktop edges.
function easedBox(w,h,d,r) {
  const geo=new THREE.BoxGeometry(w,h,d,3,3,3);
  const {position,normal,uv}=geo.attributes;
  const dims=[w,h,d];
  const v=new THREE.Vector3(),n=new THREE.Vector3();
  for(let i=0;i<position.count;i++){
    v.fromBufferAttribute(position,i);
    const face=Math.floor(i/16);
    for(let k=0;k<3;k++){
      const half=dims[k]/2,sign=Math.sign(v.getComponent(k));
      v.setComponent(k,sign*(Math.abs(v.getComponent(k))>half*0.8?half:half-r));
      n.setComponent(k,sign*Math.max(0,Math.abs(v.getComponent(k))-half+r));
    }
    n.normalize();
    v.addScaledVector(n,r*(1-1/Math.max(Math.abs(n.x),Math.abs(n.y),Math.abs(n.z))));
    position.setXYZ(i,v.x,v.y,v.z);
    normal.setXYZ(i,n.x,n.y,n.z);
    const u=face<2?v.z/d:v.x/w;
    const t=face===2||face===3?v.z/d:v.y/h;
    uv.setXY(i,0.5+u*(face===0||face===5?-1:1),0.5+t*(face===2?-1:1));
  }
  return geo;
}

function box(x1, z1, x2, z2, y1, y2, mat, casts = true) {
  if (x2 <= x1 || z2 <= z1 || y2 <= y1) return;
  if(mat===mats.wall){
    const f=Math.floor((y1+0.001)/rise);
    giVolumes[f].push([x1*unit,y1,z1*unit,x2*unit,y2,z2*unit]);
    return;
  }
  const width = (x2-x1)*unit;
  const depth = (z2-z1)*unit;
  const bevel=mat.userData.bevel;
  const geo=bevel?easedBox(width,y2-y1,depth,Math.min(bevel,width*0.22,depth*0.22,(y2-y1)*0.22)):
    new THREE.BoxGeometry(width,y2-y1,depth);
  if (mat.map) {
    const uv = geo.attributes.uv;
    const repeats = [[depth,y2-y1],[depth,y2-y1],[width,depth],[width,depth],[width,y2-y1],[width,y2-y1]];
    for (let face=0;face<6;face++) {
      const [u,v]=repeats[face];
      const proportions=mat.userData.size||[.44,.44];
      const count=uv.count/6;
      for (let i=face*count;i<(face+1)*count;i++) {
        const floorFinish=(face===2&&Math.abs(y2-y1-0.19)<0.0001)||(face===3&&mat===mats.ceiling);
        const continuous=mat.name==='counter'||mat.name==='greyPanel';
        const offsetU=continuous?(face<2?z1:x1)*unit:floorFinish?x1*unit:0;
        const offsetV=continuous&&face!==2&&face!==3?y1:(floorFinish||continuous)?-z2*unit:0;
        const a=uv.getX(i)*u+offsetU,b=uv.getY(i)*v+offsetV;
        if(mat.name==='stair') uv.setXY(i,-b/proportions[0],a/proportions[1]);
        else uv.setXY(i,a/proportions[0],b/proportions[1]);
      }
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

// Fine kumiko sit on the inside face of the paper. The two west
// windows have a transom above a continuous head rail in listing photo 11.
function shojiFrame(dir,line,a,b,low,high){
  const transom=dir==='v',mid=(a+b)/2,top=high-(transom ? .285 : 0);
  const wood=mats.trim;
  const rail=(x,z,y,h,d=1.1,t=1.5)=>wallSpan(dir,line+d,x,z,y,y+h,wood,t);
  for(const u of [a+.38,b-.38,mid])rail(u-.38,u+.38,low,high-low,1.05,2.55);
  for(const y of [low,top-.048])rail(a+.76,b-.76,y,.048,1.05,2.55);
  for(const [l,r] of [[a+.76,mid-.38],[mid+.38,b-.76]]){
    const cols=transom?5:3;
    for(let i=1;i<cols;i++){
      const x=l+(r-l)*i/cols;
      rail(x-.14,x+.14,low+.048,top-low-.096,.43,.52);
      if(transom)rail(x-.14,x+.14,top+.058,high-top-.10,.43,.52);
    }
    for(let k=1;k<3;k++)rail(l,r,low+(top-low)*k/3-.006,.012,.46,.59);
  }
  if(transom){
    rail(a,b,high-.042,.042);
    rail(a,b,top,.058,1.26,2.4);
  }
  rail(a-.65,b+.65,low-.027,.029,1.5,2.6);
}
function glazing(f,dir,fixed,a,b,sill,head,kind) {
  const base = f*rise;
  const pane = wallSpan(dir,fixed,a,b,base+sill,base+head,mats[kind === 'clear' ? 'pane' : kind],kind==='shoji' ? .28 : paneThickness);
  if (pane) pane.castShadow = false;
  if(kind==='shoji'){
    pane.castShadow=true;
    shojiFrame(dir,fixed,a,b,base+sill,base+head);
    return;
  }
  const bathWindow=f===0&&dir==='h'&&fixed===0&&a===5;
  const mat = bathWindow ? mats.white : mats.frame;
  wallSpan(dir,fixed,a-.16,b+.16,base+sill-.012,base+sill+.039,mat,2.55);
  wallSpan(dir,fixed,a-.16,b+.16,base+head-.036,base+head+.012,mat,2.55);
  // Recessed inner stop and projecting sill.
  const inward=fixed===0?1:-1;
  const edge=fixed+inward*1.78;
  const lining=mats.white;
  if(sill>0.15) wallSpan(dir,edge,a-0.8,b+0.8,base+sill-0.032,base+sill+0.001,lining,1.72);
  for(const t of [a,b]) wallSpan(dir,edge,t-0.37,t+0.37,base+sill,base+head,lining,0.65);
  wallSpan(dir,edge,a-0.37,b+0.37,base+head,base+head+0.024,lining,0.65);
  const mid=(a+b)/2;
  for(const x of [a,b-.73])wallSpan(dir,fixed,x,x+.73,base+sill+.039,base+head-.036,mat,2.55);
  if(b-a>=14){
    for(const side of [-1,1]){
      const u=mid+.16*side;
      wallSpan(dir,fixed+side*.45,u-.28,u+.28,base+sill+.039,base+head-.036,mat,.78);
    }
  }
  if(kind==='clear'&&sill<.12&&f===0){
    wallSpan(dir,fixed,a+.73,b-.73,base+.72,base+.749,mat,1.06);
    if(dir==='h')wallSpan(dir,fixed,a+.73,b-.73,base+1.70,base+1.76,mat,1.20);
  }
}

const balconySliders=[];
const shojiHead=rise+washitsuHead;
for(const [a,b] of [[1.5,7],[45,76],[106,107.7]])
  wallSpan('v',1.97,a,b,shojiHead,shojiHead+.058,mats.trim,.94);
wallSpan('h',1.97,2.44,46,shojiHead,shojiHead+.058,mats.trim,.94);
wallSpan('h',1.97,65,70.5,shojiHead,shojiHead+.058,mats.trim,.94);
function addBalconySash(f,fixed,a,b,sill,head) {
  const center=(a+b)/2;
  const base=f*rise;
  const z=fixed-.5,lo=base+sill+.031,hi=base+head-.032;
  wallSpan('h',fixed,a,b,base+sill-.014,lo,mats.frame,2.4);
  wallSpan('h',fixed,a,b,hi,base+head+.012,mats.frame,2.4);
  for(const edge of [a,b-.68])wallSpan('h',fixed,edge,edge+.68,lo,hi,mats.frame,2.4);
  const fixedStart=f===2?center:a,fixedEnd=f===2?b:center;
  const pane=wallSpan('h',z,fixedStart,fixedEnd,lo,hi,mats.pane,paneThickness);
  pane.castShadow=false;
  const stiles=f===2?[center,(fixedStart+fixedEnd)/2]:[center];
  for(const c of stiles)wallSpan('h',z,c-.31,c+.31,lo,hi,mats.frame,.85);
  const l=f===2?fixedStart:fixedStart+.68,r=f===2?fixedEnd-.68:fixedEnd;
  wallSpan('h',z,l,r,base+.73,base+.758,mats.frame,.81);
  for(const h of [lo,hi-.013])wallSpan('h',z,l,r,h,h+.013,mats.frame,.84);
  balconySliders.push({f,fixed,pane,a:f===2?a:center,b:f===2?center:b,side:f===2?1:-1,sill,head});
}

// Union the wall volumes on their exact breakpoints. Emit only boundary faces,
// including jambs and lintels. Corners share vertices at identical coordinates.
function plasterShell(wallVolumes,f){
  const axes=[0,1,2].map(i=>Array.from(new Set(wallVolumes.flatMap(v=>[v[i],v[i+3]]))).sort((a,b)=>a-b));
  const [nx,ny,nz]=axes.map(a=>a.length);
  const step=[1,nx,nx*ny], cells=new Uint8Array(nx*ny*nz);
  for(const v of wallVolumes){
    const [a,b,c,d,e,f]=v.map((n,i)=>axes[i%3].indexOf(n));
    for(let z=c;z<f;z++) for(let y=b;y<e;y++) cells.fill(1,a+nx*(y+ny*z),d+nx*(y+ny*z));
  }
  const {pos,uv,index}=wallRectangles(axes,cells,step);
  addProfiles(pos,index,f);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,mats.wall);
  mesh.receiveShadow=mesh.castShadow=true;
  scene.add(mesh);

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
    if(b<=a||top<=bottom) return;
    // Carry a run through a perpendicular joint, never into a free doorway.
    const joint=t=>house.walls[f].some(([x,z,u,v])=>horizontal
      ? x===u&&x===t&&z<=fixed&&fixed<=v
      : z===v&&z===t&&x<=fixed&&fixed<=u);
    if(a===start&&joint(a)) a-=1.5;
    if(b===end&&joint(b)) b+=1.5;
    const l=(fixed-1.5)*unit,r=(fixed+1.5)*unit;
    giVolumes[f].push(horizontal?[a*unit,base+bottom,l,b*unit,base+top,r]
                               :[l,base+bottom,a*unit,r,base+top,b*unit]);
    if (exterior) {
      const sign = fixed === 0 ? -1 : 1;
      wallSpan(dir,fixed+sign*1.55,a,b,base+bottom,base+top,mats.exterior,0.4);
    }
  };
  // The continuous hall wall meets the inclined stair cheek at the landing.
  // Keep its full footprint for collision and the fallback plan, but leave
  // the space above the handrail open.
  if(f===0&&dir==='v'&&fixed===121&&end===flights[0][0]){
    fill(start,flights[0][1],0,ceiling);
    wallHit(f,dir,fixed,start,end);
    return;
  }
  // Guard the open stairwell on three sides, keeping the view down to the hall.
  if(f===1&&((dir==='v'&&start===85&&end===135)||(dir==='h'&&fixed===135))){
    const a=dir==='h'?start-1.725:start+1.725,b=dir==='h'?end+1.725:end-1.725;
    fill(start,end,-0.27,1.02);
    wallSpan(dir,fixed,a,b,base+1.02,base+1.065,mats.trim,3.45);
    wallHit(f,dir,fixed,start,end);
    return;
  }
  const windows = house.windows[f].filter(w => w[0]===dir && w[1]===fixed && w[2]>=start && w[3]<=end);
  let cursor = start;
  const portals=[];
  for (const [, ,a,b,sill,head,kind] of windows) {
    fill(cursor,a,0,rise);
    fill(a,b,0,sill);
    fill(a,b,head,rise);
    const sliding=dir==='h'&&((f===1&&fixed===255&&kind==='clear'&&sill<.12)||(f===2&&fixed===191&&a===27));
    if (sliding) {
      addBalconySash(f,fixed,a,b,sill,head);
      portals.push(f===2?[a,(a+b)/2]:[(a+b)/2,b]);
    } else glazing(f,dir,fixed,a,b,sill,head,kind);
    cursor = b;
  }
  fill(cursor,end,0,exterior ? rise : ceiling);
  let solidStart=start;
  for(const [left,right] of portals){
    wallHit(f,dir,fixed,solidStart,left);
    solidStart=right;
  }
  wallHit(f,dir,fixed,solidStart,end);
}

// Fine exterior render and shallow siding joints, locked to world space
// across the strips above and below each window.
mats.exterior.normalMap=surfaces.wall.normal;
mats.exterior.normalScale.setScalar(.22);
mats.exterior.customProgramCacheKey=()=>'street-cladding';
mats.exterior.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 facadePos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    facadePos=(modelMatrix*vec4(transformed,1.)).xyz;
  `);
  shader.fragmentShader='varying vec3 facadePos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float course=facadePos.y/.15;
    float pixel=max(fwidth(course),.001);
    float seam=(1.-smoothstep(.003,.013+pixel*.5,abs(fract(course+.5)-.5)))*min(1.,.025/pixel);
    diffuseColor.rgb*=1.-.30*seam;
  `);
};
const balconyCap=finish('sash',{color:'#403b37',roughness:.26,clearcoat:.25});
balconyCap.userData.bevel=.012;
const balconyGlass=finish('obscure',{opacity:.97,roughness:.66,color:'#e5e6e2'});
balconyGlass.userData.diffuser=true;
for (let f=0;f<3;f++) {
  const base = f*rise;
  for (const [finish,x1,z1,x2,z2] of house.floors[f]) {
    if(f===0&&finish==='outside')continue;
    const doma=f===0&&finish==='tile'&&z1===221;
    const top=doma?entryLevel.inside-.008:base;
    const slab=box(x1,z1,x2,z2,top-.19,top,doma?mats.frame:mats[finish]);
    slab.userData.targetFloor=f;
    floorTargets.push(slab);
    if(f===0&&x1===96&&z1===62){
      box(96,62,121,85,ceiling,rise-0.19,mats.ceiling);
    } else if(f===1&&x1===96&&z1===60){
      // Cut back the landing ceiling to the actual third floor opening.
      box(96,60,121,85,base+ceiling,base+ceiling+.08,mats.ceiling);
      box(121,60,146,77,base+ceiling,base+ceiling+.08,mats.ceiling);
    } else if (finish!=='outside' && !(f===0&&x1===121&&z1===86)) {
      box(x1,z1,x2,z2,base+ceiling,base+ceiling+0.08,mats.ceiling);
    }
  }
  for (const segment of house.walls[f]) addWall(f,segment);

  if (f>0) {
    const front = f===1 ? 255 : 191;
    const end = f===1 ? 278 : 255;
    for (const [dir,fixed,a,b] of [['v',0,front,end],['v',146,front,end],['h',end,0,146]]) {
      // Frosted infill set back from a continuous dark aluminum cap.
      const count=Math.ceil((b-a)/31);
      const spacing=(b-a)/count;
      wallSpan(dir,fixed,a,b,base,base+0.105,mats.outside,2.6);
      wallSpan(dir,fixed,a,b,base+0.10,base+0.138,mats.frame,1.55);
      wallSpan(dir,fixed,a,b,base+0.887,base+0.922,mats.frame,1.55);
      wallSpan(dir,fixed,a,b,base+1.039,base+1.056,mats.frame,1.54);
      wallSpan(dir,fixed,a,b,base+1.055,base+1.092,balconyCap,2.12);
      wallSpan(dir,fixed,a,b,base+.919,base+.932,balconyCap,1.72);
      for(let i=0;i<count;i++){
        const u=a+i*spacing,v=u+spacing;
        wallSpan(dir,fixed,u+0.35,v-0.35,base+0.13,base+0.9,balconyGlass,.18).castShadow=false;
        if(i||dir==='v') wallSpan(dir,fixed,u-0.53,u+0.53,base+0.05,base+1.06,mats.frame,1.72);
      }
      if(dir==='v') wallSpan(dir,fixed,b-0.54,b+0.54,base+0.05,base+1.06,mats.frame,1.72);
      wallHit(f,dir,fixed,a,b);
    }
  }
}

const treadFinish=finish('stair');
treadFinish.userData.bevel=0.004;
// Ceilings continue above the void and top landing independently of the floor cutouts.
box(96,85,121,135,rise+ceiling,2*rise-0.19,mats.ceiling);
box(121,77,146,130,2*rise+ceiling,2*rise+ceiling+0.08,mats.ceiling);
// This guard descends into the slab but belongs to the second-floor shell.
giVolumes[1].push([94.5*unit,rise-.27,83.5*unit,122.5*unit,rise+1.02,86.5*unit]);
wallSpan('h',85,94.275,122.725,rise+1.02,rise+1.065,mats.trim,3.45);
wallHit(1,'h',85,96,121);
box(1.5,109,21,129.5,rise,rise+.085,mats.wood);
box(1.5,107.7,21,109,rise,rise+.085,mats.trim);
// Recessed tokonoma, raised deck, transom cupboard and contrasting post.
box(1.5,107.25,20.5,129.4,shojiHead,shojiHead+.058,mats.trim);
box(1.5,107.7,22,129.5,rise+2.31,rise+ceiling,mats.wall);
box(1.5,107.7,21,129.4,rise+2.27,rise+2.31,mats.trim);
box(1.5,107.7,2.5,129.3,rise+.085,rise+2.27,mats.trim);
box(20.5,107.35,23.55,109,rise,rise+2.31,mats.trim);
box(2.5,108.24,12,109.05,shojiHead+.058,rise+2.27,mats.white);
box(2.5,107.98,12,108.24,shojiHead+.058,shojiHead+.074,mats.trim);
box(11.65,107.98,12,108.24,shojiHead+.074,rise+2.27,mats.trim);
box(2.5,128.1,20.5,129.5,rise+.085,rise+2.27,mats.white);
box(2.5,128,20.5,128.1,rise+.085,rise+.122,mats.trim);
box(2.5,127.9,20.5,128,shojiHead+.058,rise+2.27,finish('walnut'));
box(10.13,108.09,10.67,108.25,rise+2.15,rise+2.174,mats.trim);
// Set both lintels on the same room-side plane as their adjacent walls.
box(22,107.7,70.5,109,rise+2.032,rise+ceiling,mats.wall);
box(70.5,4,72,34,rise+2.032,rise+ceiling,mats.wall);
box(70.5,107.7,72,109,rise,rise+ceiling,mats.wall);
box(22,107.29,70.5,107.7,rise+2.27,rise+2.31,mats.trim);
box(1.5,107.29,22,107.7,rise+2.27,rise+2.31,mats.trim);
for(const [a,b] of [[2.25,4],[34,66],[93,107.7]])
  box(69.95,a,70.5,b,shojiHead,shojiHead+.058,mats.trim);
box(1.5,1.5,2.18,2.18,rise,rise+ceiling,mats.trim);
box(69.76,1.5,70.5,2.25,rise,rise+ceiling,mats.trim);
box(69.74,106.9,70.5,107.7,rise,rise+ceiling,mats.trim);
box(23.55,107.25,69.74,108.18,shojiHead,shojiHead+.058,mats.trim);
box(69.95,4,71.4,34,shojiHead,shojiHead+.058,mats.trim);
box(70,4,72.1,5.12,rise,shojiHead,mats.trim);
box(70,32.88,72.1,34,rise,shojiHead,mats.trim);
collisions[1].push([0,109,22,131]);
const stairTrim=finish('rail');
const stairRiser=finish('stair');
const stepWood=finish('stair');
stepWood.userData.bevel=.004;
stairLight(stepWood,false);
stairLight(stairRiser,true);

function stairBeam(x,a,b,width,depth,mat) {
  const start=new THREE.Vector3(x*unit,a[0],a[1]*unit);
  const end=new THREE.Vector3(x*unit,b[0],b[1]*unit);
  const direction=end.clone().sub(start);
  const beam=new THREE.Mesh(easedBox(width,depth,direction.length(),depth*0.24),mat);
  beam.position.copy(start).lerp(end,0.5);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),direction.normalize());
  beam.castShadow=true;
  beam.receiveShadow=true;
  scene.add(beam);
}

function stairSide(x1,x2,points,mat) {
  const shape=new THREE.Shape();
  points.forEach(([z,y],i)=>i?shape.lineTo(z*unit,y):shape.moveTo(z*unit,y));
  shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:(x2-x1)*unit,bevelEnabled:false});
  // Shape x is the staircase run; extrusion depth is the width across the stair.
  geo.rotateY(-Math.PI/2);
  const mesh=new THREE.Mesh(geo,mat);
  mesh.position.x=x2*unit;
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  scene.add(mesh);
}

for (let f=0;f<flights.length;f++) {
  const [start,end] = flights[f];
  const base=f*rise;
  const steps=13;
  const stepZ=(start-end)/steps;
  const stepY=rise/steps;
  const stepSurface=z=>base+(start-z)/(start-end)*rise;

  for (let i=0;i<steps;i++) {
    const near=start-stepZ*i;
    const far=near-stepZ;
    const top=base+(i+1)*stepY;
    const tread=box(122,i===steps-1?end:far-.26,145,near+0.17,top-0.036,top,stepWood);
    stairSurface(tread,i+f*steps,false);
    tread.userData.flight=f;
    stairTargets.push(tread);
    const riser=box(122.04,near-0.53,144.96,near-0.16,top-stepY-0.015,top-0.036,stairRiser);
    stairSurface(riser,i+f*steps+7,true);
    riser.userData.flight=f;
    stairTargets.push(riser);
  }
  const low=[base+.868,start-.98];
  const high=[stepSurface(end+8)+0.87,end+8];
  if (f===0) {
    // Match the hall face at x=119.5 and carry the plinth to the first riser.
    const edge=start-10.25;
    const railY=z=>THREE.MathUtils.lerp(low[0],high[0],(low[1]-z)/(low[1]-high[1]));
    const baseY=z=>base+THREE.MathUtils.lerp(.15,2.61,(start-.6-z)/(start-.6-end-1));
    stairSide(119.5,122.1,[[end,base],[start,base],[start,railY(start)-.02],
      [edge,railY(edge)-.02],[edge,baseY(edge)],[end,baseY(end)]],mats.wall);
    stairSide(122,145.4,[[start-1,base+0.023],[end,base+2.62],
                         [end,base+2.44],[start-1,base]],mats.ceiling);
    stairBeam(120.85,[baseY(edge),edge],[base+2.61,end+1],.102,.066,stairTrim);
    stairBeam(120.85,[railY(start-.34),start-.34],high,.101,.061,stairTrim);
    // The photo shows a short solid white return below the start of the
    // narrow balusters. Continue the inclined cap over its leading edge.
    const endOak=finish('paleOak');
    box(119.38,start-.98,122.13,start+.28,base,base+.846,endOak);

    for(let n=0;n<12;n++){
      const z=edge-.25-n*2.72;
      box(120.52,z-.29,121.18,z+.29,baseY(z),railY(z),stairTrim);
    }

  } else {
    stairSide(122,145.4,[[start-1,base+0.025],[end,base+2.61],
                         [end,base+2.44],[start-1,base]],mats.ceiling);
  }
  // Close the stepped edge over the diagonal soffit.
  const edgeProfile=[[start,base]];
  for(let i=0;i<steps;i++){
    const y=base+(i+1)*stepY;
    edgeProfile.push([start-i*stepZ,y],[start-(i+1)*stepZ,y]);
  }
  edgeProfile.push([end,base+2.44],[start-1,base]);
  stairSide(121.78,122.06,edgeProfile,mats.ceiling);
  if(f===1){
    const a=start-21,b=end+1;
    const railTop=z=>stepSurface(z)+0.86;
    stairBeam(121.65,[stepSurface(a),a],[stepSurface(b),b],0.061,0.07,stairTrim);
    stairBeam(121.65,[railTop(a),a],[railTop(b),b],0.062,0.057,stairTrim);
    for(let i=0;i<=13;i++){
      const z=a+(b-a)*i/13;
      box(121.28,z-0.29,122.02,z+0.29,stepSurface(z),railTop(z),stairTrim);
    }
  }
  wallHandrail(base,start,end);
}

// Fittings and finishes observed in the listing photos.
box(0,0,146,191,3*rise,3*rise+0.15,mats.roof);
const cabinetStone=mats.cabinet;
cabinetStone.color.multiplyScalar(1.36);
const worktop=finish('counter');
const hood=finish('hood');
worktop.userData.bevel=0.0015;
hood.userData.bevel=0.002;
box(1.2,113,64.5,131,0,0.038,mats.trim);
box(3.4,64,68.6,77,0,0.038,mats.trim);
box(1,112,25.15,132,.038,.66,cabinetStone);
box(36.95,112,65,132,.038,.66,cabinetStone);
for(const [a,b,c,d] of [[1,112,34,132],[58,112,65,132],[34,112,58,114],[34,129,58,132]])
  box(a,b,c,d,0.66,0.86,cabinetStone);
box(25,130.8,68,133.2,0.012,1.095,mats.wall);
box(24.75,130.2,68.3,134.22,1.095,1.138,treadFinish);
collisions[0].push([1,111.4,66.5,132],[25,130.8,68,133.2],[3,63,69,79]);
box(4,114,26,129,0.905,0.925,mats.frame);
// Separate recessed carcass, drawer fronts and two frosted inset doors.
const pantryFront=finish('greyPanel',{color:'#b9b7b2'});
pantryFront.userData.bevel=.0016;
const pantryEdge=finish('aluminum');
const pantryGlass=finish('obscure',{color:'#dadbd6',opacity:.87,roughness:.43});
box(3,64,69,77.36,.038,.83,mats.frame);
for(const [a,b] of [[3,24],[24,45],[45,69]]){
  for(const [y,top] of [[.047,.402],[.43,.617],[.645,.824]]){
    box(a+.064,77.36,b-.064,78.02,y,top,pantryFront);
    box(a+.07,78.02,b-.07,78.53,top-.012,top,pantryEdge,false);
    box(a+.07,78.04,b-.07,78.2,top-.029,top-.012,cabinetStone,false);
  }
}
box(2.5,63.8,69.7,79,0.83,0.873,worktop);
box(3,64,69,75.6,1.86,2.41,cabinetStone);
for(let i=0;i<4;i++){
  const x=3+i*16.5;
  box(x+.045,75.6,x+16.455,76.12,1.865,2.4,pantryFront);
}
box(3,75.65,69,76.21,1.846,1.864,pantryEdge);
box(3,64,4,76,.873,1.86,pantryFront);
box(4,64,68.9,64.45,.873,1.86,mats.white);
box(4,64.5,36,75,1.34,1.363,mats.white);
box(36,64.45,36.55,75.5,.873,1.86,mats.white);
for(const [x,z] of [[4,75.48],[19.8,76.12]]){
  box(x,z,x+16.2,z+.24,.895,1.84,pantryGlass,false);
  for(const u of [x,x+15.84])box(u,z-.11,u+.36,z+.4,.884,1.848,pantryEdge);
  for(const y of [.884,1.829])box(x+.36,z-.11,x+15.84,z+.4,y,y+.019,pantryEdge);
}
box(3,111,30,128,1.61,1.74,hood);
box(7,111.4,25,120,1.74,2.415,hood);
box(3.2,110.94,29.8,111,1.613,1.628,pantryEdge);
box(4.4,112,28.6,127,1.597,1.61,mats.frame);
box(5,112.7,28,126.3,1.593,1.601,hood);
for(let i=0;i<5;i++)box(5+i*1.3,110.88,5.87+i*1.3,111,1.65,1.664,mats.frame,false);
const ceilingLight=material('#f8f7f0',{emissive:'#fff9e8',emissiveIntensity:1.45});
const lampPoints=[[0,48,165],[0,105,221],[0,48,88],[0,26,227],[0,108,24],[0,71,36],
    [1,36,58],[1,35,206],[1,108,218],[1,131,26],[1,91,68],[2,50,31],[2,49,141],[2,122,163],[2,109,91]];
for(const [f,x,z] of lampPoints){
  const y=f*rise+ceiling;
  spindle(scene,mats.white,x*unit,y-.011,z*unit,.053,.022);
  spindle(scene,mats.frame,x*unit,y-.023,z*unit,.029,.003);
  spindle(scene,mats.white,x*unit,y-.043,z*unit,.026,.038);
  spindle(scene,pantryEdge,x*unit,y-.065,z*unit,.018,.009);
  oval(x,z,y-.094,.032,.038,.032,ceilingLight);
}
const shoeOak=finish('paleOak');
shoeOak.userData.bevel=0.002;
const walnut=finish('walnut');
const closetBack=material('#faf8f1',{emissive:'#fff6e1',emissiveIntensity:.16});
const storageOak=finish('paleOak',{color:'#caa785',roughness:.59});
const wardrobeRear=closetBack.clone();
shadeJoinery(wardrobeRear,false);
const fusumaPaper=finish('sheet',{color:'#f3efe6',clearcoat:0,roughness:.92,bumpMap:weave,bumpScale:.00032});
const porcelain=finish('ceramic');
const metal=finish('chrome');
metal.userData.bevel=0.003;
kitchenSink();
// Recessed grill, paired push controls, vent slots and bent pan supports.
const rangeParts=new THREE.Group();
scene.add(rangeParts);
rangeParts.position.set(15*unit,0,112*unit);
function appliancePlate(x,y,z,w,h,d,mat,bevel=.002){
  return fitting(rangeParts,easedBox(w,h,d,bevel),mat,x,y,z);
}
const stoveGlass=material('#282a2c',{roughness:.16,envMapIntensity:.56});
appliancePlate(0,.757,-.019,.766,.204,.024,hood);
appliancePlate(0,.748,-.035,.374,.149,.018,mats.frame);
appliancePlate(0,.758,-.046,.333,.088,.007,stoveGlass,.001);
appliancePlate(0,.693,-.056,.36,.026,.045,metal);
for(const side of [-1,1]){
  appliancePlate(side*.281,.752,-.036,.168,.131,.013,metal);
  for(const offset of [-.039,.039]){
    const x=side*.281+offset;
    appliancePlate(x,.75,-.055,.071,.053,.031,hood,.005);
    appliancePlate(x,.813,-.049,.065,.005,.008,mats.frame,.001);
    appliancePlate(x,.814,-.055,.014,.009,.011,metal,.001);
  }
}
appliancePlate(0,.929,.621,.695,.009,.041,hood,.001);
for(let i=-20;i<=20;i++) appliancePlate(i*.016,.934,.621,.007,.003,.033,mats.frame,.0005);
for(const [x,z,r] of [[-.218,.217,.106],[.218,.217,.106],[0,.446,.087]]){
  fitting(rangeParts,new THREE.TorusGeometry(r,.005,8,40),mats.frame,x,.933,z).rotation.x=Math.PI/2;
  spindle(rangeParts,metal,x,.937,z,r*.61,.022);
  spindle(rangeParts,mats.frame,x,.952,z,r*.48,.012);
  spindle(rangeParts,hood,x,.961,z,r*.37,.007);
  for(let n=0;n<6;n++){
    const theta=n*Math.PI/3;
    const path=[[.94,.934],[1.24,.936],[1.18,.95],[.9,.967],[.52,.967]]
      .map(([d,h])=>[x+Math.cos(theta)*d*r,h,z+Math.sin(theta)*d*r]);
    bentTube(rangeParts,mats.frame,path,.0042);
  }
}
combineFittings(rangeParts);
// Switch plate, monitor and room control on the LDK side of the partition.
const controlsCase=finish('sheet');
controlsCase.userData.bevel=.0035;
for(const [x,w,h] of [[72.1,1.9,.125],[76.3,3.6,.184],[86.5,2.9,.127]]){
  box(x-w/2,133.51,x+w/2,134.04,1.25-h/2,1.25+h/2,controlsCase);
  if(w>2){
    box(x-w*.37,134.04,x+w*.37,134.13,1.25,1.25+h*.37,stoveGlass);
    box(x-w*.30,134.13,x+w*.30,134.15,1.255,1.25+h*.33,hood);
    for(let n=0;n<3;n++) box(x-.69+n*.45,134.15,x-.65+n*.45,134.19,1.263,1.28,mats.frame);
    for(let i=-1;i<2;i++) box(x+i*.68-.25,134.04,x+i*.68+.25,134.16,1.214,1.235,controlsCase);
  }else box(x-.68,134.04,x+.68,134.15,1.217,1.284,porcelain);
}
const bathWhite=finish('sheet');
const bathAccent=finish('bathPanel');
const bathAluminum=finish('aluminum');
const bathGlass=finish('acrylic',{opacity:.90});
bathGlass.userData.diffuser=true;
function planarMirror(name,x,y,z,width,height,angle=0) {
  const compact=window.matchMedia('(max-width: 660px)').matches;
  const mirror=new THREE.Reflector(new THREE.PlaneGeometry(width*unit,height),{
    color:0xbdbebe,clipBias:0.002,textureWidth:compact?512:896,textureHeight:compact?384:640,multisample:0
  });
  mirror.name=name;
  mirror.position.set(x*unit,y,z*unit);
  mirror.rotation.y=angle;
  const drawReflection=mirror.onBeforeRender;
  mirror.onBeforeRender=(renderer,world,activeCamera)=>{
    if (activeCamera===camera) drawReflection(renderer,world,activeCamera);
  };
  scene.add(mirror);
  return mirror;
}
const entranceFinish=finish('sash',{color:'#443e39',roughness:.42,clearcoat:.12});
const entryBronze=finish('walnut',{color:'#706152',roughness:.46,clearcoat:.14});
const entryTint=finish('obscure',{color:'#393b38',opacity:.95,roughness:.27,envMapIntensity:.85});
const entryGlass=finish('obscure',{color:'#d6dfe1',opacity:.94,roughness:.56,emissive:'#b6c6d0',emissiveIntensity:.56});
const entryHardware=finish('aluminum',{color:'#706e69',roughness:.32});
const entryStop=finish('sash',{color:'#19191a',roughness:.34});
const doorWood=finish('walnut');
doorWood.userData.bevel=0.0018;
const jamb=finish('rail');

function oval(x,z,height,width,thickness,depth,mat) {
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,28,16),mat);
  mesh.scale.set(width,thickness,depth);
  mesh.position.set(x*unit,height,z*unit);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  scene.add(mesh);
}

// Dimensions in metres. Build curved fittings in local space so they stay
// attached to the moving door leaf, including their picking surface.
function fitting(parent,geometry,mat,x,y,z){
  const mesh=new THREE.Mesh(geometry,mat);
  mesh.position.set(x,y,z);
  mesh.castShadow=mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}
function spindle(parent,mat,x,y,z,r,h,axis='y'){
  const m=fitting(parent,new THREE.CylinderGeometry(r,r,h,20),mat,x,y,z);
  if(axis==='z') m.rotation.x=Math.PI/2;
  if(axis==='x') m.rotation.z=Math.PI/2;
  return m;
}
function bentTube(parent,mat,points,radius){
  const curve=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)));
  return fitting(parent,new THREE.TubeGeometry(curve,20,radius,10,false),mat,0,0,0);
}
// A single draw per material for the many small, rigid parts in a fitting.
function combineFittings(group,door){
  const buffers=new Map();
  for(const mesh of group.children){
    mesh.updateMatrix();
    const src=mesh.geometry,geo=src.index?src.toNonIndexed():src;
    geo.applyMatrix4(mesh.matrix);
    if(!buffers.has(mesh.material)) buffers.set(mesh.material,{position:[],normal:[],uv:[]});
    const channels=buffers.get(mesh.material);
    for(const name of Object.keys(channels)){
      for(const v of geo.attributes[name].array) channels[name].push(v);
    }
    if(src!==geo) src.dispose();
    geo.dispose();
  }
  group.clear();
  for(const [mat,channels] of buffers){
    const geo=new THREE.BufferGeometry();
    for(const [name,values] of Object.entries(channels))
      geo.setAttribute(name,new THREE.Float32BufferAttribute(values,name==='uv'?2:3));
    const mesh=fitting(group,geo,mat,0,0,0);
    if(door) mesh.userData.door=door;
  }
}
function doorHardware(door,finish,level){
  const {width,type,leaf,passage}=door;
  const group=new THREE.Group();
  leaf.add(group);
  const w=width*unit;
  group.position.y=level;
  if(finish==='entrance'&&width>14){
    const x=w-.075;
    for(const side of [-1,1]){
      fitting(group,easedBox(.048,.45,.008,.003),entryStop,x,.93,.022*side);
      for(const y of [.63,1.33]){
        spindle(group,entryStop,x,y,.028*side,.031,.018,'z');
        spindle(group,metal,x,y,.04*side,.016,.007,'z');
        fitting(group,easedBox(.003,.018,.003,.001),entryStop,x,y,.044*side);
      }
    }
    for(const h of [.22,.97,1.75])spindle(group,entryStop,.012,h,.024,.01,.106);
    for(const side of [-1,1]){
      for(const y of [.84,1.20]){
        spindle(group,entryHardware,x,y,.026*side,.029,.021,'z');
      }
      bentTube(group,entryHardware,[[x,.84,.028*side],[x,.84,.074*side],[x,.87,.092*side],
        [x,1.17,.092*side],[x,1.20,.074*side],[x,1.20,.028*side]],.013);
    }
    fitting(group,easedBox(.21,.052,.043,.005),entryHardware,.16,2.078,.041);
    for(const y of [.46,.53])fitting(group,easedBox(.032,.089,.002,.0007),metal,x,y,.021);
    spindle(group,metal,.22,2.112,.052,.011,.036);
    fitting(group,easedBox(.235,.012,.018,.002),mats.frame,.155,2.128,.052);
  }else if(finish==='entrance'){
    leaf.remove(group);
    return;
  }
  else if(type==='hinge'&&passage){
    const x=w-(finish==='glass' ? (door.floor===0?.041:.022) : .061);
    if(finish==='wood'){
      for(const side of [-1,1]){
        for(const u of [.076,w-.076]) fitting(group,easedBox(.009,1.78,.006,.001),jamb,u,1.023,.0205*side);
        for(const h of [.133,1.913]) fitting(group,easedBox(w-.143,.009,.006,.001),jamb,w/2,h,.0205*side);
      }
    }
    for(const side of [-1,1]){
      const z=side*.024;
      spindle(group,metal,x,.958,z,.027,.009,'z');
      spindle(group,metal,x,.958,side*.042,.013,.034,'z');
      fitting(group,easedBox(.117,.018,.023,.005),metal,x-.046,.958,side*.065);
      if(door.enter) spindle(group,metal,x,.876,z,.018,.012,'z');
    }
  }else if(finish==='bath'){
    fitting(group,easedBox(.22,.022,.031,.006),bathWhite,w*.5,.968,-.046);
    for(const x of [w*.5-.092,w*.5+.092])fitting(group,easedBox(.019,.022,.04,.003),bathWhite,x,.968,-.027);
    fitting(group,easedBox(.095,.017,.009,.003),bathAluminum,w*.52,.967,.018);
  }else if(finish==='fusuma'){
    leaf.remove(group);
    const u=type==='hinge'?w-.053:.071;
    fusumaPull(leaf,door,u,level+.954,-.021);
    if(door.dir==='v')fusumaPull(leaf,door,u,level+.954,.026);
    return;
  }else if(type==='slide'){
    for(const side of [-1,1]){
      const x=finish==='sash'?(door.floor===2 ? .014:w-.014):w-.054;
      const z=finish==='sash' ? .017 : .020;
      fitting(group,easedBox(.028,.132,.005,.001),metal,x,.954,z*side);
      fitting(group,easedBox(.018,.111,.003,.0007),mats.frame,x,.954,(z+.003)*side);
    }
  }else{
    const side=Math.sign(-door.delta)||1;
    const x=w-.034;
    const z=finish==='bath' ? .016 : .021;
    bentTube(group,metal,[[x,.89,side*z],[x,.895,side*.045],[x,.91,side*.053],
        [x,1.015,side*.053],[x,1.03,side*.045],[x,1.035,side*z]],.005);
  }
  combineFittings(group,door);
}

// Openings traced from the two plan drawings. For hinged leaves, the pivot and
// swing side are independent. The positions of sliding leaves are their pockets.
const doors = [];
const dishDrawer=buildDishDrawer();
shoeStorage();
function doorway(f, dir, fixed, start, end, options) {
  const {type='hinge', pivot='start', side=1, finish='wood', frame=true,
    defaultOpen=true, passage=true, enter=null, label, sill=0.07, head=2.09} = options;
  const level=f*rise+(finish==='entrance'?entryLevel.inside:0);
  const frameMat=finish==='bath'?bathWhite:finish==='glass'&&f===2?mats.frame:jamb;
  if (frame) {
    wallSpan(dir,fixed,start,end,level+2.035,level+ceiling,mats.wall,3);
    wallSpan(dir,fixed,start,end,level+2.01,level+2.052,frameMat,3.85);
    for (const pos of [start,end-0.85]) wallSpan(dir,fixed,pos,pos+0.85,level+0.01,level+2.01,frameMat,3.81);
  }

  const isHorizontal=dir==='h';
  const sign=pivot==='end'?-1:1;
  const clearance=finish==='entrance'?0.18:0.65;
  // Center both meeting stiles on the same line on separate tracks.
  // Use the actual clear opening for travel, not the full panel width.
  const balcony=finish==='sash';
  const anchor=balcony?start+(side<0?-.29:.66):(sign===1?start:end)+sign*clearance;
  const span=balcony?end-start-.37:end-start-2*clearance;
  const width=type==='fold'?span*0.5:span;
  const closedAngle=isHorizontal ? (sign===1?0:Math.PI) : (sign===1?-Math.PI/2:Math.PI/2);
  const openAngle=isHorizontal ? -side*Math.PI/2 : (side===1?0:Math.PI);
  const leaf=new THREE.Group();
  const closed=new THREE.Vector3((isHorizontal?anchor:fixed)*unit,0,(isHorizontal?fixed:anchor)*unit);
  const open=closed.clone();
  if (type==='slide') {
    const trackOffset=options.trackOffset??(finish==='sash' ? .5 : 2.55);
    open.x+=(isHorizontal?side*(balcony?span-.58:span):trackOffset)*unit;
    open.z+=(isHorizontal?trackOffset:side*span)*unit;
    closed.x+=(isHorizontal?0:trackOffset)*unit;
    closed.z+=(isHorizontal?trackOffset:0)*unit;
  }
  const delta=type==='slide'?0:Math.atan2(Math.sin(openAngle-closedAngle),Math.cos(openAngle-closedAngle));
  const door={floor:f,sash:finish==='sash',dir,fixed,start,end,label,leaf,closed,open,closedAngle,delta,
    span,width,type,passage,enter,amount:Number(defaultOpen),target:Number(defaultOpen)};
  function part(a,b,y1,y2,mat,thickness=1.05,parent=leaf) {
    const mesh=box(a,-thickness/2,b,thickness/2,level+y1,level+y2,mat);
    if (!mesh) return;
    mesh.userData.door=door;
    if (mat===mats.pane) mesh.castShadow=false;
    parent.add(mesh);
  }
  function bathPanel(parent) {
    for(const [lo,hi] of [[.175,.949],[.987,1.96]])
      part(.53,width-.53,lo,hi,bathGlass,.13,parent);
    for(const edge of [0,width-.57])part(edge,edge+.57,.024,2.005,bathWhite,.77,parent);
    for(const [lo,hi] of [[.025,.175],[.949,.987],[1.96,2.005]])
      part(.57,width-.57,lo,hi,bathWhite,.74,parent);
    for(const edge of [.57,width-.68])part(edge,edge+.11,.175,1.96,bathAluminum,.34,parent);
    for(let k=0;k<5;k++)part(1.05,width-1.05,.054+.02*k,.06+.02*k,bathAluminum,.76,parent);
  }
  if (finish==='sash') {
    const bars=f===2?[0,width/2-.29,width-.58]:[0,width-.58];
    part(.29,width-.29,sill+.044,head-.045,mats.pane,paneThickness);
    for(const x of bars){
      part(x,x+.58,sill+.031,head-.032,mats.frame,.82);
      for(const edge of [x,x+.58]){
        if(edge>.01&&edge<width-.01)part(edge-.085,edge+.085,sill+.044,head-.045,mats.frame,.32);
      }
    }
    for(const h of [sill+.031,head-.045])part(.58,width-.58,h,h+.013,mats.frame,.8);
    part(.58,width-.58,.73,.758,mats.frame,.78);
  } else if (finish==='bath') bathPanel(leaf);
  else if (finish==='entrance') {
    const main=width>14,outer=main?-1:1;
    const jambWidth=main?4.85:2.5;
    const inset=(width-jambWidth)*.5;
    part(0,inset,0.029,1.995,entranceFinish);
    part(inset+jambWidth,width,0.029,1.995,entranceFinish);
    part(inset,inset+jambWidth,.16,1.86,entryGlass,.26);
    part(inset,inset+jambWidth,.029,.16,entranceFinish);
    part(inset,inset+jambWidth,1.86,2.14,entranceFinish);
    part(0,inset,1.995,2.14,entranceFinish);
    part(inset+jambWidth,width,1.995,2.14,entranceFinish);
    function skin(a,b,y,h,depth,t,mat){
      const m=box(a,depth*outer-t/2,b,depth*outer+t/2,level+y,level+y+h,mat);
      m.userData.door=door;leaf.add(m);
    }
    // Outboard bronze skin, dark glass and an inset grille. The interior
    // face remains charcoal, with the closer on the room side.
    skin(.09,inset-.09,.035,2.089,.561,.082,entryBronze);
    skin(inset+jambWidth+.09,width-.09,.035,2.089,.561,.082,entryBronze);
    skin(inset-.09,inset+jambWidth+.09,.035,.126,.561,.082,entryBronze);
    skin(inset-.09,inset+jambWidth+.09,1.86,.264,.561,.082,entryBronze);
    skin(inset,inset+jambWidth,.16,1.70,.17,.045,entryTint);
    for(const u of [inset-.15,inset+jambWidth])part(u,u+.15,.145,1.73+.145,entryStop,1.31);
    for(const h of [.145,1.86])part(inset,inset+jambWidth,h,h+.015,entryStop,1.31);
    for(const u of [.45,width-.5])skin(u,u+.045,.05,2.055,.617,.04,entryStop);
    if(main){
      part(width-.10,width+.23,.025,2.13,entranceFinish,.47);
      for(let n=1;n<3;n++){
        const u=inset+n*jambWidth/3;
        part(u-.076,u+.076,.16,1.86,entryStop,.91);
      }
      for(let h=.16+1.7/21;h<1.85;h+=1.7/21)
        part(inset,inset+jambWidth,h,h+.0075,entryStop,.87);
    }
  } else if(finish==='fusuma'){
    part(.38,width-.38,.024,1.979,fusumaPaper);
    for(const edge of [0,width-.38])part(edge,edge+.38,.006,1.995,mats.trim,1.11);
    part(.38,width-.38,.006,.024,mats.trim,1.11);
    part(.38,width-.38,1.979,1.995,mats.trim,1.11);
  } else if (finish==='glass'&&f===2) {
    for(const x of [0,width-1.06])part(x,x+1.06,.023,2.005,mats.frame,1.16);
    for(const h of [.023,.56,1.948])part(1.06,width-1.06,h,h+.057,mats.frame,1.12);
    part(1.06,width-1.06,.08,1.948,satinGlass,paneThickness);
  } else if (finish==='glass') {
    // Eight separate lights. Rails terminate against the stiles so their
    // faces never overlap. The glazing beads follow the swinging leaf.
    const left=1.82,right=width-2.08,center=(left+right)/2;
    part(0,left,.022,1.995,doorWood);
    part(right,width,.022,1.995,doorWood);
    const rails=[[.022,.13],[.55,.59],[1.01,1.05],[1.47,1.51],[1.93,1.995]];
    for(const [lo,hi] of rails)part(left,right,lo,hi,doorWood);
    // One optical sheet behind the muntins keeps transparent draw calls low.
    part(left,right,.129,1.931,doorSatin,paneThickness);
    for(let i=1;i<rails.length;i++){
      const lo=rails[i-1][1],hi=rails[i][0];
      part(center-.43,center+.43,lo,hi,doorWood,.95);
      for(const [a,b] of [[left,center-.43],[center+.43,right]]){
        for(const x of [a,b-.19])part(x,x+.19,lo,hi,jamb,.62);
        part(a+.19,b-.19,lo,lo+.008,jamb,.62);
        part(a+.19,b-.19,hi-.008,hi,jamb,.62);
      }
    }
  } else {
    part(0,width,0.026,1.995,finish==='white'?porcelain:doorWood);
  }
  doorHardware(door,finish,level);
  if (type==='fold') {
    const panel=new THREE.Group();
    panel.position.x=width*unit;
    if (finish==='bath') bathPanel(panel);
    else {
      part(0.045,width-0.035,0.026,1.995,finish==='white'?porcelain:doorWood,0.8,panel);
      part(-0.055,0.06,0.027,1.992,mats.trim,0.31,panel);
      if(!passage) part(width-0.04,width+0.26,0.027,1.992,mats.trim,0.30,panel);
    }
    leaf.add(panel);
    door.panel=panel;
  }
  scene.add(leaf);
  doors.push(door);
  positionDoor(door);
  return door;
}

function positionDoor(door) {
  dirtyContacts|=1<<door.floor;
  if(door.affectedLights)for(const lamp of door.affectedLights)lamp.shadow.needsUpdate=true;
  if(door.catchArm)door.catchArm.rotation.z=(door.floor===2?1:-1)*Math.PI*.5*
    THREE.MathUtils.smoothstep(door.amount,0,.24);
  if(door.basket){
    door.basket.visible=door.amount>.001;
    door.leaf.position.copy(door.closed).lerp(door.open,THREE.MathUtils.smoothstep(door.amount,0,1));
    return;
  }
  const slide=door.sash?THREE.MathUtils.smoothstep(door.amount,.24,1):door.amount;
  door.leaf.position.copy(door.closed).lerp(door.open,slide);
  door.leaf.rotation.y=door.closedAngle+door.delta*(door.shoe||door.closer||door.label.includes('玄関')?THREE.MathUtils.smoothstep(door.amount,0,1):door.amount);
  if (door.panel) door.panel.rotation.y=-door.delta*door.amount*1.91;
}

wallSpan('h',255,9,42,2.01,ceiling,mats.wall,3);
wallSpan('h',255,9,42,1.999,2.052,entryStop,3.85);
for(const u of [8.48,41.9])wallSpan('h',255,u,u+.62,entryLevel.inside,2.01,entryStop,3.85);
doorway(0,'h',255,9,20,{side:1,finish:'entrance',frame:false,defaultOpen:false,label:'玄関の子扉'});
const frontDoor=doorway(0,'h',255,20,42,{pivot:'end',side:1,finish:'entrance',frame:false,defaultOpen:false,enter:[30,240],label:'玄関の扉'});
const livingDoor=doorway(0,'v',47,191,214,{side:1,finish:'glass',label:'LDKの扉'});
const closers=[frontDoor,livingDoor];
for(const door of closers)door.closer={delay:null,closing:false};
box(44.9,30,47.12,50,.001,.016,bathAluminum);
box(45.48,30,46.24,50,.016,.019,bathWhite);
doorway(0,'v',46,30,50,{type:'fold',side:-1,finish:'bath',defaultOpen:false,enter:[31,47],label:'浴室の折れ戸'});
doorway(0,'v',96,39,59,{type:'slide',trackOffset:-2.55,side:-1,finish:'white',label:'洗面室の引き戸'});
doorway(0,'h',39,101,116,{side:1,finish:'wood',defaultOpen:false,enter:[109,30],label:'1階トイレの扉'});
doorway(0,'h',39,125,143,{type:'fold',pivot:'end',side:1,finish:'wood',defaultOpen:false,passage:false,label:'1階北側収納の折れ戸'});
// The WC and storage share a continuous lintel line. Door stops overlap
// the leaf edges, avoiding a sightline above the closed doors.
for(const [a,b] of [[101,116],[125,143]]){
  wallSpan('h',38.29,a+.7,b-.7,1.982,2.023,jamb,.36);
  for(const x of [a+.74,b-1.04])wallSpan('h',38.29,x,x+.3,0,1.99,jamb,.36);
}
wallSpan('v',94.36,38.42,39.45,0,2.046,jamb,.58);
wallSpan('v',93.46,58.57,59.48,0,2.046,jamb,1.4);
wallSpan('v',93.46,39,59,1.986,2.04,jamb,1.42);
doorway(0,'v',121,63,78,{side:-1,finish:'wood',defaultOpen:false,passage:false,label:'1階ホール収納の扉'});
doorway(1,'v',123,42,58,{type:'fold',side:-1,defaultOpen:false,passage:false,label:'2階ホール収納の折れ戸'});
collisions[1].push([123,40,146,60]);
box(124,41.5,144.5,58.5,rise+0.91,rise+0.943,closetBack);
doorway(1,'v',72,66,93,{type:'slide',side:1,finish:'fusuma',label:'和室の引き戸'});
doorway(1,'v',72,132,153,{side:-1,label:'6.8帖洋室の扉'});
doorway(1,'h',157,75,96,{side:1,label:'5.3帖洋室の扉'});
doorway(1,'v',117,18,34,{side:-1,defaultOpen:false,enter:[132,29],label:'2階トイレの扉'});
doorway(2,'h',61,98,119,{type:'slide',trackOffset:-2.55,side:-1,label:'6.5帖洋室の引き戸'});
doorway(2,'v',97,90,113,{pivot:'end',side:-1,label:'9帖洋室の扉'});
doorway(2,'h',135,98,119,{type:'slide',side:1,label:'書斎の引き戸'});
doorway(2,'h',191,97,119,{pivot:'end',side:1,finish:'glass',defaultOpen:false,label:'書斎バルコニーの扉'});

for (const {f,fixed,a,b,side,sill,head,pane} of balconySliders) {
  const sash=doorway(f,'h',fixed,a,b,{type:'slide',side,sill,head,finish:'sash',frame:false,
    defaultOpen:false,label:f===2?'9帖洋室のバルコニーサッシ':(a<72?'6.8帖':'5.3帖')+'洋室のバルコニーサッシ'});
  // The fixed lite remains accessible when the moving lite is stacked behind it.
  pane.userData.door=sash;
}

function closet(f,dir,front,a,b,back,style) {
  const y=f*rise;
  const lo=Math.min(front,back);
  const hi=Math.max(front,back);
  const side=(p,q,r,s,bt,top,mat)=>dir==='h'
    ? box(p,r,q,s,y+bt,y+top,mat)
    : box(r,p,s,q,y+bt,y+top,mat);
  // Built-ins meet the ceiling, with a recessed head rail below the soffit.
  side(a,b,lo,hi,2.032,ceiling,mats.wall);
  // Return plaster to the nearest partition, including the narrow strips
  // between adjacent cupboards. Keep moving faces clear of the returns.
  const returns=dir==='h'?[0,...house.walls[f].filter(([x,z,u,w])=>x===u&&z<=lo&&w>=hi).map(w=>w[0]),146]:[0,36,61];
  for(const edge of returns){
    if(edge<a&&a-edge<=3.1) side(edge,a,lo,hi,0,ceiling,mats.wall);
    if(edge>b&&edge-b<=3.1) side(b,edge,lo,hi,0,ceiling,mats.wall);
  }
  side(a,b,front-0.82,front+0.82,1.997,2.045,jamb);
  const framing=style==='wardrobe'?walnut:mats.trim;
  for (const edge of [a,b-1.35]) side(edge,edge+1.35,lo+0.07,hi-0.07,0.014,2.032,framing);
  // Keep the lining just inside the cupboard. Where the partition already
  // encloses its full thickness, there is no visible backing to draw.
  const buried=dir==='v'&&f===1&&back===97;
  const inset=(dir==='v'&&back===145)||(dir==='h'&&back===130) ? .15 : 0;
  const rear=back+Math.sign(front-back)*inset;
  if(!buried)side(a+1.32,b-1.32,rear-.5,rear+.5,.017,2.032,style==='wardrobe'?wardrobeRear:storageOak);
  const direction=front>back?1:-1;
  if(style==='wardrobe'){
    side(a+1.4,b-1.4,lo+.25,hi-.25,1.72,1.76,closetBack);
    side(a+1.4,b-1.4,lo+.3,hi-.3,.018,.041,mats.wood);
  }else{
    // Set the shelf and base back behind the doors, clear of both tracks.
    side(a+1.35,b-1.35,lo+.42,hi-.48,0,.018,storageOak);
    for(const h of [.84,1.76]){
      side(a+1.35,b-1.35,lo+1.42,hi-.54,h-.029,h,storageOak);
      side(a+1.35,b-1.35,lo+1.12,lo+1.42,h-.047,h,storageOak);
      for(const e of [a+1.35,b-1.8])
        side(e,e+.45,lo+1.42,hi-.54,h-.061,h-.029,framing);
    }
  }
  const center=(a+b)/2;
  const label=style==='wardrobe'?'クローゼットの扉':'押し入れの扉';
  const options={defaultOpen:false,passage:false,frame:false,label};
  if (style==='sliding') {
    const movable=doorway(f,dir,front,a+0.5,center+0.55,{...options,type:'slide',trackOffset:-1.48,side:1,finish:'fusuma'});
    const fixed=side(center-0.42,b-0.55,front-0.7,front+0.33,.006,2.0,fusumaPaper);
    fixed.userData.door=movable;
    for(const e of [center-.42,b-.93])
      side(e,e+.38,front-.77,front+.35,.006,2,mats.trim).userData.door=movable;
    for(const h of [.006,1.983])
      side(center-.04,b-.93,front-.77,front+.35,h,h+.017,mats.trim).userData.door=movable;
    fusumaPull(scene,movable,(b-2.4)*unit,y+.954,(front-.76)*unit);
  } else {
    const type=style==='wardrobe'?'fold':'hinge';
    const finish=style==='wardrobe'?'wood':'fusuma';
    const left=doorway(f,dir,front,a+0.55,center+0.38,{...options,type,side:direction,finish});
    const right=doorway(f,dir,front,center-0.38,b-0.55,{...options,type,pivot:'end',side:direction,finish});
    left.partner=right;
    right.partner=left;
    if (style==='wardrobe') {
      const rod=(front+back)/2;
      const lip=front-direction*1.18;
      side(a+1.4,b-1.4,lip-.21,lip+.21,1.695,1.764,closetBack);
      for(const edge of [a+1.47,b-1.82]){
        side(edge,edge+.35,lo+1.38,hi-1.38,1.685,1.72,closetBack);
        side(edge,edge+.35,lo+1.38,hi-1.38,.04,.103,mats.wood);
      }
      const rail=(at,r,len)=>spindle(scene,metal,(dir==='h'?at:rod)*unit,y+1.59,
        (dir==='h'?rod:at)*unit,r,len,dir==='h'?'x':'z');
      rail(center,.0125,(b-a-2.7)*unit);
      for(const end of [a+1.52,b-1.52])rail(end,.026,.014);
      for(const edge of [a+1.35,b-1.47])
        side(edge,edge+.12,lo+1,hi-1,.041,2.028,closetBack);
    }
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

// Seal small offsets where plan strokes meet door openings and built-ins.
box(45.5,188.5,48.5,191,0,ceiling,mats.wall);


box(50,130,72,132,rise,rise+ceiling,mats.wall);
box(48,63,49,88,2*rise,2*rise+ceiling,mats.wall);
box(97,133.5,98,136.5,2*rise,2*rise+ceiling,mats.wall);

giVolumes.forEach(plasterShell);

// Unit bath from the listing photos: rounded white tub under the rear window,
// dark shower panel on the end wall, and a full-height mirror and shower rail.
function roundedRing(x,z,u,v,radius,y) {
  const vertices=[];
  const corners=[[u-radius,v-radius],[x+radius,v-radius],[x+radius,z+radius],[u-radius,z+radius]];
  for (let corner=0;corner<4;corner++) {
    const [cx,cz]=corners[corner];
    for (let i=0;i<9;i++) {
      const theta=(corner+i/8)*Math.PI/2;
      vertices.push((cx+Math.cos(theta)*radius)*unit,y,(cz+Math.sin(theta)*radius)*unit);
    }
  }
  return vertices;
}

function basin(rings,mat) {
  const vertices=rings.flatMap(ring=>roundedRing(...ring));
  const indices=[];
  const size=36;
  for (let ring=0;ring<rings.length-1;ring++) {
    for (let i=0;i<size;i++) {
      const a=ring*size+i;
      const b=ring*size+(i+1)%size;
      indices.push(a,a+size,b,b,a+size,b+size);
    }
  }
  const last=(rings.length-1)*size;
  for (let i=1;i<size-1;i++) indices.push(last,last+i+1,last+i);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  // Continuous brushed finish around the sink lip and down the basin.
  const uv=[],scale=mat.userData.size?.[0]||1;
  for(let i=0;i<vertices.length;i+=3){
    uv.push(vertices[i]/scale,(vertices[i+2]+vertices[i+1]*0.36)/scale);
  }
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,mat);
  mesh.castShadow=true; mesh.receiveShadow=true;
  scene.add(mesh);
}

function pipe(points,radius,mat) {
  const curve=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x*unit,y,z*unit)));
  const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,24,radius,8,false),mat);
  mesh.castShadow=true; mesh.receiveShadow=true;
  scene.add(mesh);
}

const enamel=finish('resin',{side:THREE.DoubleSide});
wetFixtures();
box(8,37,21,48,2.39,2.429,ceilingLight);
box(2.28,29.78,44.48,60.47,0,.003,finish('wetFloor',{color:'#d9d8d1'}),false).userData.targetFloor=0;
collisions[0].push([2,39,9.95,60]);
// Local fittings in the photographed service rooms. Intensities are estimates
// in scene exposure units, with inverse-square falloff and bounded throw.
function fixture(x,z,targetX,targetZ,power,angle,tint){
  const light=new THREE.SpotLight(tint,power,3.15,angle,0.74,2);
  light.position.set(x*unit,2.29,z*unit);
  light.target.position.set(targetX*unit,0.68,targetZ*unit);
  light.castShadow=true;
  light.shadow.mapSize.set(512,512);
  Object.assign(light.shadow.camera,{near:.05,far:3.15});
  light.shadow.bias=-0.00025;
  light.shadow.normalBias=.009;
  scene.add(light,light.target);
}
fixture(14.5,42.5,15,31,6.45,1.17,'#fff7ed');
fixture(48,88,42,112,3.8,1.00,'#fff6e9');
box(28,42,39,51,2.40,2.431,bathWhite);
for (let x=29;x<38;x+=1.05) box(x,43,x+0.48,50,2.395,2.403,mats.frame,false);
collisions[0].push([2,1,44,30]);

washStand();
washAccessories();
fixtureContacts();
{
  const f=1,x=98,z=3,width=17,y=rise,front=doorWood;
  const center=x+width/2;
  box(x,z,x+width,z+13,y+0.026,y+0.774,front);
  box(x+0.55,z+12.78,x+width-0.55,z+13.22,y+0.09,y+0.758,front);
  for (const u of [x+width*0.33,x+width*0.66]) {
    box(u-0.08,z+13.19,u+0.08,z+13.35,y+0.12,y+0.76,mats.frame,false);
  }
  for (const fraction of [0.26,0.72]) box(x+width*fraction-1.15,z+13.24,x+width*fraction+1.15,z+13.61,y+0.69,y+0.713,metal);
  basin([
    [x-0.48,z-0.32,x+width+0.48,z+14,0.75,y+0.779],
    [x-0.48,z-0.32,x+width+0.48,z+14,0.75,y+0.845],
    [x+2.2,z+2.4,x+width-2.2,z+11.5,2.5,y+0.846],
    [x+4,z+3.4,x+width-4,z+10.7,2.5,y+0.779],
    [x+4.5,z+3.9,x+width-4.5,z+10.4,2.5,y+0.754]
  ],enamel);
  oval(center,z+7.5,y+0.761,0.019,0.006,0.019,metal);
  pipe([[center,y+0.846,z+1.25],[center,y+0.972,z+1.25],[center,y+0.979,z+3.65],[center,y+0.929,z+4.55]],0.012,metal);
  // The compact washstand is under a window. Mount the light above the reveal.
  box(x+.92,1.48,x+width-.92,3.78,y+2.137,y+2.21,bathWhite);
  box(x+1.2,1.77,x+width-1.2,3.7,y+2.125,y+2.137,ceilingLight);
  collisions[f].push([x-0.45,z,x+width+0.45,z+14]);
}

// Horizontal contours in metres: height, half width/depth, centre, corner exponent.
// Separate watertight profiles keep the pedestal, soft-close seat and cover distinct.
function porcelainProfile(parent,rows,mat){
  const pos=[],uv=[],idx=[],count=48;
  const power=(t,k)=>Math.sign(t)*Math.pow(Math.abs(t),k);
  for(const [j,[h,w,d,z,k=.85,tilt=0]] of rows.entries()){
    for(let i=0;i<count;i++){
      const t=2*Math.PI*i/count;
      const a=power(Math.cos(t),k),b=power(Math.sin(t),k);
      pos.push(a*w,h+tilt*b,z+b*d);
      uv.push(a*w,z+b*d);
      if(j){
        const p=j*count+i,q=j*count+(i+1)%count;
        idx.push(p-count,p,q,q,q-count,p-count);
      }
    }
  }
  const top=(rows.length-1)*count;
  for(let i=1;i<count-1;i++) idx.push(0,i,i+1,top,top+i+1,top+i);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();
  fitting(parent,g,mat,0,0,0);
}
for(const [f,x,z] of [[0,108,6],[1,133,7]]){
  const y=f*rise;
  // Compact downlight at the modeled ceiling lamp. Shadowing keeps illumination inside the WC.
  const lamp=new THREE.SpotLight('#fff6ed',4.2,2.85,.82,.87,2);
  lamp.position.set(x*unit,y+2.29,(f===0?24:26)*unit);
  lamp.target.position.set(x*unit,y+.53,(z+7)*unit);
  lamp.castShadow=true;
  lamp.shadow.mapSize.set(256,256);
  lamp.shadow.normalBias=.02;
  lamp.shadow.bias=-.00052;
  scene.add(lamp,lamp.target);
  const assembly=new THREE.Group();
  assembly.position.set(x*unit,y,z*unit);
  scene.add(assembly);
  porcelainProfile(assembly,[
    [.001,.124,.231,.227,.64],[.009,.132,.239,.227,.64],[.027,.132,.239,.227,.64],
    [.067,.126,.231,.224,.69],[.155,.127,.238,.233],[.218,.134,.247,.245],
    [.26,.149,.262,.262],[.302,.164,.283,.28],[.347,.174,.291,.286],
    [.38,.177,.297,.29],[.395,.172,.293,.29],[.40,.159,.287,.29]],porcelain);
  porcelainProfile(assembly,[[.4,.163,.232,.357],[.406,.177,.241,.357],[.428,.175,.242,.357],
    [.434,.164,.234,.357]],bathWhite);
  porcelainProfile(assembly,[[.436,.178,.244,.355,.89,-.014],[.448,.182,.245,.355,.89,-.014],
    [.464,.172,.24,.354,.86,-.017],[.471,.15,.216,.349,.86,-.017],[.477,.091,.148,.336,.87,-.018]],porcelain);
  porcelainProfile(assembly,[[.17,.115,.08,.008,.46],[.33,.143,.108,.01,.48],
    [.422,.168,.135,.024,.41],[.489,.17,.131,.02,.39],[.548,.161,.11,.003,.38],
    [.711,.158,.106,.004,.33],[.738,.154,.105,.004,.33]],porcelain);
  porcelainProfile(assembly,[[.74,.157,.105,.004,.39],[.759,.161,.107,.004,.44],
    [.796,.156,.103,.004,.42,-.031],[.807,.145,.096,.004,.48,-.033],
    [.796,.125,.084,.005,.56,-.029],[.767,.11,.071,.008,.65,-.012],
    [.75,.05,.036,.018,.86],[.749,.019,.019,.019]],bathWhite);
  spindle(assembly,metal,0,.75,.019,.017,.003);
  bentTube(assembly,metal,[[0,.818,-.076],[0,.864,-.075],[0,.876,-.049],[0,.868,.004],[0,.854,.011]],.009);
  spindle(assembly,metal,0,.852,.011,.012,.016);
  fitting(assembly,easedBox(.294,.084,.122,.024),bathWhite,0,.448,.149);
  spindle(assembly,porcelain,0,.475,.187,.022,.247,'x');
  const wall=((f===0?116.5:144.5)-x)*unit;
  const plate=(dx,h,d,w,t,l,mat)=>fitting(assembly,easedBox(w,t,l,.003),mat,wall-dx,h,d);
  // Wall controls, paper holder and a towel ring, fitted to the side partition.
  const panelZ=f===0 ? .42 : .333;
  const panelY=f===0 ? .94 : .815;
  plate(.012,panelY,panelZ,.024,.113,.208,bathWhite);
  for(let j=0;j<2;j++)for(let i=0;i<5;i++)
    plate(.027,panelY-.018+j*.039,panelZ+(i-2)*.036,.007,.03,.031,porcelain);
  const paperZ=f===0 ? .54 : .56;
  plate(.012,.636,paperZ,.024,.097,.158,mats.white);
  for(const sign of [-1,1]) plate(.057,.636,paperZ+sign*.068,.108,.081,.012,bathWhite);
  spindle(assembly,mats.white,wall-.066,.625,paperZ,.052,.119,'z');
  plate(.063,.68,paperZ,.117,.009,.133,bathWhite).rotation.z=.13;
  if(f===1){
    spindle(assembly,metal,.258,1.34,-.114,.022,.036,'z');
    fitting(assembly,new THREE.TorusGeometry(.076,.004,8,40),metal,.258,1.269,-.094);
  }
  if(f===0){
    spindle(assembly,metal,wall-.017,1.41,.135,.022,.034,'x');
    fitting(assembly,new THREE.TorusGeometry(.077,.004,8,40),metal,wall-.035,1.338,.135).rotation.y=Math.PI/2;
  }
  combineFittings(assembly);
  collisions[f].push([x-4.3,z-3,x+4.3,z+16]);
}
// Movable items carry their own footprint so they can be placed later
// without modifying walls, navigation geometry or built-in fixtures.
for (const item of house.furniture) {
  const {floor:f,footprint,height,color}=item;
  const base=f*rise;
  box(...footprint,base,base+height,material(color));
  collisions[f].push(footprint);
}

detailFacade();
box(-7,255,153,259,2.21,2.34,mats.roof);
box(-7,259,153,267,2.15,2.25,mats.roof);
const yard=material('#acaea3',{map:grain([239,238,235],14)});
box(-760,-750,900,1010,-.72,-.58,yard,false);
box(-760,-750,900,255,-.58,-.24,yard,false);
box(-760,255,-21,1010,-.58,-.24,yard,false);
box(161,255,900,1010,-.58,-.24,yard,false);
box(-21,385,161,1010,-.58,-.24,yard,false);
const screenMat=makeScreen();
buildEntry();
detailOpenings();
const neighborhood=buildNeighborhood();

const monthControl=document.querySelector('#month'),hourControl=document.querySelector('#hour');
let selectedMode='noon',lightFrame=0;
function selectedDate(){
  const month=Number(monthControl.value);
  if(!month)return new Date();
  return new Date(Date.UTC(new Date(Date.now()+32400000).getUTCFullYear(),month-1,15,3));
}
function clockText(minutes){
  return Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0');
}
function sunLabels(){
  const month=Number(monthControl.value),minutes=Number(hourControl.value);
  const text=month?month+'月15日':'今日';
  document.querySelector('#month-label').textContent=text;
  document.querySelector('#hour-label').textContent=clockText(minutes);
  document.querySelector('#sun-summary').textContent=text+' · '+clockText(minutes);
  monthControl.setAttribute('aria-valuetext',text);
  hourControl.setAttribute('aria-valuetext',clockText(minutes));
}
function installSunControls(){
  const schedule=()=>{
    sunLabels();
    if(!lightFrame)lightFrame=requestAnimationFrame(()=>{lightFrame=0;setLight(selectedMode);});
  };
  monthControl.oninput=schedule;
  hourControl.oninput=()=>{
    selectedMode='custom';
    document.querySelector('#light').value='custom';
    schedule();
  };
  document.querySelector('#surroundings').onchange=event=>{
    showNeighbors=neighborhood.visible=event.target.checked;
    for(const lamp of indoorLights)lamp.shadow.needsUpdate=true;
    refreshCurtainLight(-1);
    schedule();
  };
}
const skyUniforms={
  zenith:{value:new THREE.Color()},
  horizon:{value:new THREE.Color()},
  glow:{value:new THREE.Color()},
  sunVector:{value:new THREE.Vector3()},
  glowWeight:{value:0}
};
const skyDome=new THREE.Mesh(new THREE.SphereGeometry(33,40,20),new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,uniforms:skyUniforms,
  vertexShader:`
    varying vec3 skyDirection;
    void main(){
      skyDirection=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
    }
  `,
  fragmentShader:`
    varying vec3 skyDirection;
    uniform vec3 zenith,horizon,glow,sunVector;
    uniform float glowWeight;
    float hash21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*435.27);}
    float cloudNoise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
    }
    void main(){
      vec3 ray=normalize(skyDirection);
      float altitude=smoothstep(-0.13,0.68,ray.y);
      float warmHaze=pow(max(0.0,dot(ray,sunVector)),7.0)*glowWeight;
      vec2 st=ray.xz/max(ray.y+.12,.14)*2.;
      float pattern=cloudNoise(st)*.52+cloudNoise(st*2.3)*.28+cloudNoise(st*5.2)*.14+cloudNoise(st*11.)*.06;
      float clouds=smoothstep(.48,.79,pattern)*smoothstep(.025,.3,ray.y);
      vec3 color=mix(horizon,zenith,altitude)+glow*warmHaze;
      gl_FragColor=vec4(mix(color,horizon*1.54,clouds*.76),1.);

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
}));
skyDome.position.set(2.8,3.2,5);
skyDome.renderOrder=-10;
skyDome.raycast=()=>{};
scene.add(skyDome);
const skyPalette={
  night:['#101c39','#374665',0],
  morning:['#7aa4cd','#f6e1c9',0.39],
  noon:['#76a8d4','#dbe7eb',0.15],
  late:['#91aacc','#e7d3b3',0.29],
  cloud:['#9eafbd','#dce1e2',0.05]
};

const lightStates = {
  night: [20,'#ffc586',0,'#8ba4d5',.43,.13],
  morning: [8.5,'#ffd198',5.25,'#b7d5ff',0.88,0.26],
  noon: [12,'#fff1da',4.0,'#d4e5f6',1.14,0.35],
  late: [15.5,'#ffc586',3.55,'#bfd1eb',0.86,0.29],
  cloud: [12,'#dae8ff',0.18,'#d1deec',1.55,0.44]
};
function setLight(mode) {
  reflectionRevision++;
  selectedMode=mode;
  const manual=mode==='custom';
  const hour=manual?Number(hourControl.value)/60:lightStates[mode][0];
  if(!manual)hourControl.value=hour*60;
  sunLabels();
  const sun=solarVector(hour,selectedDate());
  const start=manual?(hour<=12?'morning':'noon'):mode;
  const end=manual?(hour<=12?'noon':'late'):mode;
  const t=manual?THREE.MathUtils.smoothstep(hour,lightStates[start][0],lightStates[end][0]):0;
  const mix=(a,b)=>THREE.MathUtils.lerp(a,b,t);
  const tint=(a,b)=>new THREE.Color(a).lerp(new THREE.Color(b),t);
  const level=i=>mix(lightStates[start][i],lightStates[end][i]);
  const sunColor=tint(lightStates[start][1],lightStates[end][1]),sunPower=level(2);
  const skyColor=tint(lightStates[start][3],lightStates[end][3]),skyPower=level(4),fill=level(5);
  const twilight=THREE.MathUtils.smoothstep(sun.y,-.10,.14);
  const dark=1-THREE.MathUtils.smoothstep(sun.y,-.16,.025);
  const nightSky=new THREE.Color('#8ba4d5');
  skyColor.lerp(nightSky,dark);
  const skyLevel=THREE.MathUtils.lerp(skyPower,.43,dark);
  nightAmount.value=dark;
  ceilingLight.emissiveIntensity=1.45+dark*3;
  for(const m of nightWindows)m.emissiveIntensity=dark*.72;
  daylight.position.copy(daylight.target.position).addScaledVector(sun,30);
  daylight.color.copy(sunColor);
  daylight.intensity=sunPower*THREE.MathUtils.smoothstep(sun.y,0,0.22);
  updateGI(sun,daylight.intensity,daylight.color,skyColor.clone().multiplyScalar(1.45*skyPower*twilight));
  const skyTop=tint(skyPalette[start][0],skyPalette[end][0]);
  const skyHorizon=tint(skyPalette[start][1],skyPalette[end][1]);
  const haze=mix(skyPalette[start][2],skyPalette[end][2]);
  skyUniforms.zenith.value.copy(skyTop).multiplyScalar(.09+.91*twilight).lerp(new THREE.Color(skyPalette.night[0]),dark);
  skyUniforms.horizon.value.copy(skyHorizon).multiplyScalar(.14+.86*twilight).lerp(new THREE.Color(skyPalette.night[1]),dark);
  scene.fog.color.copy(skyUniforms.horizon.value);
  skyUniforms.glow.value.set(sunColor);
  skyUniforms.glowWeight.value=haze*(1-dark);
  skyUniforms.sunVector.value.copy(daylight.position).sub(daylight.target.position).normalize();
  refreshSky();
  ambient.color.set(skyColor);
  ambient.intensity=skyLevel*.64*(.25+.75*twilight);
  bounce.intensity=THREE.MathUtils.lerp(fill,.13,dark)*.39;
  const strengths={night:.65,morning:1.12,noon:1.31,late:1.03,cloud:.74};
  const colors={night:'#ffdbb9',morning:'#ffe2c5',noon:'#ffe2c5',late:'#ffd0a5',cloud:'#dae7f1'};
  indirectStrength.value=mix(strengths[start],strengths[end])*(.08+.92*twilight);
  indirectTint.value.copy(tint(colors[start],colors[end]));
  indirectTint.value.lerp(new THREE.Color(colors.night),dark);
  renderer.shadowMap.needsUpdate=true;
}

function setMobilePanel(panel='') {
  if(mobileUi.matches&&panel!=='controls')document.querySelector('#sun-panel').open=false;
  document.body.dataset.panel=panel;
  for (const button of mobilePanels) {
    button.setAttribute('aria-expanded',String(button.dataset.mobilePanel===panel));
  }
  sheetBackdrop.hidden=panel!=='map'&&panel!=='controls';
  mapPanel.hidden=panel!=='map';
  mapToggle.setAttribute('aria-expanded',String(!mapPanel.hidden));
  if (panel==='map') {
    mapHint.textContent='行きたい場所をタップ';
    drawMap();
  }
}

function dismissMobilePanel() {
  if (mobileUi.matches) setMobilePanel();
}

function markFloor(f) {
  if (roomSelect.dataset.floor === String(f)) return;
  floor=f;
  document.querySelector('#mobile-floor').textContent=`${f+1}階`;
  levels.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===f)));
  roomSelect.dataset.floor=String(f);
  roomSelect.replaceChildren(new Option('移動先を選択',''),...rooms[f].map(([name],i)=>new Option(name,i)));
  document.querySelector('#stairs').replaceChildren(...[f-1,f+1].filter(dest=>dest>=0&&dest<=2).map(dest=>{
    const button=document.createElement('button');
    button.textContent=`階段 ${dest>f?'↑':'↓'} ${dest+1}階`;
    button.addEventListener('click',()=>{ if (takeStairs(dest)) dismissMobilePanel(); button.blur(); });
    return button;
  }));
  locationLabel.textContent=`${f+1}階`;
}

function go(f,index=0) {
  resetMotion();
  route=[]; autoStair=null; doorArrival=null;
  markFloor(f);
  const [name,x,z,angle]=rooms[f][index];
  camera.position.set(x*unit,f*rise+eye+(f===0?entryHeight(x,z):0),z*unit);
  yaw=angle; pitch=name==='玄関ポーチ' ? .026:name==='トイレ'?-0.74:name==='階段下'?0.34:f===0&&name!=='浴室'?-0.10:-0.23;
  camera.rotation.set(pitch,yaw,0);
  roomSelect.value=String(index);
  locationLabel.textContent=`${f+1}階 · ${name}`;
}

function onLevel(){
  const offset=floor===0?entryHeight(camera.position.x/unit,camera.position.z/unit):0;
  return Math.abs(camera.position.y-eye-floor*rise-offset)<.09;
}
function switchFloor(destination) {
  if (destination===floor) return;
  if (onLevel() && (floor!==0 || camera.position.z<253*unit) &&
      walkable(floor,camera.position.x/unit,camera.position.z/unit)) {
    floorViews.set(floor,{position:camera.position.clone(),yaw,pitch,
      selection:roomSelect.value,label:locationLabel.textContent});
  }
  const saved=floorViews.get(destination);
  const valid=saved&&walkable(destination,saved.position.x/unit,saved.position.z/unit);
  if (!valid) {
    go(destination);
    return;
  }
  route=[];
  autoStair=null;
  doorArrival=null;
  resetMotion();
  markFloor(destination);
  camera.position.copy(saved.position);
  yaw=saved.yaw;
  pitch=saved.pitch;
  camera.rotation.set(pitch,yaw,0);
  roomSelect.value=saved.selection;
  locationLabel.textContent=saved.label;
}

function nearOpenLeaf(door,x,z,clearance){
  const theta=door.closedAngle+door.delta;
  const dx=x-door.closed.x/unit,dz=z-door.closed.z/unit;
  const along=dx*Math.cos(theta)-dz*Math.sin(theta);
  const cross=dx*Math.sin(theta)+dz*Math.cos(theta);
  return Math.abs(cross)<clearance && along>-clearance && along<door.width+clearance;
}

function blocked(f,x,z,radius=3.05,planDoors=false) {
  const maxZ=f===0?343:f===1?276:253;
  if (x<2 || x>144 || z<2 || z>maxZ) return true;
  if (f===0 && z>257 && (x>48||(x<4.4&&z>271&&z<281))) return true;
  if(f===0&&x<19.6+radius&&z>198-radius&&z<233+radius&&doors.some(d=>d.shoe&&d.low<eye&&
    (d.amount>.01||d.target)&&z>d.start-radius&&z<d.end+radius))return true;
  if(f===0&&(dishDrawer.amount>.001||dishDrawer.target)&&x>25-radius&&x<37+radius&&z>98-radius&&z<112)return true;
  if (f===1 && x>=97 && x<121 && z>85 && z<135) return true;
  // Routes on the plan cannot cut across a flight at a constant elevation.
  if(planDoors&&x>121&&z<135&&z>(f===2?77:85)) return true;
  if (collisions[f].some(([a,b,c,d]) => x+radius>a && x-radius<c && z+radius>b && z-radius<d)) return true;
  return !planDoors&&doors.some(door=>{
    if (!door.passage || door.floor!==f) return false;
    if(door.amount>=0.99) return door.type==='hinge'&&nearOpenLeaf(door,x,z,Math.min(radius,2.25));
    const cross=door.dir==='h'?z:x;
    const length=door.dir==='h'?x:z;
    return Math.abs(cross-door.fixed)<radius+1 && length>door.start-radius && length<door.end+radius;
  });
}

// Follow the stair treads in either direction, with the actual floor groups changing at the landings.
function elevation(x,z) {
  if(floor===0&&z>214)return entryHeight(x,z);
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

const stride=new THREE.Vector2();
let travelSpeed=0,turnRate=0;
const pendingLook=new THREE.Vector2();
function resetMotion(){
  stride.set(0,0);pendingLook.set(0,0);travelSpeed=turnRate=0;
}
function lookStep(dt){
  if(!pendingLook.lengthSq())return;
  const weight=pendingLook.lengthSq()<1e-8?1:-Math.expm1(-dt/.036);
  yaw+=pendingLook.x*weight;
  pitch=THREE.MathUtils.clamp(pitch+pendingLook.y*weight,-1.43,1.43);
  pendingLook.multiplyScalar(1-weight);
  camera.rotation.set(pitch,yaw,0);
}
function move(dt) {
  const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
  const side=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  const walking=forward||side;
  if(!walking&&stride.lengthSq()<.0001){stride.set(0,0);return;}
  const x=camera.position.x/unit, z=camera.position.z/unit;
  const nearWall=blocked(floor,x,z,5.9);
  const speed=(floor===0&&z>215&&x<48?1.05:nearWall?1.18:1.72)/Math.max(1,Math.hypot(forward,side));
  const weight=-Math.expm1(-dt/(walking ? .086 : .045));
  stride.x+=(side*speed-stride.x)*weight;
  stride.y+=(forward*speed-stride.y)*weight;
  const factor=dt;
  let nx=x+(stride.x*Math.cos(yaw)-stride.y*Math.sin(yaw))*factor/unit;
  let nz=z+(-stride.x*Math.sin(yaw)-stride.y*Math.cos(yaw))*factor/unit;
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
  if(floor>0&&Math.abs(nz-(floor===1?255:191))<8){
    for(const d of doors)if(d.sash&&d.floor===floor&&d.amount>.9&&nx>=d.start&&nx<=d.end)clearCurtain(d);
  }
  recordPassage(x,z,nx,nz);
  camera.position.set(nx*unit,eye+y,nz*unit);
  if (Math.abs(y-upper*rise)<0.075) markFloor(upper);
  locationLabel.textContent=onStairs?'階段':`${floor+1}階`;
}

function walkable(f,x,z,radius=3.05,planDoors=false) {
  if(f===0&&z>=291)return !blocked(f,x,z,radius,planDoors);
  return !blocked(f,x,z,radius,planDoors) && house.floors[f].some(([,a,b,c,d])=>
    x>=a-0.8 && x<=c+0.8 && z>=b-0.8 && z<=d+0.8);
}

function clearPath(f,a,b,canWalk=(x,z)=>walkable(f,x,z)) {
  const n=Math.max(1,Math.ceil(a.distanceTo(b)));
  for (let i=1;i<=n;i++) {
    const t=i/n;
    if (!canWalk(THREE.MathUtils.lerp(a.x,b.x,t),THREE.MathUtils.lerp(a.y,b.y,t))) return false;
  }
  return true;
}

function findPath(f,from,to) {
  if (!walkable(f,to.x,to.y,3.05,true)) return null;
  const hinges=doors.filter(d=>d.floor===f&&d.passage&&d.type==='hinge');
  const avoid=new Set(hinges.filter(d=>d.amount>0.01||d.target===1));
  // Allocate space for the open leaf only if the route uses its doorway.
  for(let pass=0;pass<=hinges.length;pass++){
    const path=findPathWithClearance(f,from,to,5.65,avoid)||findPathWithClearance(f,from,to,3.05,avoid);
    if(!path) return null;
    const count=avoid.size;
    let previous=from;
    for(const point of path){
      for(const d of hinges) if(!avoid.has(d)&&doorFraction(d,previous.x,previous.y,point)!==null) avoid.add(d);
      previous=point;
    }
    if(avoid.size===count) return path;
  }
  return null;
}

function findPathWithClearance(f,from,to,radius,avoid=[]) {
  const canWalk=(x,z)=>{
    for(const d of avoid){
      const margin=radius>4?4.1:2.25;
      if(nearOpenLeaf(d,x,z,margin)&&!(nearOpenLeaf(d,from.x,from.y,margin)&&Math.hypot(x-from.x,z-from.y)<margin*2)) return false;
    }
    const atEnd=Math.hypot(x-from.x,z-from.y)<7.0||Math.hypot(x-to.x,z-to.y)<7.0;
    return walkable(f,x,z,atEnd?3.05:radius,true);
  };
  const segment=(a,b)=>clearPath(f,a,b,canWalk);
  if (segment(from,to)) return [to];
  const step=f===0&&radius<4&&[...avoid].some(d=>d.fixed===39)?1:2;
  const stride=146/step+1,rows=344/step+1;
  const index=(i,j)=>j*stride+i;
  const point=id=>new THREE.Vector2(id%stride*step,Math.floor(id/stride)*step);
  const nearest=p=> {
    const i=Math.round(p.x/step), j=Math.round(p.y/step);
    let best=-1, min=Infinity;
    for (let x=i-2;x<=i+2;x++) for (let z=j-2;z<=j+2;z++) {
      if (x<0||x>=stride||z<0||z>=rows) continue;
      const key=index(x,z), candidate=point(key);
      const d=candidate.distanceToSquared(p);
      if (d<min && canWalk(candidate.x,candidate.y) && segment(p,candidate)) {
        best=key; min=d;
      }
    }
    return best;
  };
  const first=nearest(from), last=nearest(to);
  if (first<0||last<0) return null;
  const prev=new Int32Array(rows*stride).fill(-1);
  const queue=[first];
  prev[first]=first;
  for (let pos=0;pos<queue.length && prev[last]===-1;pos++) {
    const key=queue[pos], p=point(key);
    for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const q=p.clone().add(new THREE.Vector2(dx*step,dz*step));
      if (q.x<0||q.x>146||q.y<0||q.y>344||!segment(p,q)) continue;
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
    while (i+1<path.length && segment(start,path[i+1])) i++;
    start=path[i]; smoothed.push(start);
  }
  return smoothed;
}

function walkTo(x,z,faceTravel=false) {
  if (!onLevel()) return false;
  const from=new THREE.Vector2(camera.position.x/unit,camera.position.z/unit);
  const path=findPath(floor,from,new THREE.Vector2(x,z));
  if (!path) {
    locationLabel.textContent=`${floor+1}階 · 通れる床をタップ`;
    return false;
  }
  resetMotion();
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
  return true;
}

function turnTowards(target,dt) {
  const angle=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw));
  const desired=THREE.MathUtils.clamp(angle*4.2,-1.38,1.38);
  turnRate+=(desired-turnRate)*(-Math.expm1(-dt/.075));
  yaw+=THREE.MathUtils.clamp(turnRate*dt,-Math.abs(angle),Math.abs(angle));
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

function doorFraction(door,x,z,next) {
    const horizontal=door.dir==='h';
    const from=horizontal?z:x, to=horizontal?next.y:next.x;
    if (Math.abs(to-from)<0.00001) return null;
    const fraction=(door.fixed-from)/(to-from);
    if (fraction<0||fraction>1) return null;
    const along=THREE.MathUtils.lerp(horizontal?x:z,horizontal?next.x:next.y,fraction);
    return along<door.start||along>door.end?null:fraction;
}

function waitForRouteDoor(next) {
  const x=camera.position.x/unit,z=camera.position.z/unit;
  const length=Math.hypot(next.x-x,next.y-z)*unit;
  let crossing=null;
  let nearest=Infinity;
  for (const door of doors) {
    if (!door.passage||door.floor!==floor) continue;
    if(door.sash&&Math.abs(z-door.fixed)<21&&doorFraction(door,x,z,next)!==null)clearCurtain(door);
    if(door.amount>=0.99)continue;
    const fraction=doorFraction(door,x,z,next);
    if(fraction===null) continue;
    const distance=length*fraction;
    if (distance>=nearest) continue;
    crossing=door;
    nearest=distance;
  }
  if (!crossing||nearest>0.76) return false;
  crossing.target=1;
  if (nearest>0.25) return false;
  locationLabel.textContent=`${crossing.label}を開いています`;
  return true;
}

function followRoute(dt) {
  if (route.length) {
    const next=route[0];
    const x=camera.position.x/unit,z=camera.position.z/unit;
    const dx=next.x*unit-camera.position.x, dz=next.y*unit-camera.position.z;
    const d=Math.hypot(dx,dz);
    const turn=routeFacing&&d>0.015?turnTowards(routeHeading(),dt):0;
    if (waitForRouteDoor(next)){travelSpeed=0;return;}
    const speed=(floor===0&&camera.position.z>215*unit&&camera.position.x<48*unit?1.16:1.85)*(1-0.78*THREE.MathUtils.smoothstep(turn,0.45,1.9));
    const limit=route.length===1?Math.min(speed,Math.sqrt(7*d)):speed;
    travelSpeed+=(limit-travelSpeed)*(-Math.expm1(-dt/.105));
    const step=Math.min(travelSpeed,limit)*dt;
    if (d<=step) {
      camera.position.x=next.x*unit;
      camera.position.z=next.y*unit;
      route.shift();
      if (!route.length&&!autoStair) locationLabel.textContent=`${floor+1}階`;
    } else {
      camera.position.x+=dx*step/d;
      camera.position.z+=dz*step/d;
    }
    recordPassage(x,z,camera.position.x/unit,camera.position.z/unit);
    if(floor===0)camera.position.y=eye+entryHeight(camera.position.x/unit,camera.position.z/unit);
  } else if (autoStair) {
    const stair=autoStair;
    const [low,high]=flights[stair.flight];
    stair.progress=Math.min(1,stair.progress+dt/2.22);
    const z=THREE.MathUtils.lerp(stair.start,stair.finish,THREE.MathUtils.smoothstep(stair.progress,0,1));
    const y=(stair.flight+THREE.MathUtils.clamp((low-z)/(low-high),0,1))*rise;
    camera.position.set(133*unit,eye+y,z*unit);
    const direction=stair.destination===stair.flight+1?0:Math.PI;
    turnTowards(direction,dt);
    const tilt=Math.sin(Math.PI*stair.progress)*(direction===0?0.55:-0.69);
    pitch+=(tilt-pitch)*(1-Math.exp(-dt*5));
    camera.rotation.set(pitch,yaw,0);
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
  if (curtainTap(hit))return;
  if (!hit) return;
  const {targetFloor,flight,door}=hit.object.userData;
  if (door && door.floor===floor && hit.distance<3.65) {
    const closing=door.target===1;
    if(door.basket&&!closing&&camera.position.x/unit>21&&camera.position.x/unit<41&&camera.position.z/unit>94){
      locationLabel.textContent='少し下がって食洗機を開けてください';return;
    }
    if(door.shoe&&!closing&&camera.position.x/unit<23&&camera.position.z/unit>194&&camera.position.z/unit<237){
      locationLabel.textContent='少し下がって下駄箱を開けてください';return;
    }
    const cross=door.dir==='h'?camera.position.z/unit:camera.position.x/unit;
    const length=door.dir==='h'?camera.position.x/unit:camera.position.z/unit;
    if (closing && door.passage && Math.abs(cross-door.fixed)<7 && length>door.start-3 && length<door.end+3) return;
    if(door.closer){door.closer.delay=null;door.closer.closing=false;}
    if(door.sash&&!closing)clearCurtain(door);
    door.target=closing?0:1;
    if (door.partner) door.partner.target=door.target;
    const arrival=door.enter;
    const openingFromOutside=arrival && (cross-door.fixed)*
      ((door.dir==='h'?arrival[1]:arrival[0])-door.fixed)<0;
    doorArrival=!closing&&openingFromOutside?door:null;
    route=[];
    autoStair=null;
    locationLabel.textContent=door.shoe?door.label+(closing?'を閉じました':'・棚タップで閉じる'):door.label;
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
  const density=Math.min(2,window.devicePixelRatio||1);
  const widthPixels=Math.round(map.clientWidth*density);
  const heightPixels=Math.round(map.clientHeight*density);
  if (!widthPixels||!heightPixels) return;
  if (map.width!==widthPixels||map.height!==heightPixels) {
    map.width=widthPixels;
    map.height=heightPixels;
  }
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
  const x=left+camera.position.x/unit*scale, y=Math.min(map.height-8,camera.position.z/unit*scale);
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
    if (takeStairs(floor+1)) dismissMobilePanel();
    else mapHint.textContent='階段まで通れる場所を先に選んでください';
    return;
  }
  // Utility labels and wall edges often lie just off the walkable surface.
  const candidates=[new THREE.Vector2(x,z)];
  for (let r=3;r<=14;r+=3) for (let i=0;i<8;i++) {
    candidates.push(new THREE.Vector2(x+r*Math.cos(i*Math.PI/4),z+r*Math.sin(i*Math.PI/4)));
  }
  for (const p of candidates) if (walkable(floor,p.x,p.y,3.05,true) && walkTo(p.x,p.y,true)) {
    dismissMobilePanel();
    return;
  }
  mapHint.textContent='通れる床をタップしてください';
}

function installControls() {
  const canvas=renderer.domElement;
  map.addEventListener('click',tapMap);
  for (const button of mobilePanels) button.addEventListener('click',()=>{
    const name=button.dataset.mobilePanel;
    setMobilePanel(document.body.dataset.panel===name?'':name);
  });
  for (const button of document.querySelectorAll('[data-close-sheet], #sheet-backdrop')) {
    button.addEventListener('click',()=>{
      const opener=mobilePanels.find(item=>item.dataset.mobilePanel===document.body.dataset.panel);
      dismissMobilePanel();
      opener?.focus({preventScroll:true});
    });
  }
  mobileUi.addEventListener('change',()=>setMobilePanel());
  wideToggle.addEventListener('click',()=>{
    const wide=document.body.classList.toggle('wide-view');
    wideToggle.setAttribute('aria-pressed',String(wide));
    wideToggle.textContent=wide?'全面表示':'横長表示';
    dismissMobilePanel();
    wideToggle.blur();
  });
  function showViewOnly(active) {
    dismissMobilePanel();
    document.body.classList.toggle('view-only',active);
    viewToggle.setAttribute('aria-pressed',String(active));
    viewToggle.textContent=active?'操作を表示':'鑑賞';
  }
  viewToggle.addEventListener('click',()=>{
    showViewOnly(!document.body.classList.contains('view-only'));
    viewToggle.blur();
  });
  document.querySelector('#mobile-view').addEventListener('click',()=>showViewOnly(true));
  window.addEventListener('keydown',event=>{
    if (framed||curtainDialog.open||event.key!=='Escape') return;
    if (document.body.classList.contains('view-only')) showViewOnly(false);
    else dismissMobilePanel();
  });
  mapToggle.addEventListener('click',()=>{
    if (mobileUi.matches) {
      setMobilePanel(document.body.dataset.panel==='map'?'':'map');
      return;
    }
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
        const dx=(event.clientX-finger.x)*.0042,dy=(event.clientY-finger.y)*.0042;
        // Apply most of the drag immediately and ease only the last fraction.
        yaw+=dx*.72;
        pitch=THREE.MathUtils.clamp(pitch+dy*.72,-1.43,1.43);
        pendingLook.x+=dx*.28;pendingLook.y+=dy*.28;
        routeFacing=false;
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
    if (framed||curtainDialog.open||!/^(Key[WASD]|Arrow(Up|Left|Down|Right))$/.test(event.code) ||
        /SELECT|BUTTON|SUMMARY|INPUT/.test(event.target.tagName)) return;
    event.preventDefault();
    route=[]; autoStair=null;
    keys.add(event.code);
  });
  window.addEventListener('keyup',event=>keys.delete(event.code));
  window.addEventListener('blur',()=>{keys.clear();resetMotion();});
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
  levels.forEach((button,i)=>button.addEventListener('click',()=>{switchFloor(i); dismissMobilePanel(); button.blur();}));
  roomSelect.addEventListener('change',()=>{
    if (roomSelect.value==='') return;
    const index=Number(roomSelect.value);
    const [name,x,z]=rooms[floor][index];
    if (name==='トイレ'||name==='浴室') {
      const door=doors.find(item=>item.floor===floor&&item.enter?.[0]===x&&item.enter[1]===z);
      if (door?.amount<1) {
        door.target=1;
        doorArrival=door;
        route=[];
        autoStair=null;
      } else walkTo(x,z,true);
    } else go(floor,index);
    dismissMobilePanel();
    roomSelect.blur();
  });
  document.querySelector('#light').addEventListener('change',event=>{setLight(event.target.value); dismissMobilePanel(); event.target.blur();});
}

// Capture after a change of room or lighting. A fallback sky prevents a
// probe from sampling itself. Blend successive prefiltered environments.
let captureRoom=null,fadeRoom=null,reflectionRevision=0;
function configureProbe(){
  if(!renderer.capabilities.isWebGL2||!renderer.extensions.has('EXT_color_buffer_float')) return;
  const size=mobileUi.matches?64:128;
  const target=new THREE.WebGLCubeRenderTarget(size,{type:THREE.HalfFloatType,depthBuffer:true});
  const probe=new THREE.CubeCamera(.065,43,target);
  const pmrem=new THREE.PMREMGenerator(renderer);
  const mirrors=scene.children.filter(o=>o.isReflector);
  const lastPosition=new THREE.Vector3(Infinity,Infinity,Infinity);
  const stage=new THREE.Scene(),lens=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const uniforms={before:{value:null},after:{value:null},factor:{value:1}};
  stage.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms,toneMapped:false,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'varying vec2 v;uniform sampler2D before,after;uniform float factor;void main(){gl_FragColor=mix(texture2D(before,v),texture2D(after,v),factor);}'
  })));
  const captures=[null,null];
  let active=0,display=null,revision=-1,fadeStart=-Infinity;
  fadeRoom=now=>{
    if(!display||fadeStart===-Infinity)return false;
    uniforms.factor.value=THREE.MathUtils.smoothstep(now-fadeStart,0,230);
    renderer.setRenderTarget(display);renderer.render(stage,lens);renderer.setRenderTarget(null);
    if(uniforms.factor.value>=1)fadeStart=-Infinity;
    return true;
  };
  captureRoom=now=>{
    if(fadeStart!==-Infinity)return false;
    if(revision===reflectionRevision&&camera.position.distanceToSquared(lastPosition)<1.0) return false;
    const boardHeight=boardReflection.boardPlane.value.x;
    boardReflection.boardPlane.value.x=-100;
    const prior=mirrors.map(m=>m.visible);
    for(const m of mirrors) m.visible=false;
    for(const m of reflective) m.envMap=null;
    try{
      probe.position.copy(camera.position);
      probe.update(renderer,scene);
      active=1-active;
      const filtered=captures[active]=pmrem.fromCubemap(target.texture,captures[active]);
      if(!display){
        display=new THREE.WebGLRenderTarget(filtered.width,filtered.height,{type:THREE.HalfFloatType,depthBuffer:false});
        display.texture.mapping=THREE.CubeUVReflectionMapping;
      }
      uniforms.before.value=captures[1-active]?.texture||filtered.texture;
      uniforms.after.value=filtered.texture;
      fadeStart=now;
      revision=reflectionRevision;
      lastPosition.copy(camera.position);
    } finally {
      boardReflection.boardPlane.value.x=boardHeight;
      for(const [i,m] of mirrors.entries()) m.visible=prior[i];
      for(const m of reflective) m.envMap=display?.texture??null;
    }
    return true;
  };
}

let skyTimer;
function refreshSky(){
  if(!renderer.capabilities.isWebGL2||!renderer.extensions.has('EXT_color_buffer_float')) return;
  const apply=()=>{
    const old=scene.environment;
    scene.environment=skyEnvironment();
    old?.dispose();
    if(old){reflectionRevision++;renderer.shadowMap.needsUpdate=true;}
  };
  clearTimeout(skyTimer);
  if(!scene.environment)apply();else skyTimer=setTimeout(apply,140);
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
  // Bright window-shaped highlights for polished fittings.
  ctx.fillStyle='#fffdf5';
  for(const x of [12,75,183,218]) for(let i=0;i<3;i++) ctx.fillRect(x+i*6,45,5,22);
  const texture=new THREE.CanvasTexture(sky);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.mapping=THREE.EquirectangularReflectionMapping;
  return texture;
}

// Only physical steps count. Room jumps and photo views never arm a closer.
function recordPassage(x,z,nx,nz){
  if(floor!==0)return;
  for(const d of closers){
    if(d.target && doorFraction(d,x,z,{x:nx,y:nz})!==null)d.closer.delay=2;
  }
}

function updateClosers(dt){
  for(const d of closers){
    const c=d.closer;
    if(c.delay===null&&!c.closing)continue;
    const x=camera.position.x/unit,z=camera.position.z/unit;
    const across=(d.dir==='h'?z:x)-d.fixed;
    const along=d.dir==='h'?x:z;
    // Both leaves swing toward positive plan coordinates.
    const occupied=floor===0&&along>d.start-6&&along<d.end+6&&across>-7&&across<d.width+6;
    if(c.closing){
      if(d.amount===0){c.closing=false;continue;}
      if(occupied||d.target){d.target=1;c.closing=false;c.delay=2;}
    }else if(!d.target){
      c.delay=null;
    }else if(occupied){
      c.delay=2;
    }else if((c.delay-=dt)<=0){
      c.delay=null;c.closing=true;d.target=0;
    }
  }
}

function advanceDoors(dt) {
  updateClosers(dt);
  let animated=false;
  for (const door of doors) if (door.amount!==door.target) {
    const difference=door.target-door.amount;
    door.amount+=Math.sign(difference)*Math.min(Math.abs(difference),dt*(door.basket?1.32:door.closer?.closing?1/1.35:door.sash?2.52:door.shoe?1.75:door.label.includes('玄関')?1.45:2.9));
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

  renderer.outputColorSpace=THREE.SRGBColorSpace;
  if(!renderer.capabilities.isWebGL2||!renderer.extensions.has('EXT_color_buffer_float')) scene.environment=daylightReflections();
  optimizeHouse();
  configureProbe();
  if (!renderer.extensions.has('EXT_color_buffer_float') &&
      !renderer.extensions.has('EXT_color_buffer_half_float')) {
    for (const object of scene.children) if (object.isReflector) {
      object.getRenderTarget().texture.type=THREE.UnsignedByteType;
    }
  }
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.02;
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
  daylight.shadow.normalBias=0.013;
  daylight.shadow.bias=-0.00015;
  scene.add(daylight,daylight.target);
  const resize=()=>{
    const width=view.clientWidth,height=view.clientHeight;
    if (!width||!height) return;
    const rad=THREE.MathUtils.degToRad;
    const deg=THREE.MathUtils.radToDeg;
    const zoom=Math.tan(rad(camera.fov)/2)/Math.tan(rad(baseFov)/2);
    camera.aspect=width/height;
    if(framed){
      camera.fov=framed.fov;
      camera.setViewOffset(camera.aspect,1,0,.5-framed.horizon,camera.aspect,1);
    }else{
      baseFov=THREE.MathUtils.clamp(deg(2*Math.atan(Math.tan(rad(90)/2)/camera.aspect)),38,88);
      setFov(deg(2*Math.atan(Math.tan(rad(baseFov)/2)*zoom)));
    }
    const preset=profiles[quality];
    // Fit the device once per viewport, never lower resolution during motion.
    const ratio=Math.min(window.devicePixelRatio,preset.dpr,Math.sqrt(preset.limit/(width*height)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(width,height,false);
    renderer.shadowMap.needsUpdate=true;
  };
  qualityInput.addEventListener('change',()=>{
    quality=qualityInput.value;
    try{localStorage.setItem('tour-quality',quality);}catch{}
    selectSolarFilter(0);setLight(selectedMode);resize();qualityInput.blur();
  });
  new ResizeObserver(resize).observe(view);
  resize();
  setupCurtains();
  installFrames(resize);
  installControls();
  installSunControls();
  selectSolarFilter(0);
  const film=filmPipeline();
  const reflectFloor=film?floorCapture():null;
  setLight(document.querySelector('#light').value);
  go(0,rooms[0].length-1);
  locationLabel.textContent='玄関ポーチ · 扉をタップ';
  let last=performance.now();
  let previousFrame="",probeAfter=0,lastProbe=-Infinity;
  renderer.setAnimationLoop(now=>{
    const dt=Math.min((now-last)/1000,0.04);
    if(!framed&&!curtainDialog.open){
      lookStep(dt);
      if (route.length||autoStair) followRoute(dt); else move(dt);
      if (!mapPanel.hidden) drawMap();
    }
    last=now;
    const frame=[camera.position.x,camera.position.y,camera.position.z,yaw,pitch,camera.fov,camera.aspect].join(',');
    const animated=!framed&&advanceDoors(dt);
    if(dirtyContacts)refreshContacts();
    if (animated) {
      reflectionRevision++;
      renderer.shadowMap.needsUpdate=true;
    }
    const reset=renderer.shadowMap.needsUpdate;
    const moved=frame!==previousFrame;
    if(moved||reset)probeAfter=now+90;
    const fading=fadeRoom?.(now)||false;
    const due=now>=probeAfter||(moved&&quality!=='light'&&now-lastProbe>650);
    let captured=false;
    if(captureRoom&&due&&!fading&&!animated&&!reset&&now-lastProbe>260){
      captured=captureRoom(now);
      if(captured){lastProbe=now;fadeRoom(now);}
      if(now>=probeAfter)probeAfter=Infinity;
    }
    const reflected=reflectFloor?.(now,moved,reset);
    const changed=moved||reset||fading||captured||reflected;
    if(film)film.render(now,changed,reset);
    else if(changed)renderer.render(scene,camera);
    if (changed) {
      previousFrame=frame;
      if (!view.dataset.ready) {
        view.dataset.ready='true';
        window.sagamidaiLoading?.ready();
        window.dispatchEvent(new Event('sagamidai-ready'));
      }
    }
  });
}

// Give the initial HTML loading screen a paint before starting WebGL.
requestAnimationFrame(()=>requestAnimationFrame(async()=>{
  try { await Promise.all(textureJobs); start(); }
  catch (error) {
    console.error(error);
    window.sagamidaiLoading?.fail();
  }
}));
