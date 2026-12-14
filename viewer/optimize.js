// Each greedy rectangle covers only exposed cells in the same plane and with
// the same normal. The union, its openings and the world-space UVs are unchanged.
function wallRectangles(axes,cells,step){
  const pos=[],uv=[],index=[];
  for(let k=0;k<3;k++){
    const a=(k+1)%3,b=(k+2)%3;
    const w=axes[a].length-1,h=axes[b].length-1,mask=new Int8Array(w*h);
    for(let plane=0;plane<axes[k].length;plane++){
      for(let v=0;v<h;v++)for(let u=0;u<w;u++){
        const p=step[k]*plane+step[a]*u+step[b]*v;
        mask[v*w+u]=(plane?cells[p-step[k]]:0)-cells[p];
      }
      for(let v=0;v<h;v++)for(let u=0;u<w;u++){
        const sign=mask[v*w+u];
        if(!sign)continue;
        let right=u+1,end=v+1;
        while(right<w&&mask[v*w+right]===sign)right++;
        rows:while(end<h){
          for(let i=u;i<right;i++)if(mask[end*w+i]!==sign)break rows;
          end++;
        }
        for(let j=v;j<end;j++)mask.fill(0,j*w+u,j*w+right);
        const base=pos.length/3,q=[];
        q[k]=axes[k][plane];
        for(const [s,t] of [[u,v],[right,v],[right,end],[u,end]]){
          q[a]=axes[a][s];q[b]=axes[b][t];
          pos.push(...q);
          uv.push((k===0?q[2]:q[0])/finishes.wallpaper.size[0],(k===1?q[2]:q[1])/finishes.wallpaper.size[1]);
        }
        for(const i of sign>0?[0,1,2,0,2,3]:[0,2,1,0,3,2])index.push(base+i);
      }
    }
  }
  return {pos,uv,index};
}

// Only opaque, immobile, square-edged boxes may cover faces. Leave moving
// parts, glass, curves, floor picking targets and shadow-only geometry intact.
function removeBuriedFaces(){
  const boxes=scene.children.filter(m=>m.isMesh&&m.geometry.type==='BoxGeometry'&&
    m.geometry.attributes.position.count===24&&!m.material.transparent&&
    !m.userData.door&&!m.rotation.x&&!m.rotation.y&&!m.rotation.z);
  const solids=boxes.map(m=>new THREE.Box3().setFromObject(m));
  boxes.forEach((m,i)=>{
    if(m.userData.flight!==undefined||m.userData.targetFloor!==undefined)return;
    const box=solids[i],g=m.geometry,indices=[];
    for(let face=0;face<6;face++){
      const key='xyz'[face>>1],sign=face%2?-1:1;
      const x=sign>0?box.max[key]:box.min[key];
      const buried=solids.some((other,j)=>{
        if(j===i||!boxes[j].castShadow)return false;
        if(other.min[key]>x+1e-6||other.max[key]<x-1e-6)return false;
        if(sign>0?other.max[key]<=x+.0001:other.min[key]>=x-.0001)return false;
        for(const s of 'xyz')if(s!==key&&(other.min[s]>box.min[s]+1e-6||other.max[s]<box.max[s]-1e-6))return false;
        return true;
      });
      if(!buried)indices.push(...g.index.array.subarray(face*6,face*6+6));
    }
    if(!indices.length){scene.remove(m);g.dispose();}
    else if(indices.length!==36){g.clearGroups();g.setIndex(indices);}
  });
}

// Retain indexing so batching does not duplicate vertices. Keep spatial groups
// small enough to let frustum culling work in narrow rooms and stairwells.
function batchRigid(parent,door=null){
  const buckets=new Map();
  for(const m of parent.children){
    if(!m.isMesh||m.isInstancedMesh||m.isReflector||m.material.transparent||
      m===skyDome||m.material===mats.wall||m.userData.targetFloor!==undefined||
      m.userData.flight!==undefined||(!door&&m.userData.door))continue;
    const g=m.geometry;
    if(!g.attributes.normal||!g.attributes.uv||Object.keys(g.attributes).length!==3)continue;
    const p=m.position;
    const cell=door?'leaf':[Math.floor(p.x/3),Math.floor((p.y+.01)/rise),Math.floor(p.z/3)].join('/');
    const key=[cell,m.material.id,m.castShadow,m.receiveShadow].join(':');
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key).push(m);
  }
  for(const parts of buckets.values()){
    if(parts.length<2)continue;
    const first=parts[0],geom=new THREE.BufferGeometry(),idx=[];
    const data={position:[],normal:[],uv:[]};
    for(const m of parts){
      const g=m.geometry,base=data.position.length/3;
      m.updateMatrix();g.applyMatrix4(m.matrix);
      for(const k of Object.keys(data))for(const v of g.attributes[k].array)data[k].push(v);
      if(g.index)for(const i of g.index.array)idx.push(base+i);
      else for(let i=0;i<g.attributes.position.count;i++)idx.push(base+i);
      parent.remove(m);g.dispose();
    }
    for(const k of Object.keys(data))geom.setAttribute(k,new THREE.Float32BufferAttribute(data[k],k==='uv'?2:3));
    geom.setIndex(idx);
    const merged=new THREE.Mesh(geom,first.material);
    merged.castShadow=first.castShadow;merged.receiveShadow=first.receiveShadow;
    if(door)merged.userData.door=door;
    parent.add(merged);
  }
}

