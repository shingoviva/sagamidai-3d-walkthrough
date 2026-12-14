// Edge profiles follow the unioned wall faces, so trim never crosses openings.
function addProfiles(positions,indices,f){
  const y0=rise*f;
  const runs=new Map();
  for(let k=0;k<positions.length;k+=12){
    const x=positions[k],y=positions[k+1],z=positions[k+2],u=positions[k+6],v=positions[k+7],w=positions[k+8];
    if(y===v) continue;
    const alongX=z===w,plane=alongX?z:x;
    if(plane<=0||plane>=(alongX?(f===2?191:255):146)*unit) continue;
    // Determine the outward normal with the oriented triangle index.
    const sign=indices[k/2]===k/3+2?-1:1;
    for(const crown of [0,1]){
      const h=y0+(crown?ceiling-.022:.067);
      if(h<y||h>=v) continue;
      const key=[alongX?1:0,plane,sign,crown].join('/');
      if(!runs.has(key))runs.set(key,[]);
      runs.get(key).push(alongX?[x,u]:[z,w]);
    }
  }
  // Merge the stair skirting with the storage return in one unbroken run.
  if(f===0){
    const key=[0,119.5*unit,-1,0].join('/');
    if(!runs.has(key))runs.set(key,[]);
    runs.get(key).push([flights[0][1]*unit,flights[0][0]*unit]);
  }
  const group=new THREE.Group();
  scene.add(group);
  const wood=finish('paleOak'),cap=finish('rail');
  for(const [key,parts] of runs){
    const [alongX,plane,sign,crown]=key.split('/').map(Number);
    parts.sort((a,b)=>a[0]-b[0]);
    const merged=[];
    for(const p of parts){
      const prev=merged.at(-1);
      if(prev&&Math.abs(prev[1]-p[0])<1e-5)prev[1]=p[1];else merged.push(p);
    }
    for(const [a,b] of merged){
      if(b-a<.013)continue;
      const mid=(a+b)/2,th=crown ? .018 : .011,h=crown ? .034 : .070;
      const t=plane+sign*(th/2-.001);
      const geo=easedBox(b-a,h,th,.0019);
      const uv=geo.attributes.uv,pos=geo.attributes.position;
      for(let i=0;i<uv.count;i++)uv.setXY(i,pos.getY(i)*1.7,(pos.getX(i)+mid)*.64);
      const m=fitting(group,geo,crown?cap:wood,alongX?mid:t,y0+(crown?ceiling-h/2:h/2),alongX?t:mid);
      if(!alongX)m.rotation.y=Math.PI/2;
    }
  }
  combineFittings(group);
  for(const m of group.children)m.castShadow=false;
}

