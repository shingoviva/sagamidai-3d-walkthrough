// Model levels in metres relative to the timber hall. The listing gives
// finishes and step count, not surveyed levels. Each riser is eased only
// for the observer's eye, leaving the masonry edges square.
const entryLevel={inside:-.145,landing:-.18,drive:-.54};
function entryHeight(x,z){
  if((x>=47&&z<255)||z<214)return 0;
  const ease=(at,r)=>THREE.MathUtils.smoothstep(z,at-r,at+r);
  return entryLevel.inside*ease(221,6)-.035*ease(255,3)
    -.12*(ease(282,5)+ease(290,5)+ease(298,5));
}
function buildEntry(){
  const {inside,landing,drive}=entryLevel;
  const grout=material('#706761'),reveal=material('#493d34');
  const tiles=new THREE.Group();scene.add(tiles);
  const clay=['#c1a68c','#bea08a','#c8ae95'].map(color=>finish('entryTile',{color,roughness:.74}));
  const slate=['#77716b','#7c756e','#746f69'].map(color=>finish('entryTile',{color,roughness:.59}));
  const foundation=material('#a29b92',{map:grain([235,235,234],12)});
  function tile(a,z,b,end,lo,hi,mat){
    const m=box(a,z,b,end,lo,hi,mat,false);
    if(m)tiles.add(m);
  }
  function grid(a,z,b,end,y,n,m,palette){
    const w=(b-a)/n,d=(end-z)/m;
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      tile(a+i*w+.04,z+j*d+.04,a+(i+1)*w-.04,z+(j+1)*d-.04,y-.009,y,
        palette[(i*7+j*11+i*j*17)%3]);
    }
  }
  // Recessed tiled doma, raised timber return and the metal weather sill.
  grid(1.5,221,45.5,254,inside,8,6,slate);
  box(1.5,220.99,45.5,221.68,inside,-.022,shoeOak);
  box(1.5,221.67,45.5,221.73,inside,inside+.016,reveal);
  box(1.49,219.35,45.52,221.89,-.027,.002,treadFinish);
  for(const [x,u] of [[1.36,1.75],[45.25,45.64]])box(x,221.7,u,253.65,inside,.025,shoeOak);
  for(const [a,b] of [[1.5,9],[42,45.5]])box(a,253.35,b,254,inside,.025,shoeOak);
  box(0,220.95,1.5,255,inside,0,mats.white);
  box(45.5,221,47,255,inside,0,mats.white);
  box(0,253.5,9,256.5,inside,0,mats.white);
  box(42,253.5,47,256.5,inside,0,mats.white);
  box(0,255,146,256.52,-.59,inside,foundation);
  box(47,255,146,256.52,inside,0,foundation);
  for(const x of [0,143])box(x,0,x+3,255,-.59,-.19,foundation);
  for(const [a,b] of [[0,9],[42,146]])box(a,256.52,b,256.76,landing,.018,foundation);
  box(9,253.4,42,257.4,landing-.018,inside+.016,entryStop);
  tile(9,253.34,42,257.43,inside+.016,inside+.022,metal);
  for(const z of [253.7,254.04,256.7,257.04])tile(9,z,42,z+.15,inside+.022,inside+.025,entryHardware);
  // The landing and lower courses have independent horizontal and vertical faces.
  for(const [j,z,end] of [[0,256.75,282],[1,282,290],[2,290,298]]){
    const y=landing-j*.12;
    tile(0,z,49,end,drive-.026,y-.008,grout);
    grid(0,z,49,end,y,12,j===0?6:2,clay);
    for(let i=0;i<12;i++){
      const x=i*49/12;
      tile(x+.04,end,x+49/12-.04,end+.21,y-.117,y-.012,clay[(i+j)%3]);
    }
    for(let k=0;k<3-j;k++)for(let i=0;i<(j?2:6);i++){
      const step=(end-z)/(j?2:6);
      tile(49,z+i*step+.04,49.2,z+(i+1)*step-.04,y-.117-k*.12,y-.012-k*.12,clay[(i+k)%3]);
    }
    tile(0,end-.14,49,end+.25,y-.016,y+.0008,clay[0]);
  }
  tile(0,298,49,346,drive-.055,drive,foundation);
  combineFittings(tiles);
  for(const m of tiles.children){m.castShadow=false;m.userData.targetFloor=0;}
  // Bronze perimeter profiles on both faces, an exterior drip moulding,
  // and a small intercom with a hood, recessed lens and speaker slots.
  for(const side of [-1,1]){
    const z=255+side*1.96;
    for(const x of [9,41])box(x-.32,z-.17,x+1.31,z+.17,inside,2.052,entryHardware);
    box(8.68,z-.17,42.31,z+.17,2.052,2.093,entryHardware);
  }
  box(8.4,256.52,42.6,257.52,2.092,2.105,entryStop);
  box(4.02,256.73,7.22,257.44,1.04,1.235,entryStop);
  box(4.17,257.44,7.07,257.6,1.049,1.221,entryHardware);
  box(4.1,257.41,7.14,257.94,1.22,1.23,entryStop);
  box(4.48,257.6,6.77,257.69,1.146,1.206,mats.frame);
  box(4.88,257.61,6.34,257.76,1.06,1.089,metal);
  for(let i=0;i<4;i++)box(4.75,257.6,6.47,257.68,1.101+i*.009,1.105+i*.009,entryStop);
  const ring=new THREE.Group();scene.add(ring);
  spindle(ring,metal,5.62*unit,1.177,257.75*unit,.019,.007,'z');
  spindle(ring,stoveGlass,5.62*unit,1.177,257.89*unit,.015,.006,'z');
  combineFittings(ring);
  // Deep side returns and a light textured render outside the portal.
  const render=finish('sheet',{color:'#e5dfd2',roughness:.89,map:surfaces.wall.color,normalMap:surfaces.wall.normal,normalScale:new THREE.Vector2(.18,.18)});
  for(const [a,b] of [[0,9],[42,76],[119,146]]){
    box(a,256.74,b,256.87,-.122,2.15,render);
    box(a,256.77,b,257.08,-.135,-.121,entryHardware,false);
  }
  box(9,256.74,42,256.87,2.093,2.15,render);
  box(76,256.74,119,256.87,-.122,.047,render);
  box(76,256.77,119,257.08,-.135,-.121,entryHardware,false);
  box(75.5,256.88,119.5,257.52,.027,.049,entryStop);
  box(0,257,49,276.2,2.265,2.305,mats.white);
  box(0,275.6,49,276.3,2.217,2.279,entryStop);
  for(const x of [.5,145.36])box(x-1.11,275.22,x+1.11,277.5,drive,landing+.06,mats.frame);
}

