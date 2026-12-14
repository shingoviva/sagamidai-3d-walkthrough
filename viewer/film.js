// Linear HDR scene -> short temporal accumulation while still -> soft highlights
// -> adaptive exposure and a single ACES/sRGB output transform.
function filmPipeline(){
  const gl=renderer.getContext();
  const hdr=renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
  if(!hdr) return null;
  const modest=mobileUi.matches||navigator.deviceMemory<=4||navigator.hardwareConcurrency<=4;
  const stage=new THREE.Scene(),lens=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));stage.add(quad);
  const vertexShader='varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
  function pass(fragment,uniforms,toneMapped=false){
    return new THREE.ShaderMaterial({vertexShader,uniforms,depthTest:false,depthWrite:false,toneMapped,
      fragmentShader:'varying vec2 v;uniform sampler2D src;uniform vec2 pixel;\n'+fragment});
  }
  const pixel={value:new THREE.Vector2()},src={value:null};
  const blend=pass(`uniform sampler2D prior;uniform float weight;
    void main(){gl_FragColor=mix(texture2D(prior,v),texture2D(src,v),weight);}`,
    {src,pixel,prior:{value:null},weight:{value:1}});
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
    uniform sampler2D halo;uniform float exposure;
    void main(){
      vec3 c=texture2D(src,v).rgb;
      vec3 b=vec3(0.);
      for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
        vec2 p=vec2(float(i),float(j));
        b+=texture2D(halo,v+pixel*5.*p).rgb*exp(-.47*dot(p,p));
      }
      c+=b*.008;
      float l=dot(c,vec3(.2126,.7152,.0722));
      c*=mix(vec3(.974,.995,1.032),vec3(1.018,1.,.981),smoothstep(.04,.86,l));
      gl_FragColor=vec4(c*exposure,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,{src,pixel,halo:{value:null},exposure:{value:1}},true);
  function buffer(depthBuffer=false){
    return new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer});
  }
  const raw=buffer(true),history=[buffer(),buffer()],bloom=buffer();
  if(!modest&&gl.getParameter(gl.MAX_SAMPLES)>=2)raw.samples=2;
  const pattern=[[0,0],[-.375,.125],[.375,-.125],[.125,.375],[-.125,-.375]];
  let count=0,front=0,next=0,desired=1,current=1,lastTime=0;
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
    desired=THREE.MathUtils.clamp(1.31-.42*sky+(out?-.1:0),.78,1.33);
  }
  function render(now,changed){
    if(changed){count=0;next=now+165;adapt();}
    const sample=changed||count<(modest?3:5)&&now>=next;
    if(!sample&&Math.abs(current-desired)<.008)return;
    const dt=Math.min(.1,(now-lastTime)/1000);lastTime=now;
    current+=(desired-current)*(1-Math.exp(-dt*4.5));
    if(sample){
      renderer.getDrawingBufferSize(resolution);
      const scale=Math.min(1,Math.sqrt((modest?930000:2100000)/(resolution.x*resolution.y)));
      const w=Math.max(1,Math.round(resolution.x*scale)),h=Math.max(1,Math.round(resolution.y*scale));
      if(raw.width!==w||raw.height!==h){
        for(const b of [raw,...history])b.setSize(w,h);
        bloom.setSize(Math.max(1,w>>2),Math.max(1,h>>2));
        pixel.value.set(1/w,1/h);count=0;
      }
      const jitter=pattern[count],proj=camera.projectionMatrix,save=proj.clone();
      proj.elements[8]+=jitter[0]*2/w;proj.elements[9]+=jitter[1]*2/h;
      camera.projectionMatrixInverse.copy(proj).invert();
      try{renderer.setRenderTarget(raw);renderer.render(scene,camera);}
      finally{proj.copy(save);camera.projectionMatrixInverse.copy(proj).invert();renderer.setRenderTarget(null);}
      blend.uniforms.prior.value=history[front].texture;
      blend.uniforms.weight.value=1/(count+1);
      draw(blend,raw,history[1-front]);front=1-front;count++;
      draw(glow,history[front],bloom);
    }
    output.uniforms.halo.value=bloom.texture;
    output.uniforms.exposure.value=current;
    draw(output,history[front],null);
  }
  return {render};
}