function detailOpenings(){
  const fittings=new THREE.Group();
  scene.add(fittings);
  const seal=material('#242021'),al=finish('aluminum');
  function rail(horizontal,u,v,d,y,height,depth,mat){
    const a=(u+v)*unit/2,l=(v-u)*unit;
    if(l<=0)return;
    fitting(fittings,new THREE.BoxGeometry(horizontal?l:depth,height,horizontal?depth:l),mat,
      horizontal?a:d*unit,y,horizontal?d*unit:a);
  }
  for(const [f,windows] of house.windows.entries()) for(const [dir,line,a,b,sill,head,kind] of windows){
    if(kind==='shoji') continue;
    const horizontal=dir==='h',sign=line===0?1:-1,mid=(a+b)/2;
    const y=f*rise+sill,base=f*rise;
    for(const d of [-.5,.5])rail(horizontal,a+.72,b-.72,line+d*sign,y+.041,.011,.006,al);
    rail(horizontal,a+.52,b-.52,line+1.06*sign,base+head-.036,.008,.009,seal);
    // Recessed jamb seals and the outer sill return.
    for(const u of [a+.68,b-.68])
      rail(horizontal,u-.10,u+.10,line+1.15*sign,(y+base+head)/2,head-sill-.075,.009,seal);
    if(sill>.15)rail(horizontal,a+.28,b-.28,line-1.64*sign,y+.012,.024,.021,al);
    if(b-a<14) continue;
    const sliding=horizontal&&((f===1&&line===255)||(f===2&&a===27&&line===191));
    // The latch is mounted on the inner meeting stile. Keep its spindle
    // out of the track used by the outside sliding sash.
    const latch=sliding?mid:mid+.16*sign;
    const h=base+Math.max(sill+.17,Math.min(head-.12,1.04));
    const axis=horizontal?'z':'x';
    const pin=(u,v,depth,radius,length,mat)=>{
      const d=line*unit+sign*depth;
      const m=fitting(fittings,new THREE.CylinderGeometry(radius,radius,length,radius<.005?6:12),
        mat,horizontal?u*unit:d,v,horizontal?d:u*unit);
      if(axis==='z')m.rotation.x=Math.PI/2;else m.rotation.z=Math.PI/2;
      return m;
    };
    const handed=sliding&&f===2?-1:1;
    const back=(horizontal&&line===0&&f===0&&a===5)?mats.white:mats.frame;
    rail(horizontal,latch-.302,latch+.302,line+sign*1.01,h,.096,.010,back);
    for(const dy of [-.036,.036])pin(latch,h+dy,.044,.003,.002,al);
    pin(latch,h,.049,.013,.012,seal);
    pin(latch,h,.057,.010,.006,al);
    const firstMoving=fittings.children.length;
    const offset=latch+.28*handed;
    rail(horizontal,Math.min(latch,offset)-.14,Math.max(latch,offset)+.14,
      line+sign*.061/unit,h,.015,.009,back);
    const handle=easedBox(horizontal ? .013:.010,.065,horizontal ? .010:.013,.003);
    const d=line*unit+sign*.064;
    fitting(fittings,handle,back,horizontal?offset*unit:d,h-.026,horizontal?d:offset*unit);
    pin(offset,h-.052,.069,.0035,.0018,al);
    if(sliding){
      const sash=doors.find(d=>d.sash&&d.floor===f&&d.fixed===line&&Math.abs((f===2?d.end:d.start)-mid)<.001);
      const pivot=sash.catchArm=new THREE.Group();
      pivot.position.set(mid*unit,h,line*unit+sign*.058);
      for(const m of fittings.children.slice(firstMoving)){
        m.position.sub(pivot.position);pivot.add(m);
      }
      combineFittings(pivot,sash);
      for(const m of pivot.children)m.castShadow=false;
      scene.add(pivot);
      positionDoor(sash);
    }
    // Thin glazing beads and compressible seals at the inner edges.
    const left=sliding&&f===2?mid:a,right=sliding&&f===1?mid:b;
    const low=y+(sliding ? .044:.039),high=base+head-(sliding ? .045:.036);
    const first=left+(left===a ? .72:.31),last=right-(right===b ? .72:.31);
    for(const u of [first,last])
      rail(horizontal,u-.075,u+.075,line+sign*.185,(low+high)/2,high-low,.009,seal);
    for(const v of [low+.002,high-.002])
      rail(horizontal,first,last,line+sign*.18,v,.005,.008,seal);
    // Narrow double track recessed just over the large window openings.
    if(kind==='clear'&&b-a>35){
      for(const offset of [2.42,3.18])rail(horizontal,a-.7,b+.7,line+sign*offset,base+head+.066,.013,.015,al);
      for(const pos of [a+.3,mid,b-.3])rail(horizontal,pos-.23,pos+.23,line+sign*2.39,base+head+.076,.011,.071,al);
    }
    // Fine mesh covers a fixed leaf only. Mip filtering prevents a screen-door shimmer.
    if(kind==='clear'){
      const start=sliding&&f===2?mid:a,end=sliding&&f===2?b:mid;
      rail(horizontal,start+.36,end-.36,line-sign*1.32,y+.058,.012,.014,seal);
      rail(horizontal,start+.36,end-.36,line-sign*1.32,base+head-.064,.012,.014,seal);
      const length=(end-start-.8)*unit;
      const screen=new THREE.PlaneGeometry(length,head-sill-.12);
      const mesh=fitting(fittings,screen,screenMat,horizontal?(start+end)*unit/2:(line-sign*1.32)*unit,
        base+(sill+head)/2,horizontal?(line-sign*1.32)*unit:(start+end)*unit/2);
      for(let i=0;i<4;i++)screen.attributes.uv.setXY(i,screen.attributes.uv.getX(i)*length/.12,screen.attributes.uv.getY(i)*(head-sill)/.12);
      if(!horizontal)mesh.rotation.y=Math.PI/2;
    }
  }
  for(const d of doors)if(d.type==='hinge'&&!d.shoe&&!d.label.includes('玄関')){
    const pivot=d.closed;
    for(const h of [.23,1.77]){
      spindle(fittings,al,pivot.x,d.floor*rise+h,pivot.z,.0085,.108);
      for(const off of [-.035,.035])spindle(fittings,seal,pivot.x,d.floor*rise+h+off,pivot.z,.0088,.003);
    }
  }
  // Stops on hinged passage leaves, placed behind the full-open position.
  for(const d of doors)if(d.type==='hinge'&&d.passage&&!d.label.includes('玄関')){
    const angle=d.closedAngle+d.delta;
    const x=d.closed.x+Math.cos(angle)*d.width*unit*.80;
    const z=d.closed.z-Math.sin(angle)*d.width*unit*.80;
    const sign=-Math.sign(d.delta);
    const cx=x+sign*Math.sin(angle)*.042,cz=z+sign*Math.cos(angle)*.042;
    spindle(fittings,al,cx,d.floor*rise+.014,cz,.019,.027);
    spindle(fittings,seal,cx,d.floor*rise+.037,cz,.017,.02);
  }
  // Small wall grille and a slotted cover in the upper wash area.
  for(const [x,z,h] of [[80,60.45,2.18],[74,59.45,2.19+2*rise]]){
    fitting(fittings,easedBox(.145,.145,.018,.005),controlsCase,x*unit,h,z*unit-.008);
    for(let i=0;i<7;i++)fitting(fittings,new THREE.BoxGeometry(.099,.005,.004),al,x*unit,h-.039+i*.013,z*unit-.019);
  }
  // Low outlets seen on the LDK partition and on the long right wall of the 9J room.
  for(const [f,x,z,ry] of [[0,73,133.55,0],[0,91,133.55,0],[2,95.46,147,-Math.PI/2],[2,95.46,182,-Math.PI/2]]){
    const local=(dx,y,depth,w,h,t,mat)=>{
      const m=fitting(fittings,easedBox(w,h,t,.001),mat,x*unit+dx*Math.cos(ry)+depth*Math.sin(ry),rise*f+y,z*unit-dx*Math.sin(ry)+depth*Math.cos(ry));
      m.rotation.y=ry;
    };
    local(0,.235,.004,.072,.118,.009,controlsCase);
    for(const h of [.212,.258]){
      local(0,h,.01,.052,.036,.005,porcelain);
      for(const x of [-.007,.007]) local(x,h,.013,.002,.009,.002,seal);
    }
  }
  // Balcony laundry supports and the two steel posts outside the entrance.
  for(const f of [1,2]) for(const x of [.99,4.46]){
    const z=(f===1?278:255)*unit-.095,y=f*rise;
    bentTube(fittings,mats.frame,[[x,y,z-.16],[x,y+.9,z-.16],[x,y+1.1,z-.12],[x,y+1.12,z]],.014);
    fitting(fittings,new THREE.BoxGeometry(.09,.019,.24),mats.frame,x,y+.011,z-.075);
  }
  for(const x of [.018,5.57])fitting(fittings,new THREE.BoxGeometry(.082,2.6,.082),mats.frame,x,1.07,10.59);
  for(let x=.08;x<5.6;x+=.44) fitting(fittings,new THREE.BoxGeometry(.035,.046,.84),mats.frame,x,2.14,10.19);
  fitting(fittings,new THREE.BoxGeometry(5.66,.135,.082),mats.frame,2.79,2.2,10.59);
  combineFittings(fittings);
  for(const m of fittings.children){
    m.castShadow=m.material!==screenMat;
    m.raycast=()=>{};
  }
}
function makeScreen(){
  const c=document.createElement('canvas');c.width=c.height=256;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#2c312f';
  for(let n=0;n<256;n+=4){ctx.fillRect(n,0,1,256);ctx.fillRect(0,n,256,1);}
  const tex=new THREE.CanvasTexture(c);
  tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  return new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:.13,depthWrite:false,side:THREE.DoubleSide});
}

