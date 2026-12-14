// Directional shadows only. Estimate the gap in metres with a small blocker
// search, then integrate a disc whose radius follows the sun's angular size.
// The offsets rotate with the temporal sample and are fixed for still renders.
const solarFilter={value:new THREE.Vector3(1,0,1)};
function selectSolarFilter(phase){
  const a=phase*2.39996323;
  solarFilter.value.set(Math.cos(a),Math.sin(a),quality==='light'?0:quality==='high'?2:1);
}
function filterSun(shader){
  shader.uniforms.solarFilter=solarFilter;
  const code=`
    #include <shadowmap_pars_fragment>
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    uniform vec3 solarFilter;
    float sunDisc(sampler2D depthMap, vec2 dims, float bias, float radius, vec4 position){
      if(solarFilter.z<.5) return getShadow(depthMap,dims,bias,radius,position);
      vec3 p=position.xyz/position.w;
      if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))return 1.;
      p.z+=bias;
      vec2 stepUV=1./dims;
      float ct=0.,gap=0.;
      for(int i=0;i<5;i++){
        vec2 q=vec2(0.);
        if(i==1)q.x=2.6;
        if(i==2)q.x=-2.6;
        if(i==3)q.y=2.6;
        if(i==4)q.y=-2.6;
        float delta=(p.z-unpackRGBAToDepth(texture2D(depthMap,p.xy+stepUV*q)))*59.5;
        if(delta>.045){ct+=1.;gap+=delta;}
      }
      if(ct<.5) return getShadow(depthMap,dims,bias,radius,position);
      float width=clamp(.006*gap/ct,.009,.052);
      vec2 disk=solarFilter.xy;
      float lit=0.;
      float taps=solarFilter.z>1.5?20.:12.;
      for(int i=0;i<20;i++){
        if(float(i)>=taps) break;
        vec2 uv=p.xy+disk*(width*sqrt((float(i)+.5)/taps))/vec2(18.,20.);
        lit+=texture2DCompare(depthMap,uv,p.z);
        disk=mat2(-.737369,.67549,-.67549,-.737369)*disk;
      }
      return lit/taps;
    }
    #endif
  `;
  shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',code)
    .replace('#include <lights_fragment_begin>',THREE.ShaderChunk.lights_fragment_begin.replace(
      'getShadow( directionalShadowMap','sunDisc( directionalShadowMap'));
}

// A linear, high-dynamic-range hemispherical sky for the static environment
// and the background of the local room captures. No remote HDRI dependency.
function skyEnvironment(){
  const w=128,h=64;
  const data=new Uint16Array(w*h*4);
  const texture=new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.HalfFloatType);
  texture.mapping=THREE.EquirectangularReflectionMapping;
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  const c=new THREE.Color(),ground=new THREE.Color('#aa9e8d').multiplyScalar(1-.94*nightAmount.value);
  const half=THREE.DataUtils.toHalfFloat;
  for(let y=0;y<h;y++){
    const el=Math.PI*((y+.5)/h-.5),alt=Math.sin(el);
    for(let x=0;x<w;x++){
      const az=2*Math.PI*((x+.5)/w-.5);
      const d=skyUniforms.sunVector.value;
      const cosine=Math.max(0,d.y*alt+Math.cos(el)*(d.x*Math.cos(az)+d.z*Math.sin(az)));
      c.copy(skyUniforms.horizon.value).lerp(skyUniforms.zenith.value,Math.max(0,alt)**.68);
      c.multiplyScalar(.8+.58*Math.max(0,alt));
      const aureole=skyUniforms.glowWeight.value*(1.35*cosine**12+9*cosine**340)*Math.max(0,Math.min(1,d.y*6));
      const glow=skyUniforms.glow.value;
      c.r+=glow.r*aureole;c.g+=glow.g*aureole;c.b+=glow.b*aureole;
      c.lerp(ground,THREE.MathUtils.smoothstep(-alt,0,.24));
      c.multiplyScalar(alt<0 ? .78 : .94);
      const i=4*(y*w+x);
      data[i]=half(c.r);data[i+1]=half(c.g);data[i+2]=half(c.b);data[i+3]=half(1);
    }
  }
  texture.needsUpdate=true;
  return texture;
}
