import * as T from "three";
const vec = (...p) => new T.Vector3(...p);
// Tunnel volumes overlap the rooms slightly; finish each fade before the
// volume changes. The same world position always gives the same lighting.
export function surroundings(rooms, area, pos) {
  if (!area.mid) return [{ room: area, weight: 1 }];
  const along =
    (pos.x - area.mid.x) * area.dir.x +
    (pos.y - area.mid.y) * area.dir.y +
    (pos.z - area.mid.z) * area.dir.z;
  const mix = T.MathUtils.smoothstep(along, -15, 15);
  return [
    { room: rooms[area.a], weight: 1 - mix },
    { room: rooms[area.b], weight: mix },
  ];
}
export function lighting(scene, camera, renderer) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#090f18";
  g.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 64) {
    g.fillStyle = "#a3dcff";
    g.fillRect(x, 45, 43, 22);
    g.fillStyle = "#e9f6ff";
    g.fillRect(x, 86, 9, 55);
    g.fillStyle = "#ff6319";
    g.fillRect(x + 21, 125, 12, 26);
  }
  const env = new T.CanvasTexture(c);
  env.mapping = T.EquirectangularReflectionMapping;
  env.colorSpace = T.SRGBColorSpace;
  scene.environment = env;
  scene.environmentIntensity = 0.43;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  // Two fixed light sets can illuminate both ends of a tunnel at once.
  // Keeping the light count constant also avoids shader recompiles on entry.
  const rigs = Array.from({ length: 2 }, () => {
    const spot = new T.SpotLight(0x87cdff, 0, 56, 0.65, 0.63, 1.7);
    spot.castShadow = true;
    spot.shadow.autoUpdate = false;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.normalBias = 0.041;
    spot.shadow.bias = -0.00032;
    const edge = new T.PointLight(0xffffff, 0, 38, 1.65);
    const fill = new T.PointLight(0xff571a, 0, 35, 1.65);
    scene.add(spot, spot.target, edge, fill);
    return { spot, edge, fill };
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  // Retain linear radiance through the volume and bloom passes. Tone map only
  // the final fullscreen composite, after lights and exhaust have accumulated.
  const hdr = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 4,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const mist = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
  });
  // Extract each visible pixel once. The wide halos only consume already
  // filtered light, so fine sources never fall between coarse samples.
  const buffer = () =>
    new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      depthBuffer: false,
    });
  const bands = [1, 2, 4, 8].map((divisor) => ({
    divisor,
    horizontal: buffer(),
    vertical: buffer(),
  }));
  const screen = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const uniforms = {
    hdr: { value: hdr.texture },
    depthBuffer: { value: hdr.depthTexture },
    scatter: { value: mist.texture },
    inputLight: { value: null },
    axis: { value: new T.Vector2() },
    glowStrength: { value: 0 },
    core: { value: bands[0].vertical.texture },
    nearGlow: { value: bands[1].vertical.texture },
    midGlow: { value: bands[2].vertical.texture },
    wideGlow: { value: bands[3].vertical.texture },
    viewWorld: { value: camera.matrixWorld },
    projectionInverse: { value: camera.projectionMatrixInverse },
    sector: { value: [vec(), vec()] },
    atmosphere: { value: [new T.Vector3(), new T.Vector3()] },
    clock: { value: 0 },
    fogTint: { value: [new T.Color(), new T.Color()] },
  };
  function pass(fragmentShader, toneMapped = false) {
    return new T.ShaderMaterial({
      uniforms,
      toneMapped,
      depthTest: false,
      depthWrite: false,
      vertexShader:
        "varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader:
        "varying vec2 st;uniform sampler2D hdr;\n" + fragmentShader,
    });
  }
  const fogPass = pass(`
 uniform mat4 projectionInverse,viewWorld;
 uniform sampler2D depthBuffer;
 uniform vec3 sector[2],fogTint[2],atmosphere[2];
 uniform float clock;
 void main(){
  float depth=texture2D(depthBuffer,st).x;
  vec4 hit=projectionInverse*vec4(st*2.-1.,depth*2.-1.,1.);
  vec3 delta=mat3(viewWorld)*(hit.xyz/hit.w);
  vec3 eye=viewWorld[3].xyz;
  float stride=min(length(delta),53.)/16.;
  vec3 stepRay=normalize(delta)*stride;
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  vec3 world=eye+stepRay*jitter;
  float transmission=1.;
  vec3 light=vec3(0.);
  for(int i=0;i<16;i++){
   // Adjacent fog banks have disjoint bounds. Sample the nearer room
   // in its own coordinates so the shafts never slide through the passage.
   vec3 a=world-sector[0],b=world-sector[1];
   int bank=dot(b,b)<dot(a,a)?1:0;
   vec3 p=bank==0?a:b;
   float density=atmosphere[bank].x,sky=atmosphere[bank].y;
   float weight=atmosphere[bank].z;
   float interior=1.-smoothstep(14.,23.,max(max(abs(p.x),abs(p.z)),abs(p.y)));
   if(interior*weight==0.){world+=stepRay;continue;}
   float turbulence=sin(p.x*.32+clock*.28+sin(p.y*.71))*cos(p.z*.31-clock*.21+p.y*.25);
   float layer=1.-smoothstep(2.,10.,abs(p.y+2.*turbulence));
   float optical=stride*weight*interior*(.006+density*(.32+.68*layer)*(.94+turbulence*.64));
   float attenuation=exp(-optical);
   // A slatted aperture breaks the overhead spotlight into individual rays.
   float h=16.-p.y;
   vec2 offset=p.xz-vec2(5.-h*.41,-8.+h*.32);
   float beam=1.-smoothstep(.5,4.+h*.31,length(offset*vec2(.82,1.5)));
   float slots=smoothstep(.16,.4,abs(fract(offset.x/(1.65+h*.045))-.5));
   float strength=beam*(.12+.88*slots)*exp(-max(0.,h)*.091)*(1.-sky);
   vec3 source=fogTint[bank]+vec3(.39,.84,1.35)*strength;
   light+=transmission*(1.-attenuation)*source;
   transmission*=attenuation;
   world+=stepRay;
  }
  gl_FragColor=vec4(light,transmission);
 }`);
  // Full-resolution soft highlight extraction and the first horizontal
  // Gaussian pass. Avoid a threshold that switches thin emitters on/off.
  const brightPass = pass(`
    uniform vec2 axis;
    vec3 source(float i){
      vec3 c=min(texture2D(hdr,st+i*axis).rgb,vec3(9.));
      float peak=max(max(c.r,c.g),c.b);
      return c*(peak*peak/(peak*peak+.52));
    }
    void main(){
      vec3 c=source(0.)*.227027;
      c+=(source(-1.)+source(1.))*.194595;
      c+=(source(-2.)+source(2.))*.121622;
      c+=(source(-3.)+source(3.))*.054054;
      c+=(source(-4.)+source(4.))*.016216;
      gl_FragColor=vec4(c,1.);
    }`);
  // Pair neighboring taps using linear interpolation for the same nine
  // Gaussian weights with five texture reads. No frame history or jitter.
  const blur = pass(`
    uniform sampler2D inputLight;
    uniform vec2 axis;
    vec3 pairAt(float d){
      return texture2D(inputLight,st+axis*d).rgb+texture2D(inputLight,st-axis*d).rgb;
    }
    void main(){
      vec3 c=texture2D(inputLight,st).rgb*.227027;
      c+=pairAt(1.384615)*.316216+pairAt(3.230769)*.070270;
      gl_FragColor=vec4(c,1.);
    }`);
  const compose = pass(
    `
 uniform float glowStrength;
 uniform sampler2D scatter,core,nearGlow,midGlow,wideGlow;
 void main(){
   vec3 base=texture2D(hdr,st).rgb;
   vec4 mist=texture2D(scatter,st);
   vec3 halo=vec3(0.);
   if(glowStrength>0.) halo=texture2D(core,st).rgb*.105+texture2D(nearGlow,st).rgb*.13
            +texture2D(midGlow,st).rgb*.16+texture2D(wideGlow,st).rgb*.205;
   vec2 p=st-.5;
   vec3 color=(base*mist.a+mist.rgb+glowStrength*halo*sqrt(mist.a))*(1.07-.94*dot(p,p));
   gl_FragColor=vec4(color,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(17.214,63.547)))*41352.2)-.5)*.012;
 }`,
    true,
  );
  const size = new T.Vector2();
  const pockets = {
    1: 0.006,
    2: 0.018,
    3: 0.068,
    4: 0.049,
    11: 0.075,
    13: 0.022,
  };
  const cold = new T.Color(0x253b4e),
    warm = new T.Color(0x553629);
  function draw(material, output) {
    quad.material = material;
    renderer.setRenderTarget(output);
    renderer.render(quad, screen);
  }
  let previousQuality;
  return (zones, time, glowStrength, quality) => {
    const lite = quality === "lite";
    if (quality !== previousQuality) {
      renderer.shadowMap.enabled = !lite;
      previousQuality = quality;
    }
    uniforms.glowStrength.value = glowStrength;
    for (let i = 0; i < 2; i++) {
      const { room, weight } = zones[i] ?? { room: zones[0].room, weight: 0 };
      const { spot, edge, fill } = rigs[i];
      spot.position.set(5, 15, -8).add(room.p);
      spot.target.position.set(-5, -9, 0).add(room.p);
      spot.intensity = 3200 * weight;
      if (
        !lite &&
        weight > 0 &&
        (quality === "high" || spot.userData.room !== room || room.shadowDirty)
      ) {
        spot.shadow.needsUpdate = true;
        spot.userData.room = room;
        room.shadowDirty = false;
      }
      edge.position.set(-9, 6, -9).add(room.p);
      edge.color.set(room.color);
      edge.intensity = 205 * weight;
      fill.position.set(10, -9, 8).add(room.p);
      fill.intensity = 178 * weight;
      uniforms.sector.value[i].copy(room.p);
      uniforms.atmosphere.value[i].set(
        pockets[room.id] || 0,
        room.id === 8 || room.id === 9 ? 1 : 0,
        weight,
      );
      uniforms.fogTint.value[i].copy(
        [1, 2, 3, 13].includes(room.id) ? warm : cold,
      );
    }
    if (lite) {
      // A single canvas pass avoids multisampled HDR and all post-processing.
      // Keep material occlusion, sector light fades and inexpensive depth fog.
      scene.fog.density +=
        0.45 *
        (uniforms.atmosphere.value[0].x * uniforms.atmosphere.value[0].z +
          uniforms.atmosphere.value[1].x * uniforms.atmosphere.value[1].z);
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }
    uniforms.clock.value = time;
    renderer.getDrawingBufferSize(size);
    hdr.setSize(size.x, size.y);
    const w = Math.ceil(size.x / 2),
      h = Math.ceil(size.y / 2);
    if (quality === "fast") mist.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    else mist.setSize(w, h);

    renderer.setRenderTarget(hdr);
    renderer.render(scene, camera);
    draw(fogPass, mist);
    if (glowStrength === 0) {
      draw(compose, null);
      return;
    }
    let source = hdr;
    for (const { divisor, horizontal, vertical } of bands) {
      const width = Math.ceil(size.x / divisor),
        height = Math.ceil(size.y / divisor);
      horizontal.setSize(width, height);
      vertical.setSize(width, height);
      uniforms.inputLight.value = source.texture;
      uniforms.axis.value.set(1 / width, 0);
      draw(source === hdr ? brightPass : blur, horizontal);
      uniforms.inputLight.value = horizontal.texture;
      uniforms.axis.value.set(0, 1 / height);
      draw(blur, vertical);
      source = vertical;
    }
    draw(compose, null);
  };
}