// Recessed shutter guides, head boxes and drainage on the street elevation.
// All dimensions here are plan coordinates except the vertical measurements.
function detailFacade(){
  const trim=mats.frame, seal=mats.roof, stone=mats.exterior;
  for(const [f,z] of [[0,255],[1,255],[2,191]]){
    const y=f*rise;
    for(const [dir,line,a,b,sill,head,kind] of house.windows[f]){
      if(dir!=='h'||line!==z||kind!=='clear'||sill>.12)continue;
      const top=y+head;
      box(a-1.9,z+1.78,b+1.9,z+5.64,top+.008,top+.163,trim);
      box(a-2,z+1.64,b+2,z+5.86,top+.163,top+.179,seal);
      box(a-.6,z+2.17,b+.6,z+2.84,top-.019,top+.009,seal);
      for(const edge of [a-1.25,b+.15]){
        box(edge,z+1.7,edge+1.1,z+2.64,y+.034,top+.009,trim);
        box(edge+.23,z+2.64,edge+.87,z+2.77,y+.042,top,seal,false);
      }
    }
  }
  // The near edge of each terrace has a continuous fascia and drip edge.
  for(const [f,end] of [[1,278],[2,255]]){
    const y=f*rise;
    box(-1.42,end,147.42,end+1.43,y-.189,y+.034,stone);
    box(-1.49,end-.12,147.49,end+1.56,y-.203,y-.185,trim);
    for(const x of [-1.42,146]){
      box(x,f===1?255:191,x+1.42,end,y-.189,y+.035,stone);
      box(x,f===1?255:191,x+1.42,end,y-.203,y-.187,trim);
    }
    for(const x of [3,143]){
      const z=end-3.5;
      box(x-1.18,z-1.18,x+1.18,z+1.18,y+.0003,y+.003,trim,false);
      for(let k=-3;k<=3;k++)box(x-1.09,z+k*.3-.064,x+1.09,z+k*.3+.064,y+.003,y+.005,pantryEdge,false);
    }
    // Cover strips at the post bases and the edge channel of the infill.
    for(let i=0;i<=5;i++){
      const x=146*i/5;
      box(x-.84,end-1.07,x+.84,end+1.07,y+.103,y+.18,trim);
      box(x-.68,end-.41,x+.68,end+.41,y+.182,y+.89,trim);
      box(x-.84,end-1.16,x+.84,end+1.16,y+1.026,y+1.052,trim);
    }
  }
  // Rainwater leaders run outside the footprint, clear of passageways.
  for(const [x,z,h] of [[-3,250,5.38],[149,250,5.38],[149,187,8.08],[-3,4,8.08]]){
    spindle(scene,seal,x*unit,h*.5-.085,z*unit,.034,h+.17);
    for(let y=.24;y<h-.12;y+=1.31){
      spindle(scene,trim,x*unit,y,z*unit,.039,.021);
      box(x<0?x:147.5,z-.32,x<0?-1.5:x,z+.32,y-.009,y+.009,trim);
    }
  }
  box(-2.65,-2.65,148.65,193.65,3*rise+.125,3*rise+.185,trim);
}

