// Distances in metres, with +Z facing the road. Approximate envelopes inferred
// from the street and balcony photos. These are not surveyed lot boundaries.
const neighbors=[
  [-9.2,-1,-2.25,11.6,6.30,0xebe0a2], [7.08,.55,14.2,11.1,5.52,0xe3dac3],
  [-4.3,-10.8,3.2,-2.65,5.7,0xe5e1d8],[4.3,-11,11.4,-3.2,5.45,0xc5c4bd],
  [-11,20.1,-4.9,28,5.8,0xf1dca9],[-3.6,20.0,3.9,28,5.15,0xb7c9d1],
  [5.1,20.5,11.4,28,5.42,0xe4c9b5],[12.8,19,20,26,5.9,0xd3cfbf],
  [-17,1,-11,10,6,0xd2c5ac],[15.7,1,22,12,5.55,0xc5b7a7]
];
const nightWindows=[];
let showNeighbors=true;
function blockedSky(x,y,z,dx,dy,dz){
  const ix=1/(dx||1e-7),iz=1/(dz||1e-7);
  for(const [a,b,c,d,h] of neighbors){
    if(y>h+.7) continue;
    const tx=(a-x)*ix,ux=(c-x)*ix,tz=(b-z)*iz,uz=(d-z)*iz;
    const t=Math.max(0,Math.min(tx,ux),Math.min(tz,uz));
    if(t<Math.min(Math.max(tx,ux),Math.max(tz,uz))&&y+t*dy<h+.32) return true;
  }
  return false;
}
function windowSky(horizontal,line,u,height){
  if(!showNeighbors) return 1;
  let total=0,open=0;
  for(let i=-5;i<=5;i++) for(let j=0;j<8;j++){
    const az=i*.265,el=(j+.5)*Math.PI/16;
    const inward=(line===0?-1:1)*Math.cos(az),cross=Math.sin(az);
    const w=Math.cos(az)*Math.cos(el)**2;
    total+=w;
    if(!blockedSky((horizontal?u:line)*unit,height,(horizontal?line:u)*unit,
      horizontal?cross:inward,Math.tan(el),horizontal?inward:cross)) open+=w;
  }
  return .31+.69*open/total;
}
function buildNeighborhood(){
  const group=new THREE.Group();
  group.name='周辺環境（推定）';
  scene.add(group);
  let seed=48312;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Batch repeated details by geometry to keep mobile draw calls bounded.
  const batches=new Map(),dummy=new THREE.Object3D();
  function put(shape,col,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    if(!batches.has(shape)) batches.set(shape,[]);
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);
    dummy.rotation.set(rx,ry,rz);dummy.updateMatrix();
    batches.get(shape).push([dummy.matrix.clone(),new THREE.Color(col)]);
  }
  const block=(...args)=>put('box',...args);
  const dark=0x454548,edge=0xeeeae0,glass=0x627681;
  const roofColors=[0x575a60,0x645752,0x53616d,0x896962,0x727a74,0x44484b];
  const roadStart=14.85,roadEnd=roadStart+3.8;
  block(0x777676,2,-.278,(roadStart+roadEnd)/2,49,.12,3.8);
  for(const z of [roadStart,roadEnd]){
    block(0xb9b7b0,2,-.219,z,49,.018,.24);
    for(let x=-19;x<=23;x+=.9)block(0x726f67,x,-.208,z,.012,.004,.235);
  }
  block(0xc4bbaa,2.8,-.574,12.32,7.3,.05,5.04);
  for(const x of [-.52,1.84,5.67])block(0x928978,x,-.546,12.42,.014,.005,4.6);
  // Steps, tiled gate pier and slatted frontage.
  for(const x of [-.89,6.24])block(0xa2998f,x,-.4,12.28,.17,.36,5.02);
  block(0x988875,2.8,-.398,14.72,7.3,.36,.12);
  for(let j=-3;j<9;j++) for(let i=0;i<4;i++)
    block(0xb19a88,1.5+i*.215+(j%2)*.03,-.15+j*.122,14.45,.211,.119,.34);
  block(dark,1.82,.726,14.275,.4,.045,.05);
  for(let i=0;i<18;i++)block(0x514742,.13+i*.066,.22,14.45,.018,.88,.029);
  for(const h of [-.12,.57])block(dark,.69,h,14.45,1.18,.03,.045);
  for(const x of [-.89,6.24]){
    const top=x<0?.52:1.27;
    block(0xaaa69c,x,(top-.23)/2,7.28,.16,top+.23,14.9);
    block(0x807d74,x,top,7.28,.2,.065,14.9);
    for(let h=.01;h<top;h+=.21) block(0x797771,x,h,7.28,.166,.009,14.88);
    for(let j=0;j<35;j++)block(0x96938b,x,(top-.23)/2,j*.425,.166,top+.2,.008);
    if(x<0){
      for(let i=0;i<99;i++)block(edge,x,.841,i*.148,.034,.66,.025);
      block(edge,x,1.17,7.25,.055,.061,14.7);
    }
  }
  // Roof and wall lines remain distinct from the distant silhouette.
  for(let i=0;i<13;i++){
    const x=-24+4*i,h=5+rand()*5;
    block([0xbcb7b0,0xa2a4a1,0xcac8c0][i%3],x,h/2,28.6,3.95,h,2.7);
    block(0x656368,x,h,28.6,4.14,.19,3.04);
    for(let j=0;j<4;j++)block(glass,x-1.36+j*.91,h-1.02,27.19,.6,.84,.12);
  }
  for(const [n,[a,b,c,d,h,color]] of neighbors.entries()){
    const w=c-a,l=d-b,x=(a+c)/2,z=(b+d)/2;
    put('siding',color,x,(h-.27)/2,z,w,h+.27,l);
    block(0xa29d94,x,-.025,z,w+.06,.42,l+.06);
    block(edge,x,h-.10,z,w+.52,.19,l+.52);
    const roof=roofColors[n%6],slope=n===0 ? .035 : .24+(n%4)*.052;
    put('gable',color,x,h-.024,z,w,(w+.74)*Math.tan(slope)/2,l);
    if(n!==0){
      const ax=x+w*.23;
      put('pipe',dark,ax,h+1.4,z-.9,.019,2.8,.019);
      block(dark,ax,h+2.56,z-.9,1.16,.025,.025);
      for(let j=0;j<7;j++)block(dark,ax-.48+j*.15,h+2.56,z-.9,.013,.013,.62-j*.055);
    }
    for(const s of [-1,1]){
      put('roof',roof,x+s*(w+.74)/4,h+(w+.74)*Math.tan(slope)/4,z,(w+.78)/2/Math.cos(slope),.134,l+.78,0,0,-s*slope);
      block(roof,x+s*(w+.8)/2,h-.064,z,.085,.089,l+.8);
    }
    block(roof,x,h+(w+.74)*Math.tan(slope)/2+.04,z,.21,.14,l+.94);
    for(const s of [-1,1]){
      put('pipe',0x8c8780,x+s*(w/2+.038),h/2,d-.32,.038,h,.038);
      block(dark,x+s*(w/2+.32),h-.016,z,.095,.09,l+.8);
    }
    function windowAt(cx,cz,cy,span,side,sign){
      function detail(col,offset,up,out,width,height,depth){
        put(col===glass&&(n+Math.round(cx+cz+cy*3))%3===0?'lit':'box',col,cx+(side?out*sign:offset),cy+up,cz+(side?offset:out*sign),
          side?depth:width,height,side?width:depth);
      }
      detail(dark,0,0,.018,span+.1,1.23,.055);
      detail(glass,0,0,.053,span,1.14,.026);
      for(let j=0;j<5;j++) detail(0x89969a,0,.45-.21*j,.072,span,.018,.014);
      detail(dark,0,0,.078,.048,1.14,.03);
      detail(0x746e63,0,.661,.09,span+.32,.055,.28);
      detail(edge,0,-.632,.046,span+.17,.066,.13);
    }
    for(const y of [1.24,h-1.36]){
      for(const shift of [-.24,.24]){
        windowAt(x+w*shift,b>14?b:d,y,1.69,false,b>14?-1:1);
        windowAt(x>3?a:c,z+l*shift,y,1.01,true,x>3?-1:1);
      }
    }
    if(n===1||b>14){
      const front=b>14?b-.42:d+.42;
      block(0xbab0a1,x,h-2.52,front,w*.79,.15,.92);
      for(const height of [h-2.4,h-1.48])block(dark,x,height,front+(b>14?-.42:.42),w*.79,.05,.06);
      for(let j=0;j<=24;j++)block(dark,x+w*.79*(j/24-.5),h-1.94,front+(b>14?-.42:.42),.032,.95,.034);
    }
    if(n===0){
      for(let j=0;j<3;j++){
        block(0xc5bca1,c+.16,2.27,1+j*3.3,.32,.56,.78);
        for(let i=0;i<6;i++)block(0x877e69,c+.33,2.14+i*.056,1+j*3.3,.018,.016,.63);
      }
    }
  }
  // Cross-street boundary, gates and planting beds.
  for(const x of [-6.1,.34,8.1]){
    block(0xb4b3ab,x,.18,19.18,3.9,.81,.17);
    for(let i=0;i<19;i++)block(0x685e58,x-1.89+i*.21,.93,19.18,.047,.71,.036);
    for(const y of [.65,1.27])block(0x685e58,x,y,19.18,3.89,.04,.04);
    for(let j=0;j<27;j++){
      put('crown',j%2?0x627349:0x788556,x-1.96+rand()*3.92,.74+rand()*.33,19.52,.34,.39,.29,rand()*3);
    }
  }
  // Utility pole and overhead cables at the road edge.
  const poleX=-1.17,poleZ=14.55;
  put('pipe',0x808077,poleX,4.74,poleZ,.167,10,.167);
  for(let i=0;i<4;i++){
    const h=5.58+i*.94;
    block(dark,poleX,h,poleZ,.079,.089,1.5);
    put('pipe',dark,poleX,h-.08,poleZ,.18,.056,.18);
    for(const side of [-1,1])for(let j=-10;j<10;j++){
      const t=j+.5;
      block(dark,poleX+t*1.8,h+.1-.53*(1-t*t/100),poleZ+side*.54,1.805,.018,.018,0,0,t*.00588);
    }
  }
  // Layered foliage at the position of the crown visible across the road.
  for(const [x,z,r,h] of [[1.25,19.55,1.5,3.85],[-6.4,19.5,1.2,2.4],[8.3,19.4,1.15,2.8]]){
    put('pipe',0x574334,x,h*.42,z,.083,h,.083);
    for(let j=0;j<36;j++){
      const a=rand()*6.28,m=rand()*r,cy=h+(rand()-.5)*1.9;
      const cx=x+m*Math.cos(a),cz=z+m*.59*Math.sin(a);
      const clr=[0x425737,0x677642,0x526e44,0x738850][j%4];
      put('crown',clr,cx,cy,cz,.31,.33,.25,a);
      for(let i=0;i<42;i++)put('leaf',clr,cx+rand()-.5,cy+rand()-.5,cz+rand()-.5,.16,.045,.095,rand()*3,a,rand()*3);
    }
  }
  // Foliage seen through the LDK side sash. Its height and depth are
  // approximate. Use the same instanced batches as the street planting.
  const trunk=0x655444;
  put('pipe',trunk,6.65,1.02,7.68,.022,2.54,.022);
  for(let j=0;j<18;j++){
    const u=j/18,side=j%2?1:-1;
    const len=.32+.31*rand(),angle=side*(.56+rand()*.57);
    const y=1.02+u*1.24,z=7.68;
    put('pipe',trunk,6.65,y+len*Math.cos(angle)*.5,z+len*Math.sin(angle)*.5,.005,len,.005,angle);
    for(let n=0;n<6;n++){
      const t=len*(.55+rand()*.45),cx=6.65+(rand()-.5)*.39;
      const cy=y+t*Math.cos(angle),cz=z+t*Math.sin(angle);
      const shade=[0x527043,0x798e50,0x50683a,0x8b9e61][(n+j)%4];
      for(let k=0;k<7;k++){
        const a=k*2.4+angle;
        put('leaf',shade,cx+.073*Math.cos(a),cy+rand()*.113,cz+.084*Math.sin(a),
            .059,.009,.024,rand(),-a,.15+rand()*.67);
      }
    }
  }
  const triangle=new THREE.Shape();
  triangle.moveTo(-.5,0);triangle.lineTo(0,1);triangle.lineTo(.5,0);triangle.closePath();
  const gable=new THREE.ExtrudeGeometry(triangle,{depth:1,bevelEnabled:false});
  gable.translate(0,0,-.5);
  const geo={lit:new THREE.BoxGeometry(),gable,siding:new THREE.BoxGeometry(),roof:new THREE.BoxGeometry(),box:new THREE.BoxGeometry(),pipe:new THREE.CylinderGeometry(1,1,1,12),crown:new THREE.IcosahedronGeometry(1,1),leaf:new THREE.OctahedronGeometry(1)};
  for(const [name,items] of batches){
    const surface=new THREE.MeshStandardMaterial({roughness:.84,envMapIntensity:.33});
    if(name==='lit'){
      surface.emissive.set('#ffd6a1');surface.emissiveIntensity=0;nightWindows.push(surface);
    }
    if(name==='roof'||name==='siding'){
      const roof=name==='roof',maps=roof?surfaces.stone:surfaces.wall;
      surface.customProgramCacheKey=()=>name;
      surface.onBeforeCompile=shader=>{
        shader.uniforms.siteColor={value:maps.color};
        shader.uniforms.siteRough={value:maps.rough};
        shader.vertexShader='varying vec2 siteUV;\n'+shader.vertexShader.replace('#include <project_vertex>',`
          vec3 localMetres=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
          siteUV=${roof?'localMetres.zx':'vec2(abs(normal.x)>.5?localMetres.z:localMetres.x,localMetres.y)'};
          #include <project_vertex>
        `);
        shader.fragmentShader='varying vec2 siteUV; uniform sampler2D siteColor,siteRough;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 uvM=siteUV*.78;
          float course=siteUV.y*${roof?'3.6':'6.'};
          float fw=max(.001,fwidth(course));
          float seam=(1.-smoothstep(.012,.027+fw*.5,abs(fract(course)-.5)))*min(1.,.05/fw);
          diffuseColor.rgb*=mix(vec3(1.),texture2D(siteColor,uvM).rgb/.687,.32)*(1.-seam*.31);
        `).replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(${roof?'.52':'.81'}+.35*(texture2D(siteRough,uvM).g-.75)+.12*seam,.3,1.);
        `);
      };
    }
    if(name==='box'||name==='gable'){
      // World-space siding and aggregate, independent of the instance scale.
      surface.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 vSite;\n'+shader.vertexShader.replace('#include <project_vertex>',`
          vSite=(instanceMatrix*vec4(transformed,1.)).xyz;
          #include <project_vertex>
        `);
        shader.fragmentShader='varying vec3 vSite;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float seed=fract(52.982*fract(dot(floor(vSite*145.),vec3(.06711,.00584,.0427))));
          float joint=1.-smoothstep(.008,.028+fwidth(vSite.y)*4.,abs(fract(vSite.y*6.)-.5));
          float lines=vSite.y>0.0?joint*.08:0.;
          diffuseColor.rgb*=(1.+(.16*seed-.08)*(1.-smoothstep(.003,.025,length(fwidth(vSite))))-lines)*(.73+.27*smoothstep(-.25,1.,vSite.y));
        `);
      };
    }
    // The trees are separated by several metres. A single bounding sphere
    // would submit every leaf even when only one tree is at the edge of view.
    const clusters=new Map();
    for(const item of items){
      const x=item[0].elements[12];
      const key=name==='leaf'||name==='crown'?(item[0].elements[14]<12?3:x< -2?0:x<5?1:2):0;
      if(!clusters.has(key))clusters.set(key,[]);
      clusters.get(key).push(item);
    }
    for(const cluster of clusters.values()){
      const mesh=new THREE.InstancedMesh(geo[name],surface,cluster.length);
      cluster.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
      mesh.castShadow=name!=='leaf';mesh.receiveShadow=true;
      mesh.raycast=()=>{};
      group.add(mesh);
    }
  }
  return group;
}
