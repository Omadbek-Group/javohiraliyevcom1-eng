import{D as e,F as t,I as n,K as r,N as i,U as a,V as o,_ as s,f as c,k as l,o as u,s as d,w as f,x as p}from"./three-B3Jx4hIL.js";var m={low:512,medium:1024,high:1536},h=4096,g=`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`,_=`
#define PI 3.141592653589793
uniform samplerCube cube;
uniform float yaw;
varying vec2 vUv;
vec3 toSRGB(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  float lon = (vUv.x - 0.5) * 2.0 * PI;
  float lat = (vUv.y - 0.5) * PI;
  float h = yaw - lon;
  vec3 dir = vec3(-sin(h) * cos(lat), sin(lat), -cos(h) * cos(lat));
  gl_FragColor = vec4(toSRGB(textureCube(cube, dir).rgb), 1.0);
}
`;async function v(i,o,d,p,v){let b=i.capabilities.maxTextureSize,x=Math.min(m[v],i.capabilities.maxCubemapSize),S=Math.min(h,b,x*4),C=S/2,w=i.extensions.has(`EXT_color_buffer_half_float`)||i.extensions.has(`EXT_color_buffer_float`),T=new u(x,{type:w?s:a,generateMipmaps:!1}),E=new c(.05,500,T),D=new r(S,C,{type:a,depthBuffer:!1}),O=new n({vertexShader:g,fragmentShader:_,uniforms:{cube:{value:T.texture},yaw:{value:p}},depthTest:!1,depthWrite:!1}),k=new f(new l(2,2),O),A=new t;A.add(k);let j=new e(-1,1,1,-1,0,1),M=i.getRenderTarget();try{E.position.copy(d),o.add(E),E.update(i,o),o.remove(E),i.setRenderTarget(D),i.render(A,j);let e=new Uint8Array(S*C*4);return i.readRenderTargetPixels(D,0,0,S,C,e),{blob:await y(e,S,C),width:S,height:C}}finally{i.setRenderTarget(M),o.remove(E),T.dispose(),D.dispose(),k.geometry.dispose(),O.dispose()}}async function y(e,t,n){let r=document.createElement(`canvas`);r.width=t,r.height=n;let i=r.getContext(`2d`);if(!i)throw Error(`2d context unavailable`);let a=i.createImageData(t,n),o=t*4;for(let t=0;t<n;t+=1)a.data.set(e.subarray((n-1-t)*o,(n-t)*o),t*o);return i.putImageData(a,0,0),b(r,`image/jpeg`,.92)}function b(e,t,n){return new Promise((r,i)=>e.toBlob(e=>e?r(e):i(Error(`toBlob failed`)),t,n))}var x=`
#define PI 3.141592653589793
uniform sampler2D map;
uniform float yaw;
uniform float pitch;
uniform float tanHalf;
uniform float aspect;
varying vec2 vUv;
void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 d = normalize(vec3(ndc.x * tanHalf * aspect, ndc.y * tanHalf, -1.0));
  float cp = cos(pitch), sp = sin(pitch);
  d = vec3(d.x, d.y * cp - d.z * sp, d.y * sp + d.z * cp);
  float cy = cos(yaw), sy = sin(yaw);
  d = vec3(d.x * cy + d.z * sy, d.y, -d.x * sy + d.z * cy);
  float h = atan(-d.x, -d.z);
  float u = fract(-h / (2.0 * PI) + 0.5);
  float v = asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5;
  gl_FragColor = texture2D(map, vec2(u, v));
}
`;function S(r,a,s){let c=new d({canvas:r,antialias:!1});c.setPixelRatio(Math.min(window.devicePixelRatio||1,s));let u=new o(a);u.wrapS=i,u.generateMipmaps=!1,u.minFilter=p,u.needsUpdate=!0;let m=new n({vertexShader:g,fragmentShader:x,uniforms:{map:{value:u},yaw:{value:0},pitch:{value:0},tanHalf:{value:Math.tan(70*Math.PI/360)},aspect:{value:1}},depthTest:!1,depthWrite:!1}),h=new f(new l(2,2),m),_=new t;_.add(h);let v=new e(-1,1,1,-1,0,1),y=()=>c.render(_,v);return{setView(e,t,n){let r=m.uniforms;r.yaw.value=e,r.pitch.value=t,r.tanHalf.value=Math.tan(n*Math.PI/360),y()},resize(e,t){c.setSize(e,t,!1),m.uniforms.aspect.value=e/Math.max(1,t),y()},dispose(){u.dispose(),m.dispose(),h.geometry.dispose(),c.dispose(),c.forceContextLoss()}}}export{v as n,S as r,b as t};