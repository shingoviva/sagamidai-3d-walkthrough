// Coordinates use plan units in X/Z and metres in Y. Keep the plumbing
// on the same service wall and combine fixed metalwork by material.
function wetFixtures(){
  const group=new THREE.Group();
  scene.add(group);
  const dark=finish('sash',{color:'#373634',roughness:.36});
  const satin=finish('aluminum',{color:'#acaeaa',roughness:.34});
  const joint=material('#a6a29a',{roughness:.8});
  const rubber=material('#46474a');
  const shell=finish('resin',{color:'#ebe9e1',roughness:.24});
  shell.userData.bevel=.002;
  const hot=material('#a74639'),cold=material('#316b90');
  const P=(x,y,z)=>new THREE.Vector3(x*unit,y,z*unit);
  const up=new THREE.Vector3(0,1,0);
  function shaft(mat,a,b,r,r2=r,n=16){
    const axis=b.clone().sub(a),mid=a.clone().lerp(b,.5);
    const m=fitting(group,new THREE.CylinderGeometry(r2,r,axis.length(),n),mat,...mid.toArray());
    m.quaternion.setFromUnitVectors(up,axis.normalize());return m;
  }
  const tube=(mat,points,r)=>bentTube(group,mat,points.map(q=>P(...q).toArray()),r);
  const trim=(mat,x,y,z,w,h,d,r=.002)=>fitting(group,easedBox(w,h,d,r),mat,x*unit,y,z*unit);
  function disc(mat,x,y,z,r,h){shaft(mat,P(x,y,z),P(x,y+h,z),r,r,24);}
  function drain(x,y,z,r){
    disc(rubber,x,y,z,r,.0018);disc(satin,x,y+.0018,z,r*.91,.002);
    disc(dark,x,y+.0038,z,r*.74,.0015);disc(metal,x,y+.0053,z,r*.63,.002);
  }
  // Sealed apron, recessed plinth and shallow, radiused shoulder.
  box(2.24,1.54,44.46,29.14,.003,.105,joint);
  box(2.26,29.12,44.38,29.55,.048,.547,bathWhite);
  box(2.28,29.53,44.36,29.64,.047,.061,satin);
  box(2.26,29.52,44.38,29.68,.513,.525,joint);
  basin([
    [2.24,1.58,44.45,29.79,.5,.524],[2.24,1.58,44.45,29.79,.5,.567],
    [2.29,1.63,44.4,29.74,.6,.577],[2.55,1.88,44.14,29.47,.82,.582],
    [4.54,4.49,42.17,27.18,3.88,.58],[4.78,4.73,41.93,26.94,3.78,.576],
    [5.04,4.99,41.67,26.68,3.75,.566],[5.22,5.17,41.49,26.5,3.72,.549],
    [6.9,6.1,40.18,25.38,4,.286],[7.4,6.6,39.75,24.88,4,.236],
    [8.1,7.2,39.11,24.38,4,.209],[9.25,8.12,38.26,23.6,4,.192],
    [10.5,9,37.5,22.88,4,.187]
  ],enamel);
  drain(13,.187,15.2,.037);
  disc(metal,5.2,.582,25.68,.02,.004);
  disc(bathWhite,5.2,.586,25.68,.016,.002);
  // Moulded window-side grab bar with wall sockets.
  for(const x of [14,31])shaft(bathWhite,P(x,.911,1.45),P(x,.911,2.19),.034,.029);
  tube(shell,[[14,.911,2.08],[14,.911,3.02],[14.6,.911,3.56],[30.4,.911,3.56],[31,.911,3.02],[31,.911,2.08]],.016);
  box(2.21,1.5,2.32,29.67,.582,.593,joint,false);
  box(2.26,1.49,44.5,1.69,.582,.593,joint,false);
  box(44.28,1.65,44.6,29.6,.582,.593,joint,false);
  // One uninterrupted dark panel, from the shelves to the far end of the tub.
  box(1.51,1.51,2.22,60.49,.004,2.425,bathAccent);
  for(const z of [11.8,31.4,52.8])box(2.22,z,2.26,z+.066,z<30?.592:.018,2.421,dark,false);
  box(2.22,29.75,2.43,60.46,.004,.024,joint,false);
  box(2.23,40,2.54,50,.803,1.852,satin);
  planarMirror('浴室の鏡',2.6,1.3275,45,9.72,1.025,Math.PI/2);
  for(const y of [.807,1.846])trim(satin,2.62,y,45,.014,.014,.39);
  trim(dark,6.0,.476,45,.294,.044,.66,.008);
  for(const z of [39.2,50.8])trim(dark,3.76,.431,z,.126,.064,.032);
  for(const y of [.956,1.33]){
    trim(dark,4.71,y,56.68,.198,.025,.286,.005);
    trim(dark,7.1,y+.017,56.68,.012,.024,.277);
    trim(dark,2.43,y+.018,56.68,.018,.052,.268);
  }
  // Thermostatic mixer with two sockets, two end controls, outlet and hose.
  for(const z of [43.1,47.0]){
    shaft(rubber,P(2.212,.739,z),P(2.29,.739,z),.036);
    shaft(metal,P(2.28,.739,z),P(2.74,.739,z),.035,.028);
    shaft(satin,P(2.74,.739,z),P(4.93,.739,z),.015);
  }
  shaft(metal,P(4.93,.739,41.7),P(4.93,.739,48.4),.031,.031,24);
  for(const s of [-1,1]){
    const z=45.05+s*3.35;
    shaft(rubber,P(4.93,.739,z),P(4.93,.739,z+s*.11),.028);
    shaft(satin,P(4.93,.739,z+s*.11),P(4.93,.739,z+s*1.11),.033,.033,24);
    trim(metal,5.65,.746,z+s*.63,.014,.015,.031);
    shaft(metal,P(4.93,.739,z+s*1.11),P(4.93,.739,z+s*1.16),.029,.028,24);
    for(let i=0;i<12;i++){
      const theta=i*Math.PI/6;
      const mark=trim(satin,4.93+.85*Math.cos(theta),.739+.0325*Math.sin(theta),z+s*.63,.0026,.0031,.026,.0005);
      mark.rotation.z=theta;
    }
    trim(s===1?hot:cold,5.747,.739,z-s*.21,.002,.005,.012,.0006);
  }
  tube(metal,[[4.93,.733,45],[5.13,.686,45],[7.98,.672,45],[8.2,.652,45]],.015);
  disc(metal,8.2,.641,45,.018,.016);
  disc(rubber,8.2,.639,45,.014,.003);
  disc(satin,8.2,.638,45,.011,.0015);
  // Rail anchored to the wall. Handset and hose share the same coupling.
  for(const y of [.866,1.944]){
    shaft(rubber,P(2.214,y,35.3),P(2.27,y,35.3),.026);
    shaft(metal,P(2.26,y,35.3),P(3.96,y,35.3),.024,.019);
    disc(satin,3.96,y-.023,35.3,.021,.046);
  }
  shaft(metal,P(3.96,.866,35.3),P(3.96,1.944,35.3),.012);
  disc(satin,3.96,1.704,35.3,.022,.052);
  shaft(metal,P(3.96,1.73,35.3),P(5.53,1.73,34.4),.014);
  const grip=P(5.46,1.61,34.4),neck=P(5.62,1.825,34.4);
  shaft(metal,grip,neck,.012,.018);
  shaft(satin,P(5.5,1.714,34.4),P(5.53,1.749,34.4),.023);
  tube(metal,[[5.62,1.82,34.4],[5.86,1.87,34.4],[6.63,1.887,34.4]],.017);
  const head=P(6.63,1.887,34.4),normal=new THREE.Vector3(.79,-.61,0).normalize();
  const along=t=>head.clone().addScaledVector(normal,t);
  shaft(metal,along(-.012),along(.016),.034,.051,32);
  shaft(rubber,along(.016),along(.02),.046,.046,32);
  for(const n of [6,12,18])for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,r=.0021*n;
    const q=along(.02).add(new THREE.Vector3(.61*r*Math.sin(a),.79*r*Math.sin(a),r*Math.cos(a)));
    shaft(bathWhite,q,q.clone().addScaledVector(normal,.002),.00175,.00155,5);
  }
  // Revolved end ferrules and a mip-filtered spiral profile avoid a mesh
  // ring for every turn of the hose.
  const bend=new THREE.CatmullRomCurve3([
    [4.93,.673,42.5],[4.99,.631,42.48],[5.3,.574,41.73],[5.95,.538,39.7],
    [6.4,.532,37.18],[6.62,.558,35.14],[6.67,.61,34.04],[6.62,.711,33.71],
    [6.13,1.11,33.87],[5.46,1.55,34.4]
  ].map(q=>P(...q)));
  const pattern=document.createElement('canvas');pattern.width=128;pattern.height=32;
  const ctx=pattern.getContext('2d'),grad=ctx.createLinearGradient(0,0,128,0);
  for(const [k,c] of [[0,'#696967'],[.15,'#afadaa'],[.44,'#f4f4f2'],[.8,'#dededc'],[1,'#696967']])grad.addColorStop(k,c);
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,32);
  const coil=new THREE.CanvasTexture(pattern);
  coil.wrapS=coil.wrapT=THREE.RepeatWrapping;coil.repeat.x=Math.round(bend.getLength()/.0042);
  coil.anisotropy=4;
  const jacket=finish('aluminum',{map:coil,bumpMap:coil,bumpScale:.0011,roughness:.34});
  fitting(group,new THREE.TubeGeometry(bend,80,.0082,12,false),jacket,0,0,0);
  for(const [x,y,z] of [[4.93,.673,42.5],[5.46,1.55,34.4]]){
    disc(metal,x,y,z,.0125,.057);
    for(const off of [.003,.009,.015])disc(satin,x,y+off,z,.013,.0028);
  }
  disc(rubber,5.46,1.605,34.4,.013,.006);
  disc(satin,4.93,.69,42.5,.015,.021);
  // Tub controller and floor trap, set against the apron rather than the aisle.
  trim(shell,2.46,.829,24,.021,.095,.177);
  trim(dark,2.78,.839,24.7,.006,.041,.086,.001);
  for(let j=0;j<3;j++)trim(satin,2.78,.805,23+j*.88,.006,.012,.027,.001);
  // The grate sits over a recessed trap. A real slot separates each bar.
  box(20.62,30.86,27.38,35.76,.002,.005,joint,false);
  box(20.78,31.02,27.22,35.6,.005,.0058,rubber,false);
  for(const z of [31.02,35.23])box(20.78,z,27.22,z+.37,.0058,.009,bathWhite,false);
  for(let i=0;i<10;i++){
    const x=20.78+i*.655;
    box(x,31.39,x+.545,35.23,.0058,.009,bathWhite,false);
  }
  box(2.26,60.26,44.5,60.5,.002,.019,joint,false);
  box(44.31,50,44.5,60.4,.002,.019,joint,false);
  // Wall-mounted drying pole and towel bar, both terminating in sockets.
  for(const x of [2.38,44.36])shaft(bathWhite,P(x-.24,2.118,27),P(x+.24,2.118,27),.026);
  shaft(satin,P(2.46,2.118,27),P(44.33,2.118,27),.012);
  for(const x of [9,22])trim(bathWhite,x,1.364,59.76,.031,.043,.059);
  shaft(satin,P(9,1.364,59.14),P(22,1.364,59.14),.009);
  combineFittings(group);
}