// UVs span one complete panel. The built-in recess attenuates the ambient
// component, leaving direct sunlight and reflections intact.
function shadeJoinery(mat,paper){
  mat.customProgramCacheKey=()=>paper?'backlit-washi':'wardrobe-lining';
  mat.onBeforeCompile=shader=>{
    if(paper)shader.uniforms.day=indirectStrength;
    shader.vertexShader='varying vec2 leafUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      leafUV=uv;
    `);
    shader.fragmentShader=(paper?'uniform float day;\n':'')+'varying vec2 leafUV;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 ends=min(leafUV,1.-leafUV);
      float rim=exp(-min(ends.x,ends.y)*23.);
      ${paper?`
        float through=(.4+.60*smoothstep(0.,.84,leafUV.y))*(1.-.28*rim);
        outgoingLight-=totalEmissiveRadiance;
        outgoingLight+=totalEmissiveRadiance*through*(.14+1.56*day);
      `:`
        float shelf=max(0.,.846-leafUV.y);
        float under=exp(-shelf*10.)*step(leafUV.y,.846);
        float shade=(1.-.33*rim)*(1.-.48*under)*(1.-.22*exp(-ends.x*7.));
        outgoingLight-=(reflectedLight.indirectDiffuse+totalEmissiveRadiance)*(1.-shade);
      `}
      #include <opaque_fragment>
    `);
  };
}

