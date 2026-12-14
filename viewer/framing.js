// Matched views, estimated from architectural edges. Plan x,z; eye in metres;
// heading, vertical FOV, horizon fraction, aspect ratio and visible open doors.
const listingFrames = [
 ['玄関からホール',0,24,251,.51,0,76,.51],
 ['玄関収納',0,39.7,200.4,1.20,134.35,95.45,.479],
 ['リビングから階段',0,61.42,239.08,1.494,-46.1,89.67,.488],
 ['LDK 全景',0,79,248,1.42,-2,84,.49],
 ['リビングからダイニング',0,131,228,1.39,79,87,.5],
 ['階段からリビング',0,139,143,1.38,124,91,.5],
 ['キッチン全景',0,94,94,1.39,90,99,.42],
 ['カウンター正面',0,35,80.5,1.39,180,89,.39],
 ['コンロからシンク',0,8,82,1.36,-139,88,.41],
 ['食洗機',0,31,86,1.35,180,53,.5,4/3,'食洗機',-53],
 ['ガスコンロ',0,15,98,1.51,180,51,.5,4/3,null,-37],
 ['シンク',0,46,103,1.55,180,59,.5,4/3,null,-45],
 ['背面収納',0,36,110,1.36,0,99,.53],
 ['洗面室',0,92,57,1.34,37,96,.47],
 ['洗面台・鏡',0,83,52,1.18,28,94,.47,.75],
 ['浴室・縦位置',0,43,48,.87,64,100,.53,.75],
 ['浴室',0,42,55,1.25,49,89,.48],
 ['トイレ',0,108,47,1.23,0,91,.38,.75,'1階トイレ'],
 ['洗面台',1,105,55,1.23,0,67,.48],
 ['トイレ',1,115,31,1.27,-42,87,.37,.75,'2階トイレ'],
 ['和室・障子',1,66,103,.73,30,79,.56],
 ['和室・押し入れ',1,66,9,1.22,145,71,.49],
 ['和室・引き戸',1,9,8,.81,-153,86,.55,4/3,'和室の引き戸'],
 ['和室・床の間',1,18,61,1.28,180,76,.49],
 ['洋室 6.8帖',1,67,161,1.32,136,84,.5],
 ['洋室 6.8帖・収納',1,26,222,1.29,0,74,.5,4/3,'クローゼット'],
 ['洋室 5.3帖',1,76,209,1.3,-136,78,.5],
 ['洋室 5.3帖・収納',1,79,244,.68,-22,81,.57,4/3,'クローゼット'],
 ['ベランダ',1,8,267,1.24,-89,72,.48],
 ['洋室 9帖',2,91,101,1.35,141,80,.5],
 ['洋室 9帖・収納',2,48,169,1.26,0,85,.5,4/3,'クローゼット'],
 ['洋室 9帖・入口',2,8,176,.67,-33,83,.55,4/3,'クローゼット|9帖洋室の扉'],
 ['洋室 6.5帖',2,99,56,1.34,42,80,.49],
 ['洋室 6.5帖・収納',2,48,30,1.31,-90,82,.49,4/3,'クローゼット'],
 ['洋室 6.5帖・入口',2,80,8,1.24,-148,91,.5,4/3,'6.5帖'],
 ['洋室 6.5帖・建具',2,43,7,.72,-112,85,.55,4/3,'6.5帖'],
 ['納戸',2,103,139,1.28,-153,82,.49],
 ['納戸・掃き出し口',2,132,138,.62,166,75,.55],
 ['ルーフバルコニー',2,11,198,1.38,-130,81,.52],
 ['道路から正面',0,79,483,1.5,0,66,.72],
 ['道路から外観',0,225,425,1.45,36,79,.72]
];

let framed=false;
function installFrames(resize){
  const dialog=document.querySelector('#frames'),pick=dialog.querySelector('select');
  const stage=dialog.querySelector('div'),launch=document.querySelector('#show-frames');
  let saved;
  listingFrames.forEach(([name,f],i)=>pick.add(new Option((f+1)+'階 · '+name,i)));
  function show(i){
    pick.selectedIndex=(i+listingFrames.length)%listingFrames.length;
    const [,f,x,z,h,angle,fov,horizon,aspect=4/3,open,tilt=0]=listingFrames[pick.selectedIndex];
    framed={aspect,fov,horizon};
    floor=f;
    camera.position.set(x*unit,f*rise+h,z*unit);
    yaw=THREE.MathUtils.degToRad(angle);pitch=THREE.MathUtils.degToRad(tilt);
    camera.rotation.set(pitch,yaw,0);
    for(const d of doors)if(d.floor===floor){
      const amount=Number(!!open&&open.split('|').some(label=>d.label.includes(label)));
      if(d.amount!==amount){d.amount=amount;positionDoor(d);}
    }
    reflectionRevision++;
    fit();
  }
  function fit(){
    if(!framed)return;
    const width=Math.min(stage.clientWidth,stage.clientHeight*framed.aspect);
    view.style.width=width+'px';
    view.style.height=width/framed.aspect+'px';
    resize();
  }
  new ResizeObserver(fit).observe(stage);
  launch.onclick=()=>{
    saved={floor,yaw,pitch,fov:camera.fov,pos:camera.position.clone(),amounts:doors.map(d=>d.amount)};
    keys.clear();
    dialog.showModal();
    stage.append(view);
    show(listingFrames[pick.selectedIndex][1]===floor?pick.selectedIndex:listingFrames.findIndex(v=>v[1]===floor));
  };
  pick.onchange=()=>show(pick.selectedIndex);
  dialog.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>show(pick.selectedIndex+Number(b.dataset.step)));
  dialog.querySelector('[data-return]').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    framed=false;
    ({floor,yaw,pitch}=saved);
    camera.position.copy(saved.pos);
    camera.rotation.set(pitch,yaw,0);
    camera.clearViewOffset();
    camera.fov=saved.fov;
    doors.forEach((d,i)=>{if(d.amount!==saved.amounts[i]){d.amount=saved.amounts[i];positionDoor(d);}});
    reflectionRevision++;
    view.style.width=view.style.height='';
    dialog.before(view);
    resize();
  };
}
