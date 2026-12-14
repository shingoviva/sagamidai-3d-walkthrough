// Each pair has independent geometry, fabric and state. Rail targets are
// separate from the batched visual profiles so a finger can hit a thin track.
const curtainDialog=document.querySelector('#drapes');
const curtainRails=[];
let activeRail=null;

function setupCurtains(){
  for(const [f,windows] of house.windows.entries()){
    for(const [dir,line,a,b,sill,head,kind] of windows){
      if(kind!=='clear'||b-a<=35)continue;
      const horizontal=dir==='h',sign=line===0?1:-1;
      const length=(b-a+1.4)*unit,mid=(a+b)/2;
      const root=new THREE.Group();
      root.position.set((horizontal?mid:line+sign*3.18)*unit,f*rise,(horizontal?line+sign*3.18:mid)*unit);
      if(!horizontal)root.rotation.y=-Math.PI/2;
      scene.add(root);
      const hit=new THREE.Mesh(new THREE.BoxGeometry(length+.055,.205,.145),new THREE.MeshBasicMaterial());
      hit.position.y=head+.066;hit.material.visible=false;root.add(hit);
      const rail={f,dir,line,a,b,root,hit,length,sign:horizontal?sign:-sign,height:head+.058,
        state:'off',color:'#d6ccbb',panels:[],image:null,version:0};
      hit.userData.rail=rail;
      curtainRails.push(rail);
    }
  }
  const file=document.querySelector('#drape-file');
  document.querySelector('#drape-done').onclick=()=>curtainDialog.close();
  for(const button of curtainDialog.querySelectorAll('[data-drape]'))
    button.onclick=()=>setCurtain(activeRail,button.dataset.drape);
  for(const button of curtainDialog.querySelectorAll('[data-fabric]')){
    button.style.setProperty('--tone',button.dataset.fabric);
    button.onclick=()=>{
      const r=activeRail;r.version++;
      r.image?.dispose();r.image=null;r.color=button.dataset.fabric;
      setCurtain(r,r.state==='off'?'closed':r.state);
    };
  }
  document.querySelector('#drape-choose').onclick=()=>file.click();
  file.onchange=async()=>{
    const r=activeRail,item=file.files[0];file.value='';
    if(!item)return;
    const version=++r.version,url=URL.createObjectURL(item);
    try{
      if(!['image/jpeg','image/png','image/webp'].includes(item.type))throw Error();
      const img=new Image();img.src=url;await img.decode();
      if(version!==r.version)return;
      const c=document.createElement('canvas'),g=c.getContext('2d');
      const scale=Math.min(1,1024/Math.max(img.width,img.height));
      c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));
      g.fillStyle='#eee9df';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
      r.image?.dispose();r.image=new THREE.CanvasTexture(c);r.image.colorSpace=THREE.SRGBColorSpace;
      r.image.wrapS=r.image.wrapT=THREE.RepeatWrapping;
      r.image.repeat.set(r.length/.59,r.height/.59*c.width/c.height);
      setCurtain(r,r.state==='off'?'closed':r.state);
    }catch{
      if(activeRail===r)document.querySelector('#drape-note').textContent='JPEG・PNG・WebP画像を選んでください。';
    }finally{URL.revokeObjectURL(url);}
  };
  curtainDialog.onclose=()=>{keys.clear();resetMotion();};
}
function curtainTap(hit){
  const r=hit?.object.userData.rail;
  if(!r||r.f!==floor||hit.distance>5.9)return false;
  activeRail=r;
  keys.clear();resetMotion();route=[];autoStair=null;doorArrival=null;
  updateDrapeControls(r);curtainDialog.showModal();return true;
}
function updateDrapeControls(r){
  if(r!==activeRail)return;
  document.querySelector('#drape-room').textContent=(r.f+1)+'階　幅 '+Math.round(r.length*100)+' cm';
  const labels=r.state==='off'?{off:'設置なし',open:'開けて設置',closed:'閉めて設置'}:{off:'取り外す',open:'開ける',closed:'閉める'};
  for(const b of curtainDialog.querySelectorAll('[data-drape]')){
    b.textContent=labels[b.dataset.drape];b.setAttribute('aria-pressed',b.dataset.drape===r.state);
  }
  for(const b of curtainDialog.querySelectorAll('[data-fabric]'))b.setAttribute('aria-pressed',!r.image&&b.dataset.fabric===r.color);
  document.querySelector('#drape-note').textContent=r.image?'選んだ柄をこの窓に適用中です。再読み込みでリセットされます。':'画像は端末内で処理し、このページを閉じると消えます。';
}
function clearCurtain(door){
  const r=curtainRails.find(r=>r.f===door.floor&&r.dir==='h'&&r.line===door.fixed&&door.start>=r.a-1&&door.end<=r.b+1);
  if(r?.state==='closed')setCurtain(r,'open');
}
function refreshCurtainLight(f){
  const atlas=daylightAtlas(f),stride=151*262*4;
  const offset=f<0?0:f*stride;
  const data=atlas.image.data.subarray(offset,f<0?stride*3:offset+stride);
  lightAtlas.image.data.set(data,offset);staticContacts.set(data,offset);
  dirtyContacts|=f<0?7:1<<f;
  lightAtlas.needsUpdate=true;atlas.dispose();
}

