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