// Project the whole bounding box through a known opaque rectangle. A single
// rectangle must contain the entire projection with clearance on all edges.
function visibilityFilter(){
  const planes=[];
  function add(k,v){
    const a=(k+1)%3,b=(k+2)%3;
    if(v[a+3]-v[a]<.12||v[b+3]-v[b]<.12)return;
    planes.push({k,a,b,d:(v[k]+v[k+3])*.5,v});
  }
  for(const [a,b,c,d,h] of [[0,0,96,255,1],[96,0,146,85,1],[96,135,146,255,1],
    [0,0,121,191,2],[121,0,146,77,2],[121,130,146,191,2]]){
    const y=h*rise-.09;
    add(1,[a*unit,y,b*unit,c*unit,y,d*unit]);
  }
  for(const v of giVolumes.flat()){
    const k=v[3]-v[0]<v[5]-v[2]?0:2;
    if(v[k+3]-v[k]<.15)add(k,v);
  }
  function covered(bounds,eye){
    for(const {k,a,b,d,v} of planes){
      if(eye[k]<d?bounds[k]<=d+.005:bounds[k+3]>=d-.005)continue;
      const t=(d-eye[k])/(bounds[k]-eye[k]),u=(d-eye[k])/(bounds[k+3]-eye[k]);
      if(t<=0||t>=1||u<=0||u>=1)continue;
      const m=bounds[a]-eye[a],n=bounds[a+3]-eye[a];
      if(eye[a]+Math.min(t*m,u*m)<=v[a]+.006||eye[a]+Math.max(t*n,u*n)>=v[a+3]-.006)continue;
      const p=bounds[b]-eye[b],q=bounds[b+3]-eye[b];
      if(eye[b]+Math.min(t*p,u*p)>v[b]+.006&&eye[b]+Math.max(t*q,u*q)<v[b+3]-.006)return true;
    }
    return false;
  }
  scene.updateMatrixWorld(true);
  const candidates=[],moving=new Set(doors.flatMap(d=>d.catchArm?[d.leaf,d.catchArm]:[d.leaf]));
  for(const obj of scene.children){
    if(moving.has(obj)||obj===skyDome)continue;
    obj.traverse(m=>{
      if(!m.isMesh)return;
      // Neither the object nor any ancestor here has a moving transform.
      m.matrixAutoUpdate=false;
      m.matrixWorldAutoUpdate=false;
      if(m.isReflector)m.camera.layers.enable(1);
      const box=new THREE.Box3().setFromObject(m);
      candidates.push([m,[...box.min.toArray(),...box.max.toArray()]]);
    });
  }
  const last=new THREE.Vector3(Infinity,Infinity,Infinity),hidden=[];
  scene.onBeforeRender=(r,world,cam)=>{
    if(cam!==camera)return;
    if(!last.equals(cam.position)){
      hidden.length=0;
      last.copy(cam.position);
      const eye=last.toArray();
      for(const [m,v] of candidates)if(covered(v,eye))hidden.push(m);
    }
    // All shadow casters must be present during a shadow refresh.
    for(const m of hidden)if(!r.shadowMap.needsUpdate||!m.castShadow)m.layers.set(1);
  };
  scene.onAfterRender=(r,world,cam)=>{
    if(cam===camera)for(const m of hidden)m.layers.set(0);
  };
}

function optimizeHouse(){
  removeBuriedFaces();
  batchRigid(scene);
  for(const door of doors){
    batchRigid(door.leaf,door);
    if(door.panel)batchRigid(door.panel,door);
  }
  visibilityFilter();
  configureIndoorShadows();
}

// A static fixture needs a new depth map only when a door in its reach moves.
// The conservative sphere includes the entire swing, slide and both fold panels.
let indoorLights=[];
function configureIndoorShadows(){
  indoorLights=scene.children.filter(o=>o.isSpotLight&&o.castShadow);
  for(const light of indoorLights){
    light.shadow.autoUpdate=false;
    light.shadow.needsUpdate=true;
  }
  for(const d of doors){
    const center=d.closed.clone();
    center.y=d.floor*rise+1.02;
    const radius=Math.hypot((d.type==='slide'?2:1)*d.span*unit+.16,1.15);
    d.affectedLights=indoorLights.filter(l=>!l.distance||l.position.distanceTo(center)<=l.distance+radius);
  }
}
