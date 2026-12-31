const shared = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 res;
uniform vec3 eye, forward, rightV, upV, accent;
uniform float lens, time, density, detail, blend, spread;
uniform bool panorama, flip, cloud, sky;
const float PI=3.141592654;
`
const skyV =
  shared +
  `
out vec2 uv;
void main(){
 uv=vec2((gl_VertexID<<1)&2, gl_VertexID&2);
 gl_Position=vec4(2.*uv-1.,0.,1.);
}`
const skyF =
  shared +
  `
in vec2 uv;
out vec4 col;
uniform sampler2D env;
void main(){
 vec2 d=(uv-.5)*res/lens;
 vec3 dir=normalize(forward+rightV*d.x+upV*d.y);
 if(panorama){
  vec2 p=(uv-.5)*vec2(2.,1.)*PI;
  dir=(forward*cos(p.x)+rightV*sin(p.x))*cos(p.y)+upV*sin(p.y);
 }
 vec2 lonlat=vec2(.5+atan(dir.x,dir.y)/(2.*PI),.5-asin(clamp(dir.z,-1.,1.))/PI);
 vec3 base=vec3(.017,.021,.028)+vec3(.014,.016,.021)*exp(-4.*dot(uv-.5,uv-.5));
 col=vec4(sky?mix(base,texture(env,lonlat).rgb,blend):base,1.);
}`
const finishF =
  shared +
  `
uniform highp sampler2D rendered;
out vec4 col;
void main(){
 vec3 x=clamp(texelFetch(rendered,ivec2(gl_FragCoord.xy),0).rgb,0.,1.);
 x+=.045*sin(6.*(x-.43))-.014;
 col=vec4(x.r*1.051,x.g,x.b*.962+.012,1.);
}`
const splatV =
  shared +
  `