// First floor only. Preserve a single planar reflection for all three leaves
// and place dividers in front, avoiding three extra renders per frame.
function washStand(){
  const group=new THREE.Group();scene.add(group);
  const graphite=finish('greyPanel',{color:'#97938e'});
  graphite.userData.bevel=.0016;
  const body=finish('sheet',{color:'#deddd6'});
  const gap=material('#555354');
  const trim=finish('aluminum',{roughness:.32});
  const pearl=finish('resin');pearl.userData.bevel=.0024;
  const at=(x,y,z)=>[x*unit,y,z*unit];
  function post(mat,x,y,z,r,h,axis='y'){spindle(group,mat,...at(x,y,z),r,h,axis)}
  function rod(pts,r,mat=metal){bentTube(group,mat,pts.map(q=>at(...q)),r);}
  // Cabinet walls surround the recessed bowl. The vanity sits flush against
  // the partition, with two drawer fronts and a pair of cupboard doors.
  box(48.1,2.3,73.8,15.46,0,.084,body);
  box(47.78,1.56,74.12,15.67,.084,.657,body);
  for(const x of [47.78,73.59])box(x,1.56,x+.53,16.53,.084,.80,body);
  box(48.31,15.67,73.59,16.05,.084,.778,gap);
  for(const [a,b,y,t] of [[48.37,56.7,.09,.403],[48.37,56.7,.412,.779],[56.82,65.13,.09,.779],[65.25,73.52,.09,.779]]){
    box(a,16.05,b,16.56,y,t,graphite);
    const c=(a+b)/2;
    box(c-1.42,16.59,c+1.42,17.13,t-.05,t-.041,trim);
    for(const x of [c-1.36,c+1.13])box(x,16.56,x+.22,17.08,t-.067,t-.045,trim);
  }
  basin([
    [47.65,1.54,74.35,17.19,.49,.78],[47.65,1.54,74.35,17.19,.49,.837],
    [47.81,1.7,74.19,17.03,.59,.848],[49.54,4.95,72.46,15.37,1.9,.846],
    [49.83,5.24,72.17,15.08,1.83,.839],[50.21,5.62,71.79,14.7,1.8,.815],
    [51.06,6.37,70.94,13.75,1.8,.72],[52.16,7.18,69.84,12.87,1.93,.692],
    [53.69,7.84,68.31,12.21,1.98,.684]
  ],enamel);
  post(gap,61,.685,9.7,.029,.003);
  post(trim,61,.687,9.7,.026,.003);
  post(gap,61,.689,9.7,.022,.003);
  post(metal,61,.694,9.7,.019,.006);
  // A narrow ceramic overflow on the rear slope of the bowl.
  const slot=fitting(group,easedBox(.08,.012,.003,.001),gap,...at(61,.793,5.825));
  slot.rotation.x=.33;
  box(47.82,1.52,74.16,4.58,.847,1.161,pearl);
  box(48.27,4.58,73.69,4.98,1.055,1.089,body);
  // Deck and spout have distinct wall connections. Outlet lands over the bowl.
  for(const x of [56.2,61,65.8]){
    post(gap,x,1.005,4.609,.0365,.0025,'z');
    post(trim,x,1.005,4.83,.035,.016,'z');
    post(metal,x,1.005,5.06,.030,.005,'z');
  }
  rod([[61,1.005,4.74],[61,1.006,7.95],[61,.995,8.6],[61,.949,9.08]],.017);
  post(trim,61,.953,9.08,.019,.028);
  post(gap,61,.937,9.08,.014,.005);
  for(const x of [56.2,65.8]){
    post(metal,x,1.005,5.53,.025,.038,'z');
    post(x<61?material('#9d4138'):material('#366793'),x,1.021,6.052,.0035,.0015,'z');
    fitting(group,easedBox(.017,.073,.019,.005),trim,...at(x,.982,6.11));
  }
  box(48,1.54,74,4.67,1.09,1.96,body);
  planarMirror('洗面台の三面鏡',61,1.499,4.82,25.46,.784);
  for(const x of [55.5,66.5]){
    box(x-.09,4.84,x+.09,5.02,1.107,1.891,gap,false);
    box(x-.05,5.02,x+.05,5.08,1.107,1.891,trim,false);
  }
  box(48.15,4.69,73.85,5.49,1.9,1.95,ceilingLight);
  box(48.11,4.69,73.89,5.58,1.95,1.969,body);
  for(const x of [69.6,70.5,71.4])box(x,4.99,x+.6,5.11,1.063,1.08,trim,false);
  const lamp=new THREE.SpotLight('#fffaf3',3.1,1.74,.72,.83,2);
  lamp.position.set(...at(61,1.88,6.2));lamp.target.position.set(...at(61,.78,10.6));
  scene.add(lamp,lamp.target);
  // Shallow wall cabinet seen at the ceiling beside the mirror.
  box(47.52,3.5,50.58,18.42,2.024,2.357,body);
  box(50.58,3.94,50.76,17.98,2.057,2.312,pearl);
  box(50.76,14.84,50.82,17.35,2.099,2.257,gap,false);
  box(50.82,15.4,50.94,16.75,2.148,2.201,trim,false);
  // Laundry inlet, floor trap and the two visible wall plates.
  post(gap,79.3,1.16,1.535,.043,.003,'z');
  post(trim,79.3,1.16,1.95,.041,.031,'z');
  rod([[79.3,1.16,2.14],[79.3,1.16,4.14],[79.3,1.14,4.95],[79.3,1.076,4.98]],.014);
  post(metal,79.3,1.193,3.53,.019,.074);
  fitting(group,easedBox(.079,.012,.017,.003),trim,...at(79.3,1.233,3.53));
  post(trim,79.3,1.078,4.98,.019,.018);
  post(gap,79.3,1.064,4.98,.014,.009);
  post(trim,86,.004,19,.074,.008);post(body,86,.012,19,.058,.013);
  rod([[86,.019,19],[86,.056,19],[86,.064,19.74],[86,.062,20.68]],.022,body);
  post(gap,86,.062,20.7,.016,.002,'z');
  for(const z of [21,26]){
    box(47.51,z-1.08,47.86,z+1.08,1.142,1.266,body);
    for(const h of [1.155,1.205])box(47.86,z-.82,48,z+.82,h,h+.041,pearl);
  }
  combineFittings(group);
  collisions[0].push([47.5,1.5,74.4,17.24]);
}