function fusumaPull(parent,door,x,y,z){
  const g=new THREE.Group();
  spindle(g,mats.trim,x,y,z,.029,.004,'z');
  spindle(g,mats.frame,x,y,z-.002,.024,.002,'z');
  fitting(g,new THREE.TorusGeometry(.025,.0018,6,28),pantryEdge,x,y,z-.003);
  combineFittings(g,door);parent.add(g);
}

// Stair-specific contact shading. Each tread and riser is already a separate
// raycast target. Local distances in metres avoid a repeated texture seam.
function stairSurface(mesh,index,riser){
  const g=mesh.geometry,uv=g.attributes.uv,p=g.attributes.position;
  g.computeBoundingBox();
  const back=g.boundingBox.min.z,offset=(index*.381966)%1;
  const edges=[];
  for(let i=0;i<p.count;i++){
    uv.setXY(i,uv.getX(i)+offset,uv.getY(i)+offset*.31);
    const contact=riser?g.boundingBox.max.y-p.getY(i):p.getZ(i)-back;
    const side=Math.min(p.getX(i)-g.boundingBox.min.x,g.boundingBox.max.x-p.getX(i));
    edges.push(contact,side);
  }
  g.setAttribute('stepEdge',new THREE.Float32BufferAttribute(edges,2));
}
function stairLight(mat,riser){
  const original=mat.onBeforeCompile;
  mat.customProgramCacheKey=()=>riser?'step-face':'step-top';
  mat.onBeforeCompile=shader=>{
    original(shader);
    shader.vertexShader='attribute vec2 stepEdge;varying vec2 joint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\njoint=stepEdge;');
    shader.fragmentShader='varying vec2 joint;\n'+shader.fragmentShader.replace(
      'reflectedLight.indirectDiffuse*=ao;',`
        float contactShade=1.-${riser?'.51':'.38'}*exp(-joint.x*66.)-.16*exp(-joint.y*43.);
        reflectedLight.indirectDiffuse*=ao*contactShade;
      `);
  };
}