uniform highp sampler2D positions,birth,route;
uniform int buildMode,particleStep;
uniform float markerSize,cloudZoom,anchor,brightness;
uniform bool radial;
uniform highp usampler2D attributes;
uniform highp usampler2D shRed,shGreen,shBlue;
uniform highp sampler2D geometry;
uniform bool studio,lit;
float evaluate(highp usampler2D coefficients,ivec2 at,mat4 weights){
 ivec2 uv=ivec2(2*at.x,at.y);
 uvec4 a=texelFetch(coefficients,uv,0),b=texelFetch(coefficients,uv+ivec2(1,0),0);
 return dot(weights[0],vec4(unpackHalf2x16(a.x),unpackHalf2x16(a.y)))
       +dot(weights[1],vec4(unpackHalf2x16(a.z),unpackHalf2x16(a.w)))
       +dot(weights[2],vec4(unpackHalf2x16(b.x),unpackHalf2x16(b.y)))
       +dot(weights[3],vec4(unpackHalf2x16(b.z),unpackHalf2x16(b.w)));
}
vec3 shade(vec3 delta,ivec2 at){
 // Evaluate real SH in the PLY's original coordinate frame, from eye to splat.
 vec3 d=normalize(flip?vec3(delta.x,-delta.z,delta.y):delta);
 float x=d.x,y=d.y,z=d.z;
 mat4 basisSH=mat4(.2820948,-.48860251*y,.48860251*z,-.48860251*x,
  1.09254843*x*y,-1.09254843*y*z,.315391565*(2.*z*z-x*x-y*y),-1.09254843*x*z,
  .546274215*(x*x-y*y),-.59004359*y*(3.*x*x-y*y),2.89061144*x*y*z,-.4570458*y*(4.*z*z-x*x-y*y),
  .37317633*z*(2.*z*z-3.*x*x-3.*y*y),-.4570458*x*(4.*z*z-x*x-y*y),1.44530572*z*(x*x-y*y),-.59004359*x*(x*x-3.*y*y));
 return max(vec3(0.),.5+vec3(evaluate(shRed,at,basisSH),evaluate(shGreen,at,basisSH),evaluate(shBlue,at,basisSH)));
}
layout(location=0) in uint id;
out vec4 ink;
out vec2 st;
vec3 rot(vec3 v, vec4 q){return v+2.*cross(q.yzw,cross(q.yzw,v)+q.x*v);}
vec3 basis(vec3 a){
 if(flip)a=vec3(a.x,a.z,-a.y);
 return vec3(dot(a,rightV),dot(a,upV),dot(a,forward));
}
vec4 unorm(uint v){return vec4(uvec4(v,v>>8,v>>16,v>>24)&255u)/255.;}
float hash(uint k){k^=k>>16;k*=0x7feb352du;k^=k>>15;k*=0x846ca68bu;k^=k>>16;return float(k)*2.3283064e-10;}
void main(){
 gl_Position=vec4(0.,0.,2.,1.);ink=vec4(0.);st=vec2(0.);gl_PointSize=1.;
 uint key=cloud?uint(gl_VertexID*particleStep):id;
 ivec2 at=ivec2(int(key&4095u),int(key>>12));
 float rnd=hash(key+5u);
 float born=cloud?texelFetch(birth,at,0).r:0.;
 float age=time-born;
 if(cloud&&(age<(buildMode==0?-.012:0.)||rnd>density))return;
 vec3 world=texelFetch(positions,at,0).xyz;
 float flying=0.;
 if(cloud&&buildMode==2&&age<.115){
  float sampleAt=clamp(born,0.,1.)*240.;
  int j=int(sampleAt);
  vec4 origin=mix(texelFetch(route,ivec2(j,0),0),texelFetch(route,ivec2(j+1,0),0),fract(sampleAt));
  vec3 local=world-origin.xyz;
  float rangeToPoint=max(.0001,length(local));
  float depth=max(.001,dot(origin.xyz-eye,forward));
  float face=markerSize*min(origin.w,depth*.5625*res.y/lens*.154);
  float distanceFactor=clamp(rangeToPoint/max(.0001,origin.w*4.),.2,1.);
  float lifetime=(.029+.078*hash(key+17u))*sqrt(distanceFactor);
  float travel=clamp(age/lifetime,0.,1.);
  float progress=travel*(2.-travel);
  if(radial){
   // A full angular field. Every scene center defines its own world-space ray.
   world=origin.xyz+local*progress;
  }else{
   vec3 dir=normalize(mix(texelFetch(route,ivec2(j,1),0).xyz,texelFetch(route,ivec2(j+1,1),0).xyz,fract(sampleAt)));
   vec3 side=normalize(cross(vec3(0,0,-1),dir)),top=cross(side,dir);
   float zAlong=dot(local,dir);
   vec2 extent=vec2(.67,.38);
   vec2 projected=vec2(dot(local,side),dot(local,top))/extent;
   float outer=max(abs(projected.x),abs(projected.y));
   // Intersect the scene ray with the wireframe face, then continue on that
   // ray. Peripheral targets bend only after clearing the front of the cone.
   float denom=max(.00001,max(zAlong,outer));
   vec2 aperture=projected/denom;
   if(outer>zAlong)aperture*=.55+.44*hash(key+31u);
   vec3 ray=dir+side*aperture.x*extent.x+top*aperture.y*extent.y;
   float reach=max(zAlong,face*1.5);
   float along=mix(face,reach,progress);
   vec3 residual=local-ray*reach;
   world=origin.xyz+ray*along+residual*smoothstep(.24,1.,progress);
  }
  flying=1.-smoothstep(.42,1.,travel);
 }
 vec3 delta=world-eye;
 vec3 p=vec3(dot(delta,rightV),dot(delta,upV),dot(delta,forward));
 float z=panorama?length(p):p.z;
 if(z<(studio&&!cloud?.09:.032))return;
 vec2 pos;
 vec3 jx,jy;
 if(panorama){
  float h=max(.001,length(p.xz)),k=res.x/(2.*PI);
  pos=k*vec2(atan(p.x,p.z),asin(clamp(p.y/z,-1.,1.)));
  jx=k*vec3(p.z,0.,-p.x)/(h*h);
  jy=k*vec3(-p.x*p.y/h,h,-p.y*p.z/h)/(z*z);
 }else{
  pos=lens*p.xy/z;
  if(cloud)pos=pos*cloudZoom+vec2(0.,(.5-anchor)*res.y*(1.-cloudZoom));
  if(any(greaterThan(abs(pos),.62*res+30.)))return;
  jx=lens/z*vec3(1.,0.,-p.x/z);
  jy=lens/z*vec3(0.,1.,-p.y/z);
 }
 uvec4 a=texelFetch(attributes,at,0);
 vec4 rgb=unorm(a.x);
 if(rgb.a<.013&&!studio)return;
 if(cloud){
  float edge=1.-smoothstep(.002,.061,abs(age-.012));
  float pulse=1.-smoothstep(0.,.011,abs(age-.012));
  if(buildMode!=0){edge=0.;pulse=0.;}
  float power=hash(key+11u);
  float radius=clamp(spread*res.y*.5625/700.*(1.1+power+.96*edge+flying*.7),1.1,6.);
  float cut=buildMode==0?smoothstep(-.011,.009,age):smoothstep(0.,buildMode==1?.009:.004,age);
  if(buildMode==2)cut*=1.-flying*.67;
  if(rgb.a<.065)return;
  gl_PointSize=radius;
  gl_Position=vec4(pos*2./res,0.,1.);
  vec3 base=mix(rgb.rgb*(1.21+.58*power),accent*(1.+.3*edge)+pulse*.38,edge*.95);
  if(buildMode==2)base=rgb.rgb*(1.21+.58*power);
  ink=vec4(base*brightness,cut*min(.91,rgb.a*2.6)*(.74+.26*power)*(1.-blend));
  return;
 }
 vec3 scl=exp(unorm(a.y).xyz*(255./12.)-16.)*detail;
 vec4 q=normalize(unorm(a.z)*255.-128.);
 if(studio){
  vec4 params=texelFetch(geometry,at,0);
  if(params.w<.003)return;
  rgb.a=params.w;
  if(lit)rgb.rgb=shade(delta,at);
  scl=exp(params.xyz)*detail;
  q=normalize(vec4(unpackSnorm2x16(a.y),unpackSnorm2x16(a.z)));
 }
 mat3 T=mat3(basis(rot(vec3(scl.x,0,0),q)),basis(rot(vec3(0,scl.y,0),q)),basis(rot(vec3(0,0,scl.z),q)));
 vec3 x=jx*T,y=jy*T;
 float xx=dot(x,x)+.30, yy=dot(y,y)+.30, xy=dot(x,y);
 float mid=.5*(xx+yy),gap=length(vec2((xx-yy)*.5,xy));
 vec2 ax=abs(xy)>.00001?normalize(vec2(xy,mid+gap-xx)):(xx>yy?vec2(1,0):vec2(0,1));
 vec2 sz=min(vec2(max(res.x,res.y)*.64),sqrt(max(vec2(.30),vec2(mid+gap,mid-gap))));
 st=vec2((gl_VertexID&1)==0?-1.:1.,(gl_VertexID&2)==0?-1.:1.)*(studio?sqrt(max(.01,2.*log(rgb.a*400.))):2.85);
 vec2 offset=st.x*sz.x*ax+st.y*sz.y*vec2(-ax.y,ax.x);
 gl_Position=vec4((pos+offset)*2./res,0.,1.);
 ink=vec4(rgb.rgb,min(.995,rgb.a*pow(detail,.43)));
}`
const splatF =
  shared +
  `