// Local contact falloff on the receiving surface only. The same radial
// texture serves both rooms and all markings are merged into one draw.
function fixtureContacts(){
  const c=document.createElement('canvas');c.width=c.height=96;
  const ctx=c.getContext('2d'),gradient=ctx.createRadialGradient(48,48,0,48,48,48);
  for(const [p,a] of [[0,.53],[.34,.36],[.58,.14],[.82,.03],[1,0]])
    gradient.addColorStop(p,'rgba(0,0,0,'+a+')');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,96,96);
  const mat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,
    depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetUnits:-1,polygonOffsetFactor:-1});
  const marks=new THREE.Group();scene.add(marks);
  function shade(x,y,z,w,h,axis){
    const m=fitting(marks,new THREE.PlaneGeometry(w,h),mat,x*unit,y,z*unit);
    if(axis==='x')m.rotation.y=Math.PI/2;
    if(axis==='y')m.rotation.x=-Math.PI/2;
  }
  for(const z of [43.1,47])shade(2.23,.739,z,.127,.137,'x');
  for(const y of [.866,1.944])shade(2.23,y,35.3,.10,.112,'x');
  for(const y of [.956,1.33])shade(2.23,y-.015,56.68,.4,.127,'x');
  shade(2.23,.438,45,.88,.224,'x');
  shade(2.23,.816,24,.275,.156,'x');
  for(const x of [14,31])shade(x,.91,1.51,.122,.123,'z');
  for(const x of [56.2,61,65.8])shade(x,1.005,4.59,.136,.136,'z');
  shade(61,.0006,15.28,1.35,.185,'y');
  shade(79.3,1.16,1.51,.139,.143,'z');
  shade(86,.0006,19,.216,.216,'y');
  shade(73.09,.8488,5.96,.098,.086,'y');
  shade(4.9,.969,56.6,.121,.121,'y');
  shade(5.03,1.343,56.52,.115,.115,'y');
  shade(51,.906,128,.118,.102,'y');
  shade(29.7,.9005,118.8,.184,.168,'y');
  shade(55.2,.906,128,.105,.093,'y');
  for(const x of [35.35,39.62])for(const z of [114.13,127.1])shade(x,.906,z,.033,.032,'y');
  combineFittings(marks);
  for(const m of marks.children){m.castShadow=m.receiveShadow=false;m.raycast=()=>{};}
}

