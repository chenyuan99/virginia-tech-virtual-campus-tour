/* East, forward, height in local campus coordinates. The mesh contains baked
   daylight colors. A second projection places soft shadows on the ground. */
const World = (() => {
  const cl = (n, l, h) => Math.max(l, Math.min(h, n));
  async function read(url, kind = "bytes") {
    const file = window.files?.[url];
    const res = await fetch(file || url);
    if (!res.ok) throw Error(url);
    if (kind === "json") return res.json();
    return new Response(
      res.body.pipeThrough(new DecompressionStream("gzip")),
    ).arrayBuffer();
  }
  function projection(view, w, h) {
    const { x, y, z, yaw, pitch } = view,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      u = Math.sin(pitch),
      v = Math.cos(pitch);
    const f = Math.max((0.98 * h) / w, Math.min(1.42, (1.15 * w) / h)),
      aspect = w / h;
    return { x, y, z, c, s, u, v, f, aspect };
  }
  function visible(b, p) {
    if (b.k === 1 || b.k === 2 || b.k === 4) return true;
    if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 > (510 + b.r) ** 2) return false;
    const x = b.x - p.x,
      y = b.y - p.y,
      z = b.z - p.z,
      d = x * p.s + y * p.c,
      t = d * p.v + z * p.u;
    return (
      t + b.r > 0 &&
      Math.abs(x * p.c - y * p.s) * p.f < t + b.r * 2 &&
      Math.abs(z * p.v - d * p.u) * p.f * p.aspect < t + b.r * 3.8
    );
  }
  function detail(b, p) {
    if (b.k !== 0 && b.k !== 3) return b.count;
    const dist = (b.x - p.x) ** 2 + (b.y - p.y) ** 2;
    return dist > 168 ** 2 ? b.far : dist > 84 ** 2 ? b.mid : b.count;
  }
  function software(canvas, asm, base, mesh, bins, lights) {
    const ctx = canvas.getContext("2d"),
      buf = (mesh.byteOffset + mesh.byteLength + 15) & ~15;
    const map = buf,
      guestBase = map + lights.field.length;
    const frameBase = guestBase + Walkers.capacity;
    new Uint8Array(asm.memory.buffer, map, lights.field.length).set(
      lights.field,
    );
    let img;
    return (view, light, changed, guests) => {
      const buf = frameBase;
      const w = canvas.width,
        h = canvas.height,
        p = projection(view, w, h);
      if (!img || img.width !== w || img.height !== h) {
        const size = buf + w * h * 8;
        if (size > asm.memory.buffer.byteLength)
          asm.memory.grow(
            Math.ceil((size - asm.memory.buffer.byteLength) / 65536),
          );
        img = new ImageData(
          new Uint8ClampedArray(asm.memory.buffer, buf, w * h * 4),
          w,
          h,
        );
      }
      asm.lighting(light.night, light.amber, light.on, map);
      asm.frame(w, h, buf, p.x, p.y, p.z, p.c, p.s, p.u, p.v, p.f);
      for (const b of bins)
        if (visible(b, p)) asm.draw(base + 10 * b.start, detail(b, p), b.k);
      if (guests?.length) {
        new Uint8Array(asm.memory.buffer, guestBase, guests.length).set(guests);
        asm.draw(guestBase, guests.length / 10, 3);
      }
      ctx.putImageData(img, 0, 0);
      if (light.on > 0.01) {
        const depths = new Float32Array(
          asm.memory.buffer,
          buf + w * h * 4,
          w * h,
        );
        ctx.globalCompositeOperation = "lighter";
        for (const [x, y, z] of lights.lamps) {
          const d = (x - p.x) * p.s + (y - p.y) * p.c,
            t = d * p.v + (z - p.z) * p.u;
          if (t < 0.6 || t > 220) continue;
          const factor = (0.5 * w * p.f) / t;
          const i = Math.round(
            w / 2 + ((x - p.x) * p.c - (y - p.y) * p.s) * factor,
          );
          const j = Math.round(h / 2 + (d * p.u - (z - p.z) * p.v) * factor);
          if (
            i < 0 ||
            i >= w ||
            j < 0 ||
            j >= h ||
            depths[j * w + i] > 1 / (t - 0.58)
          )
            continue;
          const r = cl(2.4 * factor, 6, 120);
          const glow = ctx.createRadialGradient(i, j, 0, i, j, r);
          glow.addColorStop(0, "rgba(255,190,85," + 0.86 * light.on + ")");
          glow.addColorStop(0.28, "rgba(255,142,40," + 0.31 * light.on + ")");
          glow.addColorStop(1, "rgba(245,108,25,0)");
          ctx.fillStyle = glow;
          ctx.fillRect(i - r, j - r, r * 2, r * 2);
        }
        ctx.globalCompositeOperation = "source-over";
      }
    };
  }
  function gpu(canvas, gl, mesh, bins, shadow, south, lights, surface) {
    const program = gl.createProgram();
    function shader(type, code) {
      const obj = gl.createShader(type);
      gl.shaderSource(obj, code);
      gl.compileShader(obj);
      if (!gl.getShaderParameter(obj, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(obj));
      gl.attachShader(program, obj);
    }
    shader(
      gl.VERTEX_SHADER,
      `precision highp float;
 attribute vec3 pos; attribute vec3 tint; attribute float emit;attribute float snowCode;
 uniform vec3 eye;uniform vec4 rot;uniform vec2 focal;uniform float layer;
 varying vec3 color;varying vec3 point;varying float depth;varying float power;varying float cover;
 void main(){
   point=pos*.015625;
   if(layer==2.)point=pos*vec3(.133,.133,.0625);
   if(layer>2.5)point.xy=pos.xy*.03125-vec2(0.,200.);
   vec3 q=point-eye;
   float d=dot(q.xy,rot.yx);
   float t=d*rot.w+q.z*rot.z;
   gl_Position=vec4((q.x*rot.x-q.y*rot.y)*focal.x,(q.z*rot.w-d*rot.z)*focal.y,1.00013*t-.18,t);
   depth=t;color=tint;power=emit;cover=snowCode;
 }`,
    );
    shader(
      gl.FRAGMENT_SHADER,
      `precision highp float;
 varying vec3 color;varying vec3 point;varying float depth;varying float power;varying float cover;
 uniform sampler2D shade,pools,southShade;uniform vec3 timeLight,weatherLight,snowPack;uniform float leafLoss;uniform float layer;
 float hash(vec2 q){ vec3 p=fract(vec3(q.xyx)*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z); }
 // The same clumps persist during a thaw because the noise is anchored
 // in world coordinates. Darker hollows keep the last patches of snow.
 float clumps(vec2 p) {
   vec2 i=floor(p), f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
              mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
 }
 void main(){
  vec3 c=color;
  float blanket=0.;
  if (cover>.5) {
    bool canopy=cover>2.5;
    float amount=canopy?snowPack.y:cover<1.5?snowPack.x:snowPack.z;
    if(amount>0.){
      vec2 s=point.xy+point.z*vec2(.33,.21);
      // Broad wind-sculpted drifts break up the blanket even at full cover.
      float drift=clumps(vec2(s.x+.38*s.y,s.y)*vec2(.16,.41));
      float patchiness=drift*.54+clumps(s*.94)*.31+clumps(s*3.8)*.15;
      float threshold=clamp((patchiness-.5)*1.38+.5,.04,.96);
      float mask=smoothstep(threshold-.095,threshold+.095,amount*1.12-.06);
      float slope=canopy?cover/255.:1.;
      float crest=smoothstep(.19,.84,patchiness);
      vec3 snow=mix(vec3(.75,.84,.93),vec3(1.,.996,1.),crest);
      // Diffuse light bounced from the snow keeps it bright under cloud.
      snow+=vec3(.12,.085,.04)*weatherLight.x*(1.-timeLight.x);
      blanket=mask*slope;
      c=mix(c,snow,blanket);
    }
  }
  float night=timeLight.x,amber=timeLight.y,lit=timeLight.z;
  float overcast=weatherLight.x,mist=weatherLight.y,storm=weatherLight.z;
  float pool=0.;
  if(layer==1.||layer==4.){
    vec2 uvSouth=vec2(point.x+1024.,-point.y-210.)/vec2(1536.,1024.);
    vec2 shadows=texture2D(shade,vec2(.5+point.x/640.,.5-point.y/420.)).rg;
    if(layer==4.)shadows=point.y> -210.?vec2(0.):texture2D(southShade,uvSouth).rg;
    float sh=mix(shadows.r,shadows.g,leafLoss);
    c*=1.-sh*vec3(.48,.42,.26)*(1.-.91*night)*(1.-(.85-.36*blanket)*overcast);
    vec2 uv=layer==4.?vec2(uvSouth.x,(1008.+uvSouth.y*1024.)/2032.):vec2(.5+point.x/640.,(210.-point.y)*2.4/2032.);
    pool=texture2D(pools,uv).r;
    if(layer==4.&&point.y> -210.)pool=0.;
    float grit=(hash(floor(point.xy*24.))-.5)*.078+(hash(floor(point.xy*5.))-.5)*.042;
    c+=grit*(1.-.68*blanket)*(1.-smoothstep(12.,72.,depth));
  }else if((layer==0.||layer==3.) && c.r>c.b&&abs(c.r-c.g)<.115&&c.g>.25){
    vec2 uv=vec2(point.x+point.y,point.z)*vec2(1.05,2.2);
    uv.x+=.5*mod(floor(uv.y),2.);
    c+=.062*(hash(floor(uv))-.5)*(1.-smoothstep(38.,135.,depth));
  }
  // Preserve the value differences in the Blender palette under moonlight.
  vec3 dusk=c*vec3(1.1,.72,.54)+vec3(.06,.005,.028);
  vec3 moon=c*vec3(.19,.27,.46)+vec3(.019,.029,.087);
  c=mix(mix(c,dusk,amber),moon,night);
  c=mix(c,c*vec3(.73,.81,.89),overcast*(1.-night*.72))*(1.-storm*.22);
  c+=lit*pool*vec3(.63,.396,.134);
  if(power>250.){
    c=mix(c,vec3(1.,.995,.82),lit);
  }else if(power>=169.){
    float warmth=(power-170.)/72.;
    vec3 window=vec3(.99,.62+.261*warmth,.255+.34*warmth);
    c=mix(c,window,lit*(.57+.43*warmth));
  }else if(power>127.){
    // Keep colors visible under the sports floodlights and indoor fixtures.
    c=mix(c,color,lit*(.42+(power-128.)*.013));
  }else if(power>0.&&layer==3.){
    c+=lit*power*.0048*vec3(1.,.65,.29);
  }else if(power>0.){
    // Evaluate the uplights across the stone so large faces have no diagonal seams.
    float dx=(point.x+2.)/9.,dz=(point.z-7.)/6.;
    float wash=point.x>160. ? 26.+49.*exp(-dz*dz) :
      (31.+49.*exp(-dx*dx)+26.*pow(abs(cos((point.x+2.)*.41)),4.))*
      clamp(1.45-(point.y-143.)/20.,.1,1.)*(.72+.28*cos(point.z*.24));
    c+=lit*wash*.0048*vec3(1.,.65,.29);
  }
  float fog=layer==2.?mix(.35,1.,mist):1.-exp(-(.0000036+.00008*mist*mist)*depth*depth);
  vec3 air=mix(mix(vec3(.98,.859,.706),vec3(.995,.51,.32),amber),vec3(.101,.144,.284),night);
  vec3 haze=mix(mix(vec3(.84,.86,.87),vec3(.51,.57,.64),storm),vec3(.2,.24,.33),night);
  gl_FragColor=vec4(mix(c,mix(air,haze,overcast),min(.78+.21*mist,fog)),1.);
 }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const u = (k) => gl.getUniformLocation(program, k),
      timeLight = u("timeLight"),
      weatherLight = u("weatherLight"),
      snowPack = u("snowPack"),
      leafLoss = u("leafLoss"),
      eye = u("eye"),
      rot = u("rot"),
      focal = u("focal"),
      kind = u("layer");
    const geometry = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.byteLength, gl.DYNAMIC_DRAW);
    // Store the static surface byte separately from the seasonal colors.
    const snowBuffer = gl.createBuffer();
    const codes = new Uint8Array(surface.length * 3);
    for (let i = 0, j = 0; i < surface.length; i++, j += 3)
      codes[j] = codes[j + 1] = codes[j + 2] = surface[i];
    gl.bindBuffer(gl.ARRAY_BUFFER, snowBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, codes, gl.STATIC_DRAW);
    const snowCode = gl.getAttribLocation(program, "snowCode");
    const guestBuffer = gl.createBuffer();
    function meshAttributes(buffer = geometry) {
      if (buffer === geometry) {
        gl.bindBuffer(gl.ARRAY_BUFFER, snowBuffer);
        gl.enableVertexAttribArray(snowCode);
        gl.vertexAttribPointer(snowCode, 1, gl.UNSIGNED_BYTE, false, 1, 0);
      } else {
        gl.disableVertexAttribArray(snowCode);
        gl.vertexAttrib1f(snowCode, 0);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (const [key, offset, fmt, norm] of [
        ["pos", 0, gl.SHORT, false],
        ["tint", 6, gl.UNSIGNED_BYTE, true],
        ["emit", 9, gl.UNSIGNED_BYTE, false],
      ]) {
        const loc = gl.getAttribLocation(program, key);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(
          loc,
          key === "emit" ? 1 : 3,
          fmt,
          norm,
          10,
          offset,
        );
      }
    }
    meshAttributes();
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shadow);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.LUMINANCE,
      lights.width,
      lights.height,
      0,
      gl.LUMINANCE,
      gl.UNSIGNED_BYTE,
      lights.field,
    );
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform1i(u("pools"), 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, south);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform1i(u("southShade"), 2);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);
    const sprites = gl.createProgram();
    function attach(type, code) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(sprites, shader);
    }
    attach(
      gl.VERTEX_SHADER,
      `precision highp float;
 attribute vec3 bulb;uniform vec3 origin,ratio;uniform vec4 basis;
 varying float strength;
 void main(){
   vec3 q=bulb-origin;
   float d=dot(q.xy,basis.yx),t=d*basis.w+q.z*basis.z;
   float front=max(.11,t-.79);
   gl_Position=vec4((q.x*basis.x-q.y*basis.y)*ratio.x,(q.z*basis.w-d*basis.z)*ratio.y,(1.00013-.18/front)*t,t);
   gl_PointSize=clamp(2.65*ratio.z/max(.5,t),11.,275.);
   strength=smoothstep(.2,1.25,t)*(1.-smoothstep(85.,250.,t));
 }`,
    );
    attach(
      gl.FRAGMENT_SHADER,
      `precision mediump float;
 varying float strength; uniform float glow;
 void main(){
    float d=length(gl_PointCoord-.5)*2.;
    float power=exp(-d*d*5.)*.28+exp(-d*d*38.)*.67;
    gl_FragColor=vec4(vec3(1.,.555,.15)*strength*glow*power,0.);
 }`,
    );
    gl.linkProgram(sprites);
    if (!gl.getProgramParameter(sprites, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(sprites));
    const loc = gl.getAttribLocation(sprites, "bulb"),
      bulbs = gl.createBuffer();
    const [origin, ratio, basis, glow] = [
      "origin",
      "ratio",
      "basis",
      "glow",
    ].map((n) => gl.getUniformLocation(sprites, n));
    gl.bindBuffer(gl.ARRAY_BUFFER, bulbs);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array(lights.lamps.flat()),
      gl.STATIC_DRAW,
    );
    return (view, light, changed, guests) => {
      if (changed) {
        gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh);
        gl.uniform1f(leafLoss, light.season.leafLoss);
      }
      const { width: w, height: h } = canvas,
        p = projection(view, w, h);
      gl.uniform3f(
        snowPack,
        light.snow.ground,
        light.snow.trees,
        light.snow.roofs,
      );
      gl.uniform3f(weatherLight, light.overcast, light.mist, light.storm);
      gl.uniform3f(timeLight, light.night, light.amber, light.on);
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(eye, p.x, p.y, p.z);
      gl.uniform4f(rot, p.c, p.s, p.u, p.v);
      gl.uniform2f(focal, p.f, p.f * p.aspect);
      let k = -1;
      for (const b of bins)
        if (visible(b, p)) {
          if (k !== b.k) {
            k = b.k;
            gl.uniform1f(kind, k);
            gl.depthFunc(k === 1 || k === 4 ? gl.ALWAYS : gl.LEQUAL);
          }
          gl.drawArrays(gl.TRIANGLES, b.start, detail(b, p));
        }
      if (guests?.length) {
        gl.depthFunc(gl.LEQUAL);
        gl.uniform1f(kind, 3);
        gl.bindBuffer(gl.ARRAY_BUFFER, guestBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, guests, gl.STREAM_DRAW);
        meshAttributes(guestBuffer);
        gl.drawArrays(gl.TRIANGLES, 0, guests.length / 10);
        meshAttributes();
      }
      if (light.on > 0.01) {
        gl.useProgram(sprites);
        gl.uniform3f(origin, p.x, p.y, p.z);
        gl.uniform4f(basis, p.c, p.s, p.u, p.v);
        gl.uniform3f(ratio, p.f, p.f * p.aspect, p.f * w);
        gl.uniform1f(glow, light.on);
        gl.bindBuffer(gl.ARRAY_BUFFER, bulbs);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 12, 0);
        gl.depthMask(false);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.drawArrays(gl.POINTS, 0, lights.lamps.length);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        gl.disableVertexAttribArray(loc);
        gl.useProgram(program);
        meshAttributes();
      }
    };
  }
  async function load(canvas) {
    const img = new Image();
    img.src = window.files?.["shade.png"] || "shade.png";
    const south = new Image();
    south.src = window.files?.["south.png"] || "south.png";
    const [buffer, walls, raw, metadata, snowData] = await Promise.all([
      read("campus.bin"),
      read("walls.json", "json"),
      read("lights.bin"),
      read("seasons.bin"),
      read("snow.bin"),
      img.decode(),
      south.decode(),
    ]);
    const length = new DataView(buffer).getUint32(0, true),
      entries = JSON.parse(
        new TextDecoder().decode(new Uint8Array(buffer, 4, length)),
      );
    const bins = [];
    let first = 0;
    for (const [n, x, y, z, r, k, far = n, mid = n] of entries) {
      bins.push({
        x,
        y,
        z,
        r,
        k,
        start: first,
        count: n * 3,
        mid: mid * 3,
        far: far * 3,
      });
      first += n * 3;
    }
    const packed = new Uint8Array(buffer, 4 + length);
    if (first * 7 !== packed.length) throw Error("Incomplete campus data");
    const mod = await WebAssembly.instantiate(
      await (
        await fetch(window.files?.["raster.wasm"] || "raster.wasm")
      ).arrayBuffer(),
      {
        env: {
          abort() {
            throw Error("WebAssembly error");
          },
        },
      },
    );
    const asm = mod.instance.exports,
      base = 65536,
      src = base + first * 10;
    asm.memory.grow(Math.ceil((src + packed.length) / 65536));
    new Uint8Array(asm.memory.buffer, src, packed.length).set(packed);
    asm.expand(src, base, first / 3);
    const mesh = new Uint8Array(asm.memory.buffer, base, first * 10);
    const head = new DataView(raw).getUint32(0, true),
      lights = JSON.parse(
        new TextDecoder().decode(new Uint8Array(raw, 4, head)),
      );
    const emit = new Uint8Array(raw, 4 + head, first / 3);
    lights.field = new Uint8Array(raw, 4 + head + emit.length);
    if (lights.field.length !== lights.width * lights.height)
      throw Error("Invalid lighting map");
    for (let i = 0, j = 9; i < emit.length; i++, j += 30)
      mesh[j] = mesh[j + 10] = mesh[j + 20] = emit[i];
    const gl = location.search.includes("software=1")
      ? null
      : canvas.getContext("webgl", {
          alpha: true,
          antialias: true,
          preserveDrawingBuffer: true,
        });
    const surface = new Uint8Array(snowData);
    if (surface.length !== first / 3)
      throw Error("Snow data does not match campus geometry");
    const render = gl
      ? gpu(canvas, gl, mesh, bins, img, south, lights, surface)
      : software(canvas, asm, base, mesh, bins, lights);
    const tags = new Uint8Array(metadata);
    let seasonKey;
    function draw(view, light, visitors) {
      const key = gl
        ? light.season.key
        : [
            light.season.key,
            ...[light.snow.ground, light.snow.trees, light.snow.roofs].map(
              (v) => Math.round(v * 50),
            ),
          ].join("/");
      const changed = seasonKey !== key;
      if (changed) {
        // The WASM framebuffer can grow and invalidate previous memory views.
        Seasons.paint(
          new Uint8Array(asm.memory.buffer, base, first * 10),
          packed,
          tags,
          light.season,
          gl ? null : surface,
          light.snow,
        );
        seasonKey = key;
      }
      const guests = visitors?.length ? Walkers.mesh(visitors, view, floor) : null;
      render(view, light, changed, guests);
    }
    // Register colliders in spatial buckets, keeping movement work local.
    const buckets = new Map();
    function register(lo, hi, fn) {
      for (let i = Math.floor(lo[0] / 12); i <= Math.floor(hi[0] / 12); i++)
        for (let j = Math.floor(lo[1] / 12); j <= Math.floor(hi[1] / 12); j++) {
          const key = i * 256 + j;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(fn);
        }
    }
    for (const [x, y, r] of walls.trunks)
      register(
        [x - r, y - r],
        [x + r, y + r],
        (a, b) => (x - a) ** 2 + (y - b) ** 2 < r * r,
      );
    for (const poly of walls.polys) {
      const X = poly.map((p) => p[0]),
        Y = poly.map((p) => p[1]);
      register(
        [Math.min(...X), Math.min(...Y)],
        [Math.max(...X), Math.max(...Y)],
        (x, y) => {
          let hit = false;
          for (let i = 1, j = 0; i < X.length; j = i++)
            if (
              Y[i] > y != Y[j] > y &&
              x < ((X[j] - X[i]) * (y - Y[i])) / (Y[j] - Y[i]) + X[i]
            )
              hit = !hit;
          return hit;
        },
      );
    }
    function floor(x, y) {
      if (Math.abs(x + 166) < 11.6 && y <= -293 && y >= -335) return 5.23;
      if (Math.abs(x + 166) < 8 && y < -279 && y > -293)
        return 0.17 + (-279 - y) * 0.361;
      if (Math.abs(x + 2) < 8.3 && y > 131.16 && y < 145)
        return cl((y - 131) * 0.244, 0.2, 2.85);
      if (x >= 177.6 && x <= 188.55 && Math.abs(y + 1) < 8 + (x - 177.6) * 0.43)
        return 0.2 + (x - 177.6) * 0.44;
      if (x >= 188.4 && x < 216.4 && Math.abs(y + 1) < 13.4) return 5.2;
      return 0.17;
    }
    function can(x, y, last) {
      if (
        x > 311 ||
        x < (y > -211 ? -311 : -965) ||
        y > 201 ||
        y < -1074 ||
        Math.abs(floor(x, y) - last) > 0.65
      )
        return false;
      return !buckets
        .get(Math.floor(x / 12) * 256 + Math.floor(y / 12))
        ?.some((f) => f(x, y));
    }
    return { floor, can, draw, projection, gl: !!gl };
  }
  return { load };
})();
