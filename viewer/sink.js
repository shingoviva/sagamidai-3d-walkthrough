// One continuous worktop and a pressed sink. X and Z are plan units;
// cross sections and hardware dimensions are metres.
function kitchenSink(){
  const trim=new THREE.Group();scene.add(trim);
  const brushed=finish('stainless',{side:THREE.DoubleSide});
  const satin=finish('aluminum',{color:'#b9bdbc',roughness:.28});
  const gasket=material('#343638',{roughness:.69});
  const at=(x,y,z)=>new THREE.Vector3(x*unit,y,z*unit);
  const vertical=new THREE.Vector3(0,1,0);
  function cylinder(mat,a,b,r,t=r,n=24){
    const direction=b.clone().sub(a);
    const mesh=fitting(trim,new THREE.CylinderGeometry(t,r,direction.length(),n),mat,...a.clone().lerp(b,.5).toArray());
    mesh.quaternion.setFromUnitVectors(vertical,direction.normalize());
    return mesh;
  }
  function post(mat,x,z,y0,y1,r,t=r){
    return cylinder(mat,at(x,y0,z),at(x,y1,z),r,t);
  }
  function ring(mat,x,z,y,r,t){
    const m=fitting(trim,new THREE.TorusGeometry(r,t,6,48),mat,x*unit,y,z*unit);
    m.rotation.x=-Math.PI/2;
  }
  function profile(mat,x,z,points){
    const g=new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r,y)),48);
    fitting(trim,g,mat,x*unit,0,z*unit);
  }
  // A single quartz slab eliminates the seams between the four former strips.
  const outline=new THREE.Shape(),cutout=new THREE.Path();
  function rect(path,l,a,r,b){
    path.moveTo(l*unit,-a*unit);path.lineTo(r*unit,-a*unit);
    path.lineTo(r*unit,-b*unit);path.lineTo(l*unit,-b*unit);path.closePath();
  }
  rect(outline,.79,111.44,66.46,130.11);
  rect(cutout,34,114,58,129);outline.holes.push(cutout);
  const slab=new THREE.ExtrudeGeometry(outline,{depth:.037,bevelSize:.0015,bevelThickness:.0015,bevelSegments:3});
  slab.rotateX(-Math.PI/2);
  const {position,uv,normal}=slab.attributes;
  for(let i=0;i<uv.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    uv.setXY(i,(Math.abs(normal.getX(i))>.7?z:x)/.6,(Math.abs(normal.getY(i))>.7?-z:y)/.6);
  }
  fitting(scene,slab,worktop,0,.8615,0);
  // Rolled rim, tray ledge and curved heel. The final rings form a shallow
  // fall toward the recessed waste, with no flat disc covering the bowl.
  basin([
    [33.39,113.39,58.61,129.61,.64,.8995],
    [33.39,113.39,58.61,129.61,.64,.9017],
    [33.47,113.47,58.53,129.53,.69,.9045],
    [33.63,113.63,58.37,129.37,.78,.9055],
    [34.35,114.34,57.65,126.61,1.7,.9055],
    [34.52,114.51,57.48,126.44,1.77,.903],
    [34.68,114.67,57.32,126.28,1.83,.896],
    [34.75,114.74,57.25,126.21,1.87,.884],
    [34.96,114.95,57.04,126,1.96,.765],
    [35.06,115.05,56.94,125.9,2,.750],
    [35.36,115.35,56.64,125.60,2.05,.736],
    [35.88,115.87,56.12,125.08,2.12,.726],
    [36.46,116.45,55.54,124.50,2.18,.722],
    [47.84,118.84,52.16,123.16,2.155,.712],
    [48.02,119.02,51.98,122.98,1.975,.710],
    [48.13,119.13,51.87,122.87,1.865,.705],
    [48.24,119.24,51.76,122.76,1.755,.682]
  ],brushed);
  // A retaining lip, submerged basket and slotted cover with a lift bar.
  ring(metal,50,121,.709,.074,.0024);
  post(gasket,50,121,.680,.688,.068);
  profile(satin,50,121,[[.061,.688],[.065,.691],[.066,.702],[.063,.704],[.058,.704],[.057,.693]]);
  post(satin,50,121,.691,.698,.024);
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12;
    const blade=fitting(trim,new THREE.BoxGeometry(.036,.0025,.0055),satin,
      50*unit+.041*Math.cos(a),.695,121*unit+.041*Math.sin(a));
    blade.rotation.y=-a;
  }
  bentTube(trim,metal,[[-.031,.695],[-.026,.702],[0,.703],[.026,.702],[.031,.695]].map(([x,y])=>[50*unit+x,y,121*unit]),.0024);
  // Low single-lever mixer with a swivelling spout and a pull-out head.
  const x=51,z=128;
  post(gasket,x,z,.905,.908,.032);
  profile(metal,x,z,[[.031,.907],[.031,.911],[.029,.914],[.024,.915],[.023,.92],
    [.023,.983],[.024,.985],[.024,1.012],[.022,1.018],[.02,1.033],[.014,1.039],[0,1.039]]);
  ring(gasket,x,z,.923,.023,.00085);ring(satin,x,z,.981,.023,.0012);
  const elbow=at(x,1.036,123.97);
  cylinder(metal,at(x,.993,127.8),elbow,.0195,.015,32);
  cylinder(gasket,elbow,at(x,1.037,123.85),.015);
  cylinder(satin,at(x,1.037,123.85),at(x,1.054,122.16),.016,.021);
  fitting(trim,new THREE.SphereGeometry(.021,24,14),metal,x*unit,1.054,122.16*unit);
  const nozzle=(dy,dz)=>at(x,1.054+dy,122.16+dz);
  cylinder(metal,nozzle(0,0),nozzle(-.038,-.15),.021,.019);
  cylinder(satin,nozzle(-.038,-.15),nozzle(-.045,-.176),.019,.0185);
  cylinder(gasket,nozzle(-.045,-.176),nozzle(-.047,-.184),.015);
  post(metal,x,z,1.035,1.054,.014,.017);
  const lever=fitting(trim,easedBox(.028,.012,.092,.005),metal,x*unit,1.063,127.17*unit);
  lever.rotation.x=.19;
  for(const [dx,c] of [[.12,'#b65440'],[-.12,'#4385ab']]){
    cylinder(material(c),at(x+dx,1.046,127.59),at(x+dx,1.046,127.54),.0023,.0023,8);
  }
  // Removable wire drainer bridges the two dry ledges. Rubber rests touch
  // the steel, and the bars leave the other side open beneath the spout.
  for(const a of [35.35,39.62]){
    for(const b of [114.13,127.1])post(gasket,a,b,.9055,.912,.008);
    cylinder(satin,at(a,.913,114),at(a,.913,127.3),.0036,.0036,10);
  }
  for(let i=0;i<=19;i++){
    const b=114.2+i*.68;
    cylinder(satin,at(35.32,.917,b),at(39.65,.917,b),.0021,.0021,8);
  }
  // Turned bowl seen on the worktop. Maintain a clear strip around both
  // the burner cut-out and the sink rim.
  const oak=finish('paleOak',{side:THREE.DoubleSide,roughness:.47});
  oak.color.multiplyScalar(.68);
  profile(oak,29.7,118.8,[[0,.901],[.031,.901],[.032,.9],[.037,.9],
    [.038,.905],[.054,.911],[.064,.92],[.074,.936],[.081,.959],
    [.082,.972],[.081,.974],[.078,.974],[.076,.971],[.075,.957],
    [.069,.939],[.062,.928],[.052,.92],[.037,.915],[.02,.914],[0,.914]]);
  // Back joint between the slab and the pass-through.
  fitting(trim,easedBox(1.59,.008,.031,.003),worktop,45.75*unit,.902,130.46*unit);
  combineFittings(trim);
}