// A few unbranded dispensers like those visible in the listing. Dimensions
// are constrained by the narrow ledge behind the bowl and each shelf top.
function washAccessories(){
  const group=new THREE.Group();scene.add(group);
  const milk=finish('resin',{color:'#e1e2da',roughness:.29});
  const teal=finish('resin',{color:'#298281',roughness:.21,clearcoat:.44});
  const cap=finish('sheet',{color:'#e6e4df'});
  function bottle(x,y,z,r,h,body,angle){
    const mesh=new THREE.LatheGeometry([[0,.001],[r*.82,.001],[r*.98,.004],[r,.009],
      [r,h-.019],[r*.95,h-.011],[r*.77,h-.006],[.011,h],[.011,h+.006],[0,h+.006]]
      .map(([a,b])=>new THREE.Vector2(a,b)),24);
    fitting(group,mesh,body,x*unit,y,z*unit);
    const ring=(dy,radius,height)=>spindle(group,cap,x*unit,y+h+dy,z*unit,radius,height);
    ring(.009,.013,.015);ring(.022,.005,.014);
    const m=fitting(group,easedBox(.046,.008,.012,.003),cap,x*unit+.012*Math.cos(angle),y+h+.031,z*unit-.012*Math.sin(angle));
    m.rotation.y=angle;
    spindle(group,cap,x*unit+.032*Math.cos(angle),y+h+.025,z*unit-.032*Math.sin(angle),.0035,.008);
  }
  bottle(55.2,.9055,128,.026,.106,milk,1.14);
  bottle(73.09,.848,5.96,.027,.111,teal,2.93);
  bottle(4.9,.9685,56.6,.031,.116,milk,.41);
  bottle(5.03,1.3425,56.52,.026,.086,milk,-.38);
  combineFittings(group);
}
