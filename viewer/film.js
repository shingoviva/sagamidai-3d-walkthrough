// Linear HDR scene -> depth-reprojected temporal AA -> soft highlights
// -> adaptive exposure and a single ACES/sRGB output transform.
const qualityInput=document.querySelector('#quality');
const compactGPU=window.matchMedia('(max-width:660px),(max-height:490px) and (pointer:coarse)').matches||navigator.deviceMemory<=4||navigator.hardwareConcurrency<=4;
const profiles={
  high:{dpr:2.25,limit:compactGPU?1750000:3500000,samples:7,sharp:.17},
  balanced:{dpr:1.85,limit:compactGPU?1200000:2300000,samples:5,sharp:.15},
  light:{dpr:1.15,limit:700000,samples:3,sharp:.11}
};
let quality='balanced';
try{const value=localStorage.getItem('tour-quality');if(Object.hasOwn(profiles,value)) quality=value;}catch{}
qualityInput.value=quality;
function filmPipeline(){
  const hdr=renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
  if(!hdr) return null;
  const stage=new THREE.Scene(),lens=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));stage.add(quad);
  const vertexShader='varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
  function pass(fragment,uniforms,toneMapped=false){
    return new THREE.ShaderMaterial({vertexShader,uniforms,depthTest:false,depthWrite:false,toneMapped,
      fragmentShader:'varying vec2 v;uniform sampler2D src;uniform vec2 pixel;\n'+fragment});
  }
  const pixel={value:new THREE.Vector2()},src={value:null};
  const previousVP=new THREE.Matrix4(),invVP=new THREE.Matrix4(),vp=new THREE.Matrix4();
  const blend=pass(`uniform sampler2D prior,depthTex;
    uniform mat4 previousVP,invVP;
    uniform vec2 clipRange;
    uniform float historyWeight;
    void main(){
      float d=texture2D(depthTex,v).r;
      float z=clipRange.x*clipRange.y/(clipRange.y-d*(clipRange.y-clipRange.x));
      vec3 fresh=texture2D(src,v).rgb;
      gl_FragColor=vec4(fresh,z);
      if(historyWeight<=0.)return;
      vec4 world=invVP*vec4(v*2.-1.,d*2.-1.,1.);
      vec4 last=previousVP*(world/world.w);
      if(last.w<=0.)return;
      vec2 uv=last.xy/last.w*.5+.5;
      if(any(lessThan(uv,pixel))||any(greaterThan(uv,1.-pixel)))return;
      vec4 prev=texture2D(prior,uv);
      // Reject surfaces newly visible around door jambs, railings and corners.
      float error=abs(prev.a-last.w)/max(.35,last.w);
      float trust=1.-smoothstep(.012,.045,error);
      vec3 a=texture2D(src,v+vec2(pixel.x,0.)).rgb;
      vec3 b=texture2D(src,v-vec2(pixel.x,0.)).rgb;
      vec3 c=texture2D(src,v+vec2(0.,pixel.y)).rgb;
      vec3 e=texture2D(src,v-vec2(0.,pixel.y)).rgb;
      vec3 lo=min(fresh,min(min(a,b),min(c,e)));
      vec3 hi=max(fresh,max(max(a,b),max(c,e)));
      vec3 old=clamp(prev.rgb,lo-.002,hi+.002);
      float motion=length((uv-v)/pixel);
      trust*=1.-.52*smoothstep(2.,48.,motion);
      trust*=1.-.65*smoothstep(.15,.8,length(old-fresh)/(.25+length(fresh)));
      gl_FragColor.rgb=mix(fresh,old,historyWeight*trust);
    }`,{src,pixel,prior:{value:null},depthTex:{value:null},previousVP:{value:previousVP},
      invVP:{value:invVP},clipRange:{value:new THREE.Vector2(camera.near,camera.far)},historyWeight:{value:0}});
  const glow=pass(`
    void main(){
      vec3 c=vec3(0.);
      for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
        vec3 s=texture2D(src,v+pixel*vec2(float(i),float(j))*1.45).rgb;
        c+=min(s,vec3(6.))*smoothstep(.94,2.5,dot(s,vec3(.2126,.7152,.0722)));
      }
      gl_FragColor=vec4(c/9.,1.);
    }`,{src,pixel});
  const output=pass(`
    uniform sampler2D halo;uniform float exposure,sharp;
    void main(){
      vec3 c=texture2D(src,v).rgb;
      vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
      vec3 r=texture2D(src,v+dx).rgb,l=texture2D(src,v-dx).rgb;
      vec3 u=texture2D(src,v+dy).rgb,d=texture2D(src,v-dy).rgb;
      vec3 n=(r+l+u+d)*.25;
      // Edge-directed resolve in linear light. Avoid sharpening silhouettes.
      const vec3 lum=vec3(.2126,.7152,.0722);
      vec4 y=vec4(dot(l,lum),dot(r,lum),dot(u,lum),dot(d,lum));
      float mid=dot(c,lum);
      float hi=max(mid,max(max(y.x,y.y),max(y.z,y.w)));
      float lo=min(mid,min(min(y.x,y.y),min(y.z,y.w)));
      float edge=smoothstep(.14,.48,(hi-lo)/(.035+hi));
      if(edge>.01){
        vec2 tangent=vec2(y.w-y.z,y.y-y.x);
        tangent/=max(max(abs(tangent.x),abs(tangent.y)),.001);
        vec2 delta=tangent*pixel*.68;
        vec3 along=(texture2D(src,v+delta).rgb+texture2D(src,v-delta).rgb)*.5;
        float kink=clamp(abs(mid-dot(n,lum))/max(hi-lo,.001),0.,1.);
        // One-pixel rails and wires can have equal opposing neighbors,
        // leaving the gradient undefined. Resolve their coverage gently.
        float thin=smoothstep(.32,.54,kink);
        c=mix(c,along,edge*(.30+.52*kink));
        c=mix(c,n,edge*(.115+.22*thin));
      }
      vec3 bound=.11*c+vec3(.002);
      c+=clamp((c-n)*sharp*(1.-edge),-bound,bound);
      vec3 b=vec3(0.);
      for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
        vec2 p=vec2(float(i),float(j));
        b+=texture2D(halo,v+pixel*5.*p).rgb*exp(-.47*dot(p,p));
      }
      c+=b*.008;
      float brightness=dot(c,lum);
      c*=mix(vec3(.974,.995,1.032),vec3(1.018,1.,.981),smoothstep(.04,.86,brightness));
      gl_FragColor=vec4(c*exposure,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,{src,pixel,halo:{value:null},exposure:{value:1},sharp:{value:0}},true);
  function buffer(depthBuffer=false){
    return new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer});
  }
  const raw=buffer(true),history=[buffer(),buffer()],bloom=buffer();
  raw.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
  raw.depthTexture.minFilter=raw.depthTexture.magFilter=THREE.NearestFilter;
  blend.uniforms.depthTex.value=raw.depthTexture;
  const pattern=[[0,0],[-.33,.18],[.33,-.18],[.18,.36],[-.18,-.36],[-.42,-.25],[.42,.25]];
  let count=0,front=0,desired=1,current=1,lastTime=0,phase=0,settled=0;
  const previousPosition=new THREE.Vector3(),previousRotation=new THREE.Quaternion();
  const resolution=new THREE.Vector2();
  function draw(mat,from,to){
    src.value=from.texture;
    quad.material=mat;renderer.setRenderTarget(to);renderer.render(stage,lens);
  }
  function adapt(){
    const p=camera.position,x=Math.round(p.x/unit),z=Math.round(p.z/unit);
    const out=z>[255,255,191][floor];
    const idx=4*((floor*262+z+2)*151+x+2);
    const sky=out?1:lightAtlas.image.data[idx]/255||0;
    desired=THREE.MathUtils.clamp(1.47-.50*sky+(out?-.18:0),.79,1.47);
  }
  function render(now,changed,reset){
    const preset=profiles[quality];
    if(changed){settled=0;adapt();}
    const cut=reset||camera.position.distanceToSquared(previousPosition)>.45*.45||
      Math.abs(previousRotation.dot(camera.quaternion))<.983;
    if(cut){count=phase=0;}
    const sample=changed||settled<preset.samples;
    if(!sample&&Math.abs(current-desired)<.008)return;
    const dt=Math.min(.1,(now-lastTime)/1000);lastTime=now;
    current+=(desired-current)*(1-Math.exp(-dt*4.5));
    if(sample){
      renderer.getDrawingBufferSize(resolution);
      const scale=Math.min(1,Math.sqrt(preset.limit/(resolution.x*resolution.y)));
      const w=Math.max(1,Math.round(resolution.x*scale)),h=Math.max(1,Math.round(resolution.y*scale));
      if(raw.width!==w||raw.height!==h){
        for(const b of [raw,...history])b.setSize(w,h);
        bloom.setSize(Math.max(1,w>>2),Math.max(1,h>>2));
        pixel.value.set(1/w,1/h);count=phase=0;
      }
      selectSolarFilter(phase%preset.samples);
      const jitter=pattern[phase%preset.samples],proj=camera.projectionMatrix,save=proj.clone();
      proj.elements[8]+=jitter[0]*2/w;proj.elements[9]+=jitter[1]*2/h;
      camera.projectionMatrixInverse.copy(proj).invert();
      try{
        renderer.setRenderTarget(raw);renderer.render(scene,camera);
        vp.multiplyMatrices(proj,camera.matrixWorldInverse);
        invVP.copy(vp).invert();
      }finally{proj.copy(save);camera.projectionMatrixInverse.copy(proj).invert();renderer.setRenderTarget(null);}
      blend.uniforms.prior.value=history[front].texture;
      blend.uniforms.historyWeight.value=Math.min(.78,count/(count+1));
      draw(blend,raw,history[1-front]);front=1-front;
      previousVP.copy(vp);
      previousPosition.copy(camera.position);previousRotation.copy(camera.quaternion);
      count=Math.min(count+1,preset.samples);phase++;settled++;
      draw(glow,history[front],bloom);
    }
    output.uniforms.sharp.value=preset.sharp;
    output.uniforms.halo.value=bloom.texture;
    output.uniforms.exposure.value=current;
    draw(output,history[front],null);
  }
  return {render};
}
