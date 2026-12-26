// Benchmark-only half-resolution screen-space contact term, fused into the
// depth-reading fog shader. No extra G-buffer or denoising pass.
export function withOcclusion(source) {
  return source
    .replace(
      "uniform float clock;",
      `
 uniform float clock;
 vec3 surfaceAt(vec2 uv){
   vec4 p=projectionInverse*vec4(2.*uv-1.,texture2D(depthBuffer,uv).r*2.-1.,1.);
   return p.xyz/p.w;
 }
 float occlusion(vec3 p){
   vec3 n=normalize(cross(dFdx(p),dFdy(p)));
   vec2 radius=.72/(abs(p.z)*vec2(projectionInverse[0].x,projectionInverse[1].y));
   vec2 unit=vec2(1.,0.);
   float amount=0.;
   for(int j=0;j<12;j++){
     unit=mat2(-.73737,.67549,-.67549,-.73737)*unit;
     vec3 d=surfaceAt(st+unit*radius*(float(j)+.5)/12.)-p;
     float r=max(length(d),.001);
     amount+=max(dot(n,d)/r-.09,0.)*max(1.-r/1.55,0.);
   }
   return 1.-min(.42,amount/8.);
 }`,
    )
    .replace(
      "gl_FragColor=vec4(light,transmission);",
      "gl_FragColor=vec4(light,transmission*occlusion(hit.xyz/hit.w));",
    );
}