function wallHandrail(base,start,end){
  const railX=142.65*unit,wallX=144.5*unit;
  const elevation=z=>base+.82+(start-z)/(start-end)*rise;
  const low=start-1.25,high=end+1.35;
  const fittings=new THREE.Group();
  scene.add(fittings);
  const bronze=finish('aluminum',{color:'#9b8a73',roughness:.39});
  const rod=(from,to,r,mat)=>{
    const v=to.clone().sub(from),len=v.length();
    const geo=new THREE.CylinderGeometry(r,r,len,16);
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.19,uv.getY(i)*len/1.8);
    const m=fitting(fittings,geo,mat,...from.clone().lerp(to,.5).toArray());
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());
  };
  const onRail=z=>new THREE.Vector3(railX,elevation(z),z*unit);
  const lower=finish('stair',{color:'#ad8764'}),joint=end+20;
  rod(onRail(low),onRail(joint),.018,lower);
  rod(onRail(joint),onRail(high),.018,stairTrim);
  for(const z of [low,high]){
    fitting(fittings,new THREE.SphereGeometry(.0181,14,10),z===low?lower:stairTrim,...onRail(z).toArray());
  }
  // First bracket below the glazing, middle and last above the sill opening.
  for(const z of [start-2.2,end+20,end+3.3]){
    const h=elevation(z),d=z*unit;
    spindle(fittings,bronze,wallX-.004,h-.068,d,.032,.011,'x');
    spindle(fittings,bronze,(wallX+railX)/2,h-.068,d,.009,wallX-railX,'x');
    spindle(fittings,bronze,railX,h-.043,d,.009,.059);
    for(const s of [-1,1])
      spindle(fittings,mats.frame,wallX-.0105,h-.068,d+s*.021,.003,.003,'x');
    rod(onRail(z-.54),onRail(z+.54),.021,bronze);
  }
  combineFittings(fittings);
  for(const m of fittings.children)m.raycast=()=>{};
}

// Seven contiguous mats on one pickable floor. The bindings, mat-end
// stitches and entrance sill are flush, including at the hall transition.
function tatamiFinish(){
  const mat=finish('reed',{color:'#c6c49d',map:grain([237,237,228],12,true),bumpMap:weave,bumpScale:.00045});
  mat.userData.size=[.16,.16];
  const base=mat.onBeforeCompile;
  mat.customProgramCacheKey=()=>'washitsu-seven';
  mat.onBeforeCompile=shader=>{
    base(shader);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=vHousePosition.xz/.03832;
      vec2 aa=max(fwidth(p),vec2(.001));
      // Two cross-laid mats with paired lengthwise mats between them.
      // The strip beside the hall is staggered to avoid four-way joins.
      bool hall=p.x>=47.5;
      bool crosswise=!hall&&(p.y<24.5||p.y>84.5);
      vec2 start=vec2(hall?47.5:crosswise?1.5:p.x<24.5?1.5:24.5,
        hall?(p.y<36.9?1.5:p.y<72.3?36.9:72.3):(p.y<24.5?1.5:p.y<84.5?24.5:84.5));
      vec2 end=vec2(hall?70.5:crosswise?47.5:p.x<24.5?24.5:47.5,
        hall?(p.y<36.9?36.9:p.y<72.3?72.3:107.7):(p.y<24.5?24.5:p.y<84.5?84.5:107.7));
      vec2 dist=min(p-start,end-p);
      float edge=crosswise?dist.y:dist.x;
      float footprint=crosswise?aa.y:aa.x;
      float border=1.-smoothstep(.49-footprint*.48,.49+footprint*.48,edge);
      float across=crosswise?p.y:p.x;
      float reed=cos(across*9.65)*.056*(1.-smoothstep(.17,.57,footprint));
      float dyer=fract(dot(start,vec2(.173,.063)));
      diffuseColor.rgb*=(crosswise?1.055:.995)+reed+(dyer-.5)*.072;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.061,.083,.047)*(1.+reed*2.),border);
      vec2 stitch=(1.-smoothstep(vec2(0.),vec2(.068)+aa*.55,abs(dist)))*min(vec2(1.),.12/aa);
      diffuseColor.rgb*=1.-.54*max(stitch.x,stitch.y);
      if(p.y>=106.93&&p.x>23.5){
        float groove=min(abs(p.y-107.52),abs(p.y-108.8));
        diffuseColor.rgb=vec3(.18,.094,.052)*(.36+.64*smoothstep(.02,.115+aa.y*.35,groove));
      }
      if(p.x>70.5&&p.y>=66.&&p.y<=93.)
        diffuseColor.rgb=vec3(.43,.281,.16)*(.96+.04*sin(p.x*27.));
    `);
  };
  return mat;
}