function setCurtain(r,state){
  const changed=r.state!==state;
  for(const mesh of r.panels){
    r.root.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();
  }
  r.panels.length=0;r.state=state;
  if(state!=='off'){
    for(const side of [-1,1]){
      const cloth=new THREE.MeshStandardMaterial({
        color:r.image?'#ffffff':r.color,map:r.image,side:THREE.DoubleSide,
        vertexColors:true,roughness:.93,bumpMap:weave,bumpScale:.00055,envMapIntensity:.17
      });
      roomShading(cloth);
      const mesh=new THREE.Mesh(drapePanel(r,side),cloth);
      mesh.userData.rail=r;mesh.receiveShadow=mesh.castShadow=true;
      r.root.add(mesh);r.panels.push(mesh);
    }
  }
  updateDrapeControls(r);
  if(changed){
    refreshCurtainLight(r.f);
    setLight(selectedMode);
  }
  reflectionRevision++;renderer.shadowMap.needsUpdate=true;
  for(const light of indoorLights)light.shadow.needsUpdate=true;
}

// Pleat spacing stays fixed at the heading. The folds relax and flare below
// the header tape. UVs follow the cloth, so gathering preserves the print.
function drapePanel(r,side){
  const pos=[],uv=[],colors=[],indices=[];
  const folds=Math.max(5,Math.round(r.length/.255)),cols=folds*14;
  const rows=[0,.006,.014,.04,.045,.051,.065,.085,.091,.12,.19,.28,.4,.55,.72,.86,.94,.96,.963,.977,.996,1];
  const open=r.state==='open';
  for(const [j,v] of rows.entries()){
    const drop=1-v,tape=THREE.MathUtils.smoothstep(drop,0,.16);
    for(let i=0;i<=cols;i++){
      const u=i/cols;
      const phase=2*Math.PI*folds*u+.11*side+drop*(.24*Math.sin(17*u)+.19*side);
      const wave=Math.cos(phase),soft=Math.sin(phase*.5+side);
      const sag=(1-wave)*.004;
      const hem=.014+.005*(1+Math.sin(phase+.4));
      const y=hem+(r.height-hem-sag)*v;
      const span=open?.133+.035*drop+.016*Math.cos(drop*6):.5+.006*drop;
      const x=side*r.length*(.5-span*u);
      const z=r.sign*(.034+(.034+.012*tape)*wave+.009*soft*tape+.007*Math.cos(phase*2)*(1-tape)+.006*drop);
      pos.push(x,y,z);
      uv.push(side<0?u/2:1-u/2,v);
      const seam=(j===4||j===8||j===18||i===1||i===cols-1)?.77:1;
      const shade=(.82+.16*wave)*(v<.045||v>.915?.90:1)*seam*(.82+.18*Math.min(1,v*11));
      colors.push(shade,shade,shade);
      if(i&&j){
        const p=j*(cols+1)+i;
        indices.push(p-cols-2,p-cols-1,p,p-cols-2,p,p-1);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}