in vec2 st;
in vec4 ink;
out vec4 col;
void main(){
 float r=cloud?dot(gl_PointCoord-.5,gl_PointCoord-.5)*16.:dot(st,st);
 if(r>(cloud?4.:12.))discard;
 float alpha=ink.a*exp(-.5*r);
 if(alpha<.0025)discard;
 col=vec4(ink.rgb*alpha,alpha);
}`
export function renderer(call) {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  })
  if (!gl) throw Error('WebGL 2 is unavailable. Enable hardware acceleration in Chrome or Edge.')
  const program = (vs, fs) => {
    let p = gl.createProgram()
    for (let [kind, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      let s = gl.createShader(kind)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    return p
  }
  const sky = program(skyV, skyF),
    draw = program(splatV, splatF),
    finish = program(skyV, finishF)
  const fbo = gl.createFramebuffer(),
    floatColor =
      !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float')
  let frameSize = '',
    liveState = {},
    uploaded = null
  let tex = [],
    index = gl.createBuffer(),
    data,
    hasSky = false
  function texture(k, w, h, d, fmt, type, internal, linear = false) {
    gl.activeTexture(gl.TEXTURE0 + k)
    if (tex[k]) gl.deleteTexture(tex[k])
    tex[k] = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex[k])
    for (let f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, f, linear ? gl.LINEAR : gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    if (d?.byteLength > 67108864) {
      // Avoid a single near-gigabyte staging upload for each SH channel.
      gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h)
      const row = d.length / h
      for (let y = 0; y < h; y += 128) {
        const rows = Math.min(128, h - y)
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          y,
          w,
          rows,
          fmt,
          type,
          d.subarray(y * row, (y + rows) * row)
        )
      }
    } else gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, fmt, type, d)
  }
  function background(pic) {
    hasSky = !!pic
    texture(
      3,
      pic?.width || 1,
      pic?.height || 1,
      pic || new Uint8Array(4),
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      gl.RGBA8,
      true
    )
  }
  background(null)
  function model(meta) {
    const { coords, attrib, lighting, geometry, ...rest } = meta
    data = rest
    data.span = Math.max(0.01, ...data.bounds.map((b) => b[2] - b[0]))
    liveState = {}
    uploaded = null
    texture(0, 4096, coords.length / 16384, coords, gl.RGBA, gl.FLOAT, gl.RGBA32F)
    texture(1, 4096, attrib.length / 16384, attrib, gl.RGBA_INTEGER, gl.UNSIGNED_INT, gl.RGBA32UI)
    data.lit = lighting.length > 0
    for (let ch = 0; ch < 3; ch++) {
      let d = lighting[ch]
      texture(
        4 + ch,
        d ? 8192 : 1,
        d ? coords.length / 16384 : 1,
        d || new Uint32Array(4),
        gl.RGBA_INTEGER,
        gl.UNSIGNED_INT,
        gl.RGBA32UI
      )
    }
    texture(
      7,
      geometry ? 4096 : 1,
      geometry ? coords.length / 16384 : 1,
      geometry || new Uint16Array(4),
      gl.RGBA,
      gl.HALF_FLOAT,
      gl.RGBA16F
    )
    if (gl.getError() !== gl.NO_ERROR)
      throw Error('Could not allocate model textures. Try a smaller working set.')
  }
  function times(arr, plan) {
    texture(2, 4096, arr.length / 4096, arr, gl.RED, gl.FLOAT, gl.R32F)
    const route = new Float32Array(242 * 2 * 4)
    if (plan)
      for (let i = 0; i < 242; i++) {
        const cam = plan.cam(Math.min(1, i / 240))
        route.set(cam.c, 4 * i)
        route[i * 4 + 3] = plan.markerDepth
        route.set(cam.f, 4 * (242 + i))
      }
    texture(9, 242, 2, route, gl.RGBA, gl.FLOAT, gl.RGBA32F)
  }
  // Keep drawing at the current pose while the worker refreshes depth order.
  // Extra room around the moving view keeps newly entering points available.
  async function ordered(args, live) {
    if (!live) {
      if (!args.pano && args.budget === data.count) liveState = {}
      return (await call('sort', args)).order
    }
    const state = liveState
    const similar = (prev) =>
      prev &&
      prev.w === args.w &&
      prev.h === args.h &&
      prev.f.reduce((v, x, i) => v + x * args.f[i], 0) > 0.985 &&
      Math.abs(args.lens / prev.lens - 1) < 0.11 &&
      Math.hypot(...args.c.map((x, i) => x - prev.c[i])) < data.span * 0.06
    const launch = () => {
      const pose = { ...args, margin: 0.68 }
      state.pending = call('sort', pose)
        .then(
          ({ order }) => {
            state.pose = pose
            state.order = order
          },
          (e) => {
            state.error = e
          }
        )
        .finally(() => {
          state.pending = null
        })
    }
    if (state.error) throw state.error
    if (!state.pending) launch()
    if (!similar(state.pose)) {
      await state.pending
      if (!similar(state.pose) && !state.error) {
        launch()
        await state.pending
      }
    }
    if (state.error) throw state.error
    return state.order
  }
  async function render(ctx, rect, view, o) {
    let [x, y, w, h] = rect
    w = Math.round(w)
    h = Math.round(h)
    const { c, f, r, u } = view,
      lens = view.lens * w,
      pano = !!o.pano
    const useFull = o.blend > 0.001
    let order
    const budget = Math.min(data.count, o.budget)
    if (useFull) order = await ordered({ c, r, u, f, w, h, lens, pano, budget }, o.live)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    gl.viewport(0, 0, w, h)
    const set = (p, cloud) => {
      gl.useProgram(p)
      const loc = (k) => gl.getUniformLocation(p, k)
      gl.uniform2f(loc('res'), w, h)
      for (let [k, v] of Object.entries({ eye: c, forward: f, rightV: r, upV: u, accent: o.accent }))
        gl.uniform3fv(loc(k), v)
      for (let [k, v] of Object.entries({
        positions: 0,
        route: 9,
        radial: +!!o.sphere,
        buildMode: o.mode || 0,
        particleStep: Math.ceil(data.count / 4000000),
        attributes: 1,
        birth: 2,
        env: 3,
        shRed: 4,
        shGreen: 5,
        shBlue: 6,
        geometry: 7,
        lit: +data.lit,
        studio: +!!data.hq,
        panorama: +pano,
        sky: +hasSky,
        flip: +data.flip,
        cloud: +cloud,
      }))
        gl.uniform1i(loc(k), v)
      for (let [k, v] of Object.entries({
        lens,
        cloudZoom: o.zoom ?? 1,
        anchor: o.anchor ?? 0.5,
        brightness: o.brightness ?? 1,
        markerSize: o.markerSize ?? 1,
        time: o.time,
        spread: o.spread,
        density: o.density,
        blend: o.blend,
        detail: Math.min(4.4, (data.source / budget) ** 0.345) * (o.growth || 1),
      }))
        gl.uniform1f(loc(k), v)
    }
    // Composite into a linear precision target before the original reveal grade.
    if (useFull) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      const key = w + 'x' + h + '_' + data.hq
      if (key !== frameSize) {
        const fp = data.hq && floatColor
        texture(
          8,
          w,
          h,
          null,
          gl.RGBA,
          fp ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
          fp ? gl.RGBA16F : gl.RGBA8
        )
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex[8], 0)
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
          throw Error('Unsupported render target. Try a smaller resolution.')
        frameSize = key
      }
    }
    gl.disable(gl.BLEND)
    set(sky, false)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    if (useFull) {
      set(draw, false)
      gl.bindBuffer(gl.ARRAY_BUFFER, index)
      if (order !== uploaded) {
        gl.bufferData(gl.ARRAY_BUFFER, order, gl.DYNAMIC_DRAW)
        uploaded = order
      }
      gl.enableVertexAttribArray(0)
      gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 0, 0)
      gl.vertexAttribDivisor(0, 1)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, order.length)
      gl.disableVertexAttribArray(0)
    }
    if (o.blend < 0.999) {
      set(draw, true)
      gl.vertexAttribI4ui(0, 0, 0, 0, 0)
      gl.drawArrays(gl.POINTS, 0, Math.ceil(data.count / Math.ceil(data.count / 4000000)))
    }
    if (useFull) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.disable(gl.BLEND)
      gl.useProgram(finish)
      gl.uniform1i(gl.getUniformLocation(finish, 'rendered'), 8)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    if (gl.isContextLost()) throw Error('Graphics context lost. Reload with a smaller model budget.')
    ctx.drawImage(canvas, x, y, w, h)
  }
  return {
    model,
    background,
    times,
    render,
    get count() {
      return data?.count || 1
    },
  }
}