function shoeStorage(){
  const liner=finish('sheet',{color:'#c4b5a0',roughness:.69});
  const shelf=finish('sheet',{color:'#a69a89',roughness:.57});
  const seam=material('#48382e');
  const fittingMetal=finish('aluminum',{color:'#bdb7af'});
  function pair(start,end,low,top,levels,label){
    box(1.6,start,2.03,end,low,top,liner);
    for(const z of [start,end-.47])box(2.03,z,10.47,z+.47,low,top,shoeOak);
    for(const h of [low,top-.019])box(2.03,start+.47,10.47,end-.47,h,h+.019,shoeOak);
    const halves=[];
    for(const side of [1,-1]){
      const z=side===1?start+.09:end-.09;
      const span=(end-start)/2-.145;
      const leaf=new THREE.Group();
      const pivot=new THREE.Vector3(10.78*unit,0,z*unit);
      const door={floor:0,dir:'v',fixed:10.78,start:Math.min(z,z+span*side),end:Math.max(z,z+span*side),
        label,leaf,closed:pivot,open:pivot,closedAngle:-side*Math.PI/2,delta:side*1.49,
        span,width:span,type:'hinge',passage:false,shoe:true,low,top,amount:0,target:0};
      scene.add(leaf);
      const panel=box(0,-.266,span,.266,low+.002,top-.002,shoeOak);
      leaf.add(panel);
      // Concealed hinges and a shallow recessed finger pull on the inside edge.
      const inward=side;
      for(const h of [low+.082,top-.082]){
        const hinge=box(.16,inward*.44-.15,1.98,inward*.44+.15,h-.013,h+.013,fittingMetal,false);
        leaf.add(hinge);
      }
      const pull=box(span-.63,-.3,span-.21,.3,low+.021,low+.028,seam,false);
      leaf.add(pull);
      for(const m of leaf.children)m.userData.door=door;
      doors.push(door);halves.push(door);positionDoor(door);
    }
    halves[0].partner=halves[1];halves[1].partner=halves[0];
    const interior=new THREE.Group();scene.add(interior);
    for(const y of levels){
      interior.add(box(2.2,start+.52,10.17,end-.52,y,y+.014,shelf,false));
      interior.add(box(10.16,start+.52,10.26,end-.52,y-.01,y+.014,liner,false));
      for(const z of [start+.55,end-.55])for(const x of [3,9])
        interior.add(box(x,z-.08,x+.28,z+.08,y-.012,y,fittingMetal,false));
    }
    interior.add(box(2.03,start+.47,2.1,end-.47,low+.019,top-.019,liner,false));
    combineFittings(interior,halves[0]);
  }
  pair(198,215.5,.12,1.825,[.47,.66,.85,1.04,1.23,1.42,1.61],'下駄箱・縦長収納');
  pair(215.5,233,.12,.98,[.327,.531,.735],'下駄箱・カウンター下');
  pair(198,215.5,1.825,2.42,[2.11],'下駄箱・上段左');
  pair(215.5,233,1.825,2.42,[2.11],'下駄箱・上段右');
  box(1.6,215.5,11.55,233.2,.98,1.011,treadFinish);
  box(1.6,215.5,10.5,215.92,1.011,1.825,shoeOak);
  box(1.6,215.92,2.02,233,1.011,1.825,shoeOak);
  collisions[0].push([1,198,11.5,233]);
}