// The pull-out dishwasher in the appliance photograph. The bay is estimated
// from the width of the adjacent grill. All moving dimensions are in metres.
function buildDishDrawer(){
  const a=25.15,b=36.95,mid=(a+b)/2;
  const skin=finish('greyPanel',{color:'#bab7b2'});
  skin.userData.bevel=.0017;
  const inside=material('#50565a',{roughness:.4,metalness:.26});
  const wire=material('#e1e3df',{roughness:.34,metalness:.18});
  const satin=finish('aluminum',{roughness:.31,color:'#c2c0ba'});
  // Recessed dark shadow gaps and folded aluminium finger pulls.
  function front(l,r,low,high){
    box(l+.055,111.52,r-.055,112.01,low+.003,high-.022,skin);
    box(l+.06,111.48,r-.06,111.99,high-.022,high-.017,satin);
    box(l+.06,111.31,r-.06,111.96,high-.008,high-.002,satin);
    box(l+.06,111.31,r-.06,111.41,high-.016,high-.008,satin,false);
  }
  box(1.1,111.98,64.97,112,.041,.218,mats.frame);
  for(const [l,r] of [[1.1,a],[b,65]]){
    box(l,111.98,r,112,.218,.856,mats.frame);
    front(l,r,.044,.218);
    if(l===b){
      front(l,r,.218,.535);
      front(l,r,.535,.857);
    }else{
      front(l,r,.218,.415);front(l,r,.415,.647);
      for(const [left,right] of [[l,4.9],[25,r]])front(left,right,.647,.857);
    }
  }
  front(a,b,.044,.218);
  box(a,112,b,127,.038,.217,cabinetStone);
  box(a,127,b,132,.217,.66,cabinetStone);
  box(a,112,b,126.99,.645,.66,inside);
  box(a,111.58,b,112,.652,.856,skin);
  box(a+.1,111.39,b-.1,111.66,.833,.845,satin);
  const leaf=new THREE.Group(),basket=new THREE.Group();
  const closed=new THREE.Vector3(mid*unit,0,112*unit);
  const door={floor:0,dir:'h',fixed:112,start:a,end:b,span:b-a,width:b-a,
    leaf,closed,open:closed.clone().add(new THREE.Vector3(0,0,-.49)),
    type:'drawer',label:'食洗機',passage:false,amount:0,target:0,closedAngle:0,delta:0,basket};
  function slab(parent,m,x,y,z,w,h,d,r=.002){
    fitting(parent,easedBox(w,h,d,r),m,x,y,z);
  }
  slab(leaf,skin,0,.399,-.008,.446,.355,.022);
  slab(leaf,satin,0,.61,-.009,.447,.065,.026);
  slab(leaf,inside,0,.611,-.023,.243,.037,.006,.005);
  slab(leaf,satin,0,.628,-.035,.252,.009,.029);
  for(const x of [-.181,-.154,-.127,.118,.151,.184]){
    slab(leaf,hood,x,.646,-.002,.02,.002,.018,.0006);
    slab(leaf,inside,x,.6473,-.003,.009,.0007,.003,.0002);
  }
  for(let j=0;j<3;j++)slab(leaf,hood,.14+.027*j,.61,-.024,.022,.016,.005);
  slab(leaf,mats.frame,0,.643,-.002,.444,.005,.035,.001);
  slab(basket,inside,0,.259,.25,.416,.046,.5);
  slab(basket,inside,0,.445,.491,.415,.345,.018);
  slab(basket,inside,0,.448,.013,.414,.343,.018);
  for(const s of [-1,1]){
    slab(basket,inside,s*.202,.445,.25,.014,.34,.49);
    slab(basket,satin,s*.208,.322,.25,.008,.028,.49);
    slab(basket,satin,s*.201,.617,.25,.019,.009,.49);
    slab(basket,wire,s*.18,.398,.25,.005,.005,.436);
    for(let j=0;j<4;j++)slab(basket,wire,s*.18,.368,.05+j*.133,.005,.066,.005);
  }
  // Small-diameter coated wires share one indexed geometry after batching.
  const rod=(x,y,z,w,h,d)=>fitting(basket,new THREE.BoxGeometry(w,h,d),wire,x,y,z);
  for(let j=-4;j<=4;j++)rod(j*.044,.33,.25,.004,.004,.425);
  for(let j=0;j<11;j++){
    const z=.045+j*.041;
    rod(0,.335,z,.365,.004,.004);
    for(const x of [-.145,-.049,.056,.151])
      rod(x,.39,z+.011,.004,.115,.004).rotation.x=.2;
  }
  for(const z of [.037,.463])rod(0,.398,z,.364,.005,.005);
  for(const s of [-1,1])for(const z of [.267,.45]){
    rod(s*.166,.425,z,.005,.18,.005);
    rod(s*.166,.425,z-.074,.005,.18,.005).rotation.x=.67;
  }
  for(const x of [-.16,-.1,-.04,.02,.08,.14])
    rod(x,.51,.36,.004,.004,.186);
  for(const z of [.267,.45])rod(0,.514,z,.335,.005,.005);
  combineFittings(leaf,door);
  combineFittings(basket,door);
  leaf.add(basket);scene.add(leaf);doors.push(door);positionDoor(door);
  return door;
}
