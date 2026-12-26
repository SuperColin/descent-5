import * as T from "three";

// Visual radius, seconds, pressure radius and maximum displacement in world units.
const profiles = {
  gate: [5.6, 0.76, 15, 0.78],
  rubble: [4.8, 0.94, 13, 0.55],
  bot: [3.9, 0.72, 14, 0.86],
  relay: [9, 1.22, 28, 1.95],
  warden: [12, 1.48, 34, 2.55],
};

// A depth-tested patch of hot gas and a thinner outward pressure front.
// Premultiplied output lets the fire add light as the cooler plume obscures it.
const fragmentShader = `
varying vec2 p;
uniform float age, seed, blast;
uniform vec3 tint;
float hash(vec2 v) {
  vec3 a = fract(vec3(v.xyx)*vec3(.1031,.1030,.0973));
  a += dot(a, a.yzx + 33.33 + seed);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 v) {
  vec2 i = floor(v), f = fract(v);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main() {
  float r=length(p);
  float pixel=fwidth(r);
  if(r>1.) discard;
  float fade=1.-age;
  float front=.09+.86*(1.-fade*fade*fade);
  float width=max(pixel,.009)+age*.033;
  float ring=1.-smoothstep(0.,width,abs(r-front));
  vec2 u=p*(5.6/(.38+age)) + vec2(0.,age*2.);
  float n=.56*noise(u)+.29*noise(u*2.2-age)+.15*noise(u*5.);
  float cloud=r+(.5-n)*.55;
  float density=1.-smoothstep(.02,.16+front*.55,cloud);
  float heat=max(0.,density-age*1.12);
  float core=exp(-r*9.)*fade*fade;
  vec3 fire=tint*(heat*heat*5.+core*6.+ring*fade*fade*(.18+1.42*blast));
  fire+=vec3(1.,.86,.62)*(core*9.+pow(heat,5.)*3.);
  float smoke=density*fade*blast*.85;
  gl_FragColor=vec4(fire+vec3(.13,.105,.09)*smoke, smoke);
}`;

export function createBlasts(scene, flash) {
  const plane = new T.PlaneGeometry(2, 2);
  const slots = Array.from({ length: 8 }, () => {
    const uniforms = {
      age: { value: 0 },
      seed: { value: 0 },
      blast: { value: 0 },
      tint: { value: new T.Color() },
    };
    const mesh = new T.Mesh(
      plane,
      new T.ShaderMaterial({
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        uniforms,
        vertexShader: `varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader,
      }),
    );
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, uniforms, life: 0 };
  });
  const push = new T.Vector3(),
    away = new T.Vector3(),
    origin = new T.Vector3();
  let shake = 0,
    phase = 0,
    power = 0,
    muzzle = 0;
  function plume(p, size, duration, color, large) {
    const s =
      slots.find((s) => !s.mesh.visible) ??
      slots.reduce((a, b) => (a.life < b.life ? a : b));
    s.size = size;
    s.life = s.duration = duration;
    s.mesh.visible = true;
    s.mesh.position.copy(p);
    s.uniforms.tint.value.setHex(color);
    s.uniforms.seed.value = Math.random() * 10;
    s.uniforms.blast.value = large ? 1 : 0;
  }
  function impact(point, aim, target) {
    muzzle = 46;
    if (!point) return;
    // Bring the contact flash forward through the face of the grate or rock.
    origin
      .copy(point)
      .addScaledVector(
        aim,
        -(target?.type === "gate" ? (target.rubble ? 2.65 : 0.71) : 0.32),
      );
    plume(
      origin,
      target ? 1.34 : 0.86,
      0.21,
      target ? 0xff8126 : 0x49cbff,
      false,
    );
  }
  function detonate(target, pos) {
    const [size, life, range, travel] =
      profiles[target.rubble ? "rubble" : target.type];
    const center = target.g.position;
    const color =
      target.type === "relay" ? 0x56cdff : target.rubble ? 0xffaa62 : 0xff5715;
    plume(center, size, life, color, true);
    // Reuse the muzzle light during the high-energy part of the blast.
    power = size * size * 14;
    flash.position.copy(center);
    flash.color.setHex(color);
    flash.distance = size * 2.7;
    away.subVectors(pos, center);
    const falloff = Math.max(0, 1 - away.length() / range);
    push
      .addScaledVector(away.normalize(), travel * falloff)
      .clampLength(0, 2.6);
    shake = Math.max(shake, Math.min(1, travel * 0.8 * falloff));
    return life;
  }
  function update(dt, camera, pos, dir, shakeEnabled) {
    for (const s of slots) {
      if (!s.mesh.visible) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      s.uniforms.age.value = 1 - s.life / s.duration;
      s.mesh.quaternion.copy(camera.quaternion);
      s.mesh.scale.setScalar(
        Math.min(s.size, camera.position.distanceTo(s.mesh.position) * 1.25),
      );
    }
    if (power > 1) {
      flash.intensity = power;
      power *= Math.exp(-dt * 11);
    } else {
      flash.position.copy(pos).addScaledVector(dir, 2);
      flash.color.setHex(0x42eaff);
      flash.distance = 11;
      flash.intensity = muzzle;
    }
    muzzle *= Math.exp(-dt * 22);
    if (shake > 0.001) {
      phase += dt;
      if (shakeEnabled) {
        camera.rotateX(shake * 0.041 * Math.sin(phase * 81));
        camera.rotateY(shake * 0.031 * Math.sin(phase * 67 + 0.7));
        camera.rotateZ(shake * 0.027 * Math.sin(phase * 48));
      }
      shake *= Math.exp(-dt * 6.2);
    }
  }
  // Integrate remaining displacement exactly, independently of thrust and FPS.
  function drift(dt, step) {
    step.copy(push).multiplyScalar(1 - Math.exp(-dt * 8));
    push.sub(step);
  }
  return { impact, detonate, update, drift };
}
