// The light follows the cursor. He runs after it.
// He is drawn live in his own small box, so he can take real steps: a foot that lands stays where it
// landed until he lifts it again. Nothing runs while both are at rest.
// He is the same man on every page: leaving a page saves him mid-step, and the next one carries on from there.
(() => {
  const track = document.querySelector('.track'), canvas = track.querySelector('canvas'), glow = track.querySelector('.glow');
  const spark = document.querySelector('.spark'), aura = document.querySelector('.aura'), sky = document.querySelector('.sky canvas'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let BOX, UNIT, K;                                // his box in px (--him in style.css), px per unit of his body (he is 1.8 tall), and scale
  const size = () => { const was = UNIT; BOX = parseFloat(getComputedStyle(track).getPropertyValue('--him')) || 120; UNIT = BOX / 2.1; K = BOX / 120; return (was || UNIT) / UNIT; };
  size();
  const TOP = 6.6, PUSH = 8.6, BRAKE = 7.2;        // top speed, and how hard he speeds up and slows down
  const LEAD = 7, REACH = 34, NOTICE = 60;         // px at full size: he stops this short of the light, and sets off when it is this far
  const REST = .85, RUN = 1.85;                    // which way he faces: 0 is away from us, plus or minus is right or left
  const LEG = .8495, HIP = .9, TAU = Math.PI * 2, { sin, cos, abs, sign, min, max, sqrt, hypot, exp } = Math;
  const clamp = (n, a, b) => min(b, max(a, n)), lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, n) => { n = clamp((n - a) / (b - a), 0, 1); return n * n * (3 - 2 * n); };
  // a spring with no bounce, solved exactly, so it moves the same on any screen
  const spring = (s, k, v, to, w, dt) => { const d = s[k] - to, e = exp(-w * dt), q = (s[v] + w * d) * dt; s[k] = to + (d + q) * e; s[v] = (s[v] - w * q) * e; };

  // ------------------------------------------------------------------ how he looks
  const FRAG = `#version 300 es
precision highp float; out vec4 o;
uniform vec3 J[18], uLight; uniform vec2 uTail; uniform float uYaw, uOff, uRes; uniform int uAA;
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float cap(vec3 p,vec3 a,vec3 b,float r1,float r2){ vec3 pa=p-a,ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-mix(r1,r2,h); }
float ell(vec3 p,vec3 r){ float k0=length(p/r), k1=length(p/(r*r)); return k0*(k0-1.)/k1; }
// 0-3 leg L (hip knee ankle toe) 4-7 leg R, 8-10 arm L, 11-13 arm R, 14 pelvis 15 chest 16 neck 17 head
vec2 map(vec3 q){
  // trousers
  float d=1e3;
  for(int i=0;i<2;i++){ int k=i*4;
    d=min(d, smin(cap(q,J[k],J[k+1],.088,.060), cap(q,J[k+1],J[k+2]+vec3(0,.02,0),.060,.047), .04)); }
  // jacket: square shoulders, a narrow waist, and a short hem cut straight across
  vec3 ax=J[15]-J[14]; float L=length(ax); ax/=L; float h=dot(q-J[14],ax)/L;
  float hc=clamp(h,-.34,1.02); vec3 rd=q-J[14]-ax*hc*L; rd-=vec3(uTail.x,0,uTail.y)*smoothstep(.12,-.34,hc); rd.z*=1.42;
  float r=.150 - .020*exp(-pow((hc-.40)/.20,2.)) + .040*exp(-pow((hc-.88)/.24,2.)) + .026*smoothstep(.25,-.30,hc);
  float t=(length(rd)-r)*.72;
  t=smin(t, cap(q,J[8]+vec3(0,.018,0),J[11]+vec3(0,.018,0),.062,.062), .06);
  t=smin(t, cap(q,J[15]+ax*.02,J[16]-ax*.03,.10,.055), .07);
  t=max(t, (-.30-h)*L*.8);
  for(int i=0;i<2;i++){ int k=8+i*3;
    float s=smin(cap(q,J[k],J[k+1],.062,.050), cap(q,J[k+1],mix(J[k+1],J[k+2],.86),.050,.040), .03);
    t=smin(t,s,.035); }
  d=min(d,t);
  vec2 res=vec2(d,0.);
  // shoes
  float sh=min(cap(q,J[2],J[3],.044,.034), cap(q,J[6],J[7],.044,.034));
  if(sh<res.x) res=vec2(sh,1.);
  // shirt: a sliver of collar, a sliver of cuff
  float w=cap(q,J[16]-ax*.02,J[16]+ax*.048,.074,.063);
  for(int i=0;i<2;i++){ int k=8+i*3; w=min(w, cap(q,mix(J[k+1],J[k+2],.84),mix(J[k+1],J[k+2],.93),.038,.037)); }
  if(w<res.x) res=vec2(w,2.);
  // skin
  vec3 hd=q-J[17];
  float s=smin(cap(q,J[16],J[17],.050,.052), ell(hd,vec3(.078,.108,.094)), .03);
  s=min(s, min(length((hd-vec3(.082,-.012,-.005))*vec3(1.6,1.,1.))-.024, length((hd-vec3(-.082,-.012,-.005))*vec3(1.6,1.,1.))-.024));
  for(int i=0;i<2;i++){ int k=8+i*3; s=min(s, length((q-J[k+2])*vec3(1.15,.95,1.))-.040); }
  if(s<res.x) res=vec2(s,3.);
  // hair, short and neat
  float g=ell(hd-vec3(0,.022,-.012),vec3(.086,.104,.102));
  g=smin(g, ell(hd-vec3(.012,.088,.016),vec3(.076,.036,.090)), .06);
  g=smin(g, ell(hd-vec3(.030,.106,.040),vec3(.050,.018,.052)), .05);
  g+=.006*sin(hd.x*70.+hd.y*34.)*smoothstep(-.02,.09,hd.y);
  if(g<res.x) res=vec2(g,4.);
  return res;
}
vec3 loc(vec3 v){ float c=cos(uYaw), s=sin(uYaw); return vec3(c*v.x-s*v.z, v.y, s*v.x+c*v.z); }
vec3 nrm(vec3 q){ vec2 e=vec2(.003,0); float d=map(q).x; return normalize(vec3(map(q+e.xyy).x,map(q+e.yxy).x,map(q+e.yyx).x)-d); }
vec4 shade(vec2 p){
  vec3 ro=loc(vec3(p,-3.)), rd=loc(vec3(0,0,1)), q; float t=1.9, mat=-1.;
  for(int i=0;i<72;i++){ q=ro+rd*t; vec2 m=map(q); if(m.x<.0015){ mat=m.y; break; } t+=m.x*.8; if(t>4.1) break; }
  if(mat<0.) return vec4(0);
  vec3 n=nrm(q), v=-rd, l=loc(uLight), cool=loc(normalize(vec3(-.8*uLight.x,.7,.5)));
  vec3 b= mat<.5?vec3(.026,.034,.066): mat<1.5?vec3(.014): mat<2.5?vec3(.86,.82,.76): mat<3.5?vec3(.50,.27,.17): vec3(.050,.032,.028);
  if(mat<.5){ // the shirt in a V down to the button, a slim black tie, satin lapels, two vents at the back
    vec3 ax=J[15]-J[14]; float L=length(ax); ax/=L; vec3 c=q-J[14]; float h=dot(c,ax)/L, z=(c-ax*h*L).z, x=abs(c.x), V=.062*smoothstep(.42,1.02,h);
    if(z>.05&&h>.42&&h<1.25&&x<V+.022) b= x<min(.013,V)?vec3(.010): x<V?vec3(.86,.82,.76): vec3(.012,.014,.026);
    if(z<-.03&&h<-.02&&abs(x-.078)<.004) b*=.15; }
  float nl=max(dot(n,l),0.), fr=pow(1.-max(dot(n,v),0.),2.2), sh=1.;
  if(nl>0.) for(float s=.04;s<.6;s+=.07) sh=min(sh,clamp(map(q+n*.012+l*s).x/s*7.,0.,1.));
  vec3 gold=vec3(1.,.66,.24), col=b*.9+b*gold*nl*sh*1.9;
  col+=gold*pow(nl,1.6)*sh*(.30+3.2*fr)*(mat<.5?1.:mat<1.5?.6:mat<2.5?.4:.75);
  col+=vec3(.16,.22,.40)*fr*max(dot(n,cool),0.)*1.3;
  return vec4(pow(clamp(col,0.,1.),vec3(.86)),1);
}
void main(){
  vec4 c=vec4(0);
  for(int i=0;i<uAA;i++){
    vec2 j=uAA==1?vec2(.5):(vec2(i%3,i/3)+.5)/3.;
    c+=shade((( gl_FragCoord.xy-.5+j)/uRes-vec2(.5,.055))*2.1-vec2(uOff,0));
  }
  o=c/float(uAA);
}`;
  const VERT = `#version 300 es
void main(){ vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v*2.-1.,0,1); }`;
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  let U = null, res = 0;
  async function build() {
    U = null; if (!gl) return;
    const pr = gl.createProgram(), fast = gl.getExtension('KHR_parallel_shader_compile');
    for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(pr, x); }
    gl.linkProgram(pr);
    // let the graphics card get ready without holding up the page
    if (fast) while (!gl.isContextLost() && !gl.getProgramParameter(pr, fast.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 15));
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr); gl.bindVertexArray(gl.createVertexArray()); gl.clearColor(0, 0, 0, 0); res = 0;
    U = {}; for (const n of ['J', 'uTail', 'uLight', 'uYaw', 'uOff', 'uRes', 'uAA']) U[n] = gl.getUniformLocation(pr, n);
  }

  // ------------------------------------------------------------------ how he moves
  // The sprint is measured, not guessed: joint angles of the finalists in the men's 100 m at the 2017 World Championships
  // (Bissas et al., Leeds Beckett University for the IAAF, tables 10 to 14).
  // One leg from leaving the ground (0) to landing (1): where the ankle is from the hip, and how far the toes point down.
  // .36 is when the other foot lands: knees together, heel folded up. .64 is when it leaves: this thigh 66 degrees up.
  const SWING = [[0, -.47, -.685, 1.13], [.18, -.52, -.36, 1.65], [.36, -.27, -.27, 1.75], [.5, -.05, -.45, 1.1], [.64, .256, -.572, .4], [.84, .40, -.68, .02], [1, .26, -.79, .15]];
  function swing(u, k) { // a smooth line through those
    let i = 0; while (i < SWING.length - 2 && u > SWING[i + 1][0]) i++;
    const P = SWING, a = P[i], b = P[i + 1], h = b[0] - a[0], t = (u - a[0]) / h, m = j => j === 0 || j === P.length - 1 ? 0 : (P[j + 1][k] - P[j - 1][k]) / (P[j + 1][0] - P[j - 1][0]) * h;
    return a[k] * (1 + 2 * t) * (1 - t) * (1 - t) + b[k] * t * t * (3 - 2 * t) + m(i) * t * (1 - t) * (1 - t) - m(i + 1) * t * t * (1 - t);
  }
  // x: where he is, in body units from the left of the line. p: where he is in his stride. yaw: which way he faces.
  const him = { x: 0, v: 0, a: 0, yaw: REST, turn: 0, way: REST, veer: 0, side: 1, p: 0, pace: 0, run: 0, lean: 0, drive: 1, drop: 0, half: 0, room: 0, stepping: false };
  const feet = [-1, 1].map(s => ({ s, x: 0, y: .034, z: 0, tilt: 0, yaw: REST, up: false, u: 0, from: null }));
  const J = new Float32Array(54), tail = [0, 0];
  const put = (i, x, y, z) => { J[i * 3] = x; J[i * 3 + 1] = y; J[i * 3 + 2] = z; };

  // where a foot belongs under him: ball of the foot, seen from the front of the screen
  function under(f, yaw) { const w = lerp(.143, .075, min(1, him.pace * 2)) * f.s; return { x: cos(yaw) * w + sin(yaw) * .13, z: -sin(yaw) * w + cos(yaw) * .13 }; }
  function stand(x, side) { // standing still at x
    Object.assign(him, { x, v: 0, a: 0, yaw: REST * side, turn: 0, way: REST * side, veer: 0, side, pace: 0, run: 0, lean: 0, drive: 1, drop: 0, half: 0, room: 0, stepping: false });
    for (const f of feet) { const u = under(f, him.yaw); Object.assign(f, { x: x + u.x, y: .034, z: u.z, tilt: 0, yaw: him.yaw, up: false }); }
  }

  const lift = g => { g.up = true; g.u = 0; g.from = { x: g.x, z: g.z, tilt: g.tilt, yaw: g.yaw, hip: him.x, py: HIP - him.drop }; };
  function move(want, stop, dt) {
    const h = him, ease = r => 1 - exp(-r * dt);
    // speed: push off and brake without a jolt
    h.a += (clamp((want - h.v) * 13, -PUSH, PUSH) - h.a) * ease(26);
    h.v += h.a * dt; if (!want && abs(h.v) < .02) h.v = h.a = 0;
    h.x += h.v * dt;
    const sp = abs(h.v), pace = min(1, sp / TOP);
    h.pace += (pace - h.pace) * ease(14); h.run += (smooth(1.5, 3.6, sp) - h.run) * ease(14);
    // he turns through his back, and only once he has nearly stopped going the other way
    const full = h.side * lerp(REST, RUN, min(1, h.pace * 1.5)), free = h.v * h.side > -1.1;
    spring(h, 'yaw', 'turn', free ? full : h.yaw, 11, dt);
    spring(h, 'way', 'veer', free ? full : h.way, 20, dt); const face = h.way; // his feet lead the turn
    // he comes out low, like out of the blocks, and rises a little with every step
    h.drive += h.run > .5 && h.a * h.v > -1 ? -h.drive * ease(.75) : (1 - h.drive) * ease(4);
    h.lean += (h.pace * .10 + h.run * h.pace * (.30 + .24 * h.drive) + clamp(h.a * sign(h.yaw) * .017, -.15, .15) - h.lean) * ease(11);

    h.room += (clamp((stop - h.x) * sign(h.v), sp * sp / (2 * PUSH), 3) - h.room) * ease(16); // how far he can still go: no foot lands past it
    // steps: how many a second, and how much of each a foot spends on the ground
    const f = .8 + .16 * sp + .8 * (1 - min(1, sp / 1.2)), D = min(.64, lerp(.8, .69, h.run) * f / max(sp, .01));
    const off = feet.some(g => { const u = under(g, face); return g.up || hypot(g.x - h.x - u.x, g.z - u.z) > .045 || abs(g.yaw - face) > .12; });
    if (!h.stepping && (sp > .15 || off)) { // first step: the foot that is furthest from where it should be
      const d = feet.map(g => { const u = under(g, face); return hypot(g.x - h.x - u.x - h.v * .3, g.z - u.z); });
      h.stepping = true; h.p = d[0] > d[1] ? D : (D + .5) % 1;
    }
    if (h.stepping && !off && sp < .05) h.stepping = false;
    const was = h.p; if (h.stepping) h.p = (h.p + f * dt) % 1;
    feet.forEach((g, i) => {
      const q0 = (was + i * .5) % 1, q = (h.p + i * .5) % 1;
      if (h.stepping && !g.up && q >= D && q >= q0 && q < .9) lift(g);
      if (g.up) {
        const land = q < q0, left = land ? 0 : (1 - q) / f, u = under(g, face);
        g.u = land ? 1 : g.u + (1 - g.u) * min(1, f * dt / (1 - q0));
        const step = h.v * lerp(.43, .325 - .14 * h.drive, h.run) * D / f, go = h.v * left + step;
        const w = g.u, e = w * w * (3 - 2 * w), dir = sign(sin(face)), side = u.x - .13 * sin(face);
        // walking: the foot goes from where it was to where it will land
        const kick = w * Math.pow(1 - w, 2.3) * 7.57, wx = lerp(g.from.x, h.x + clamp(go, -h.room, h.room) + u.x, e), wy = .034 + kick * .05;
        const wt = lerp(g.from.tilt, 0, smooth(.15, .95, w)) + kick * .12;
        // sprinting: the leg folds, comes through and reaches, measured from the hip, joined to where it left and will land
        const t = swing(w, 3), hip = HIP - h.drop, t0 = .15 + g.from.tilt;
        const ox = (g.from.x - g.from.hip) * dir - .14 * cos(t0) - side * dir - SWING[0][1], oy = .034 + .14 * sin(t0) - g.from.py - SWING[0][2];
        const nx = clamp(step, -h.room, h.room) * dir + .13 * abs(sin(face)) - .14 * cos(.15) - SWING[6][1], ny = .055 - hip - SWING[6][2];
        const ax = swing(w, 1) + ox * (1 - e) + nx * e, ay = swing(w, 2) + oy * (1 - e) + ny * e;
        const tt = t + (t0 - SWING[0][3]) * (1 - e);
        g.x = lerp(wx, h.x + side + dir * (ax + .14 * cos(tt)), h.run); g.y = max(.034, lerp(wy, hip + ay - .14 * sin(tt), h.run));
        g.z = lerp(g.from.z, u.z, e); g.yaw = lerp(g.from.yaw, face, e); g.tilt = lerp(wt, tt - .15, h.run);
        if (land) { g.up = false; g.x = h.x + clamp(step, -h.room, h.room) + u.x; g.y = .034; g.tilt = 0; g.down = h.p; }
      } else { // on the ground: the heel comes up as he passes over it
        const back = (h.x - g.x) * sign(sin(g.yaw)) + .13 * abs(sin(g.yaw));
        g.tilt += (1.02 * smooth(.10, .52, back) - g.tilt) * ease(40);
      }
    });
    h.half += (sp * D / f * .5 - h.half) * ease(16);
    const low = .85 - sqrt(.7225 - h.half * h.half), beat = cos(2 * TAU * (h.p - D / 2));
    h.drop += (lerp(low * (.5 - .5 * beat), low * .55 + .025 + .02 * beat, h.run) - h.drop) * ease(45);
    // no leg is longer than it is: a foot left too far behind lifts now, one coming down too far out lands nearer
    for (const g of feet) {
      const t = .15 + g.tilt, hx = cos(h.yaw) * g.s * .088, hz = -sin(h.yaw) * g.s * .088;
      const x = g.x - h.x - sin(g.yaw) * .14 * cos(t) - hx, y = g.y + .14 * sin(t) - (HIP - h.drop), z = g.z - cos(g.yaw) * .14 * cos(t) - hz, d = hypot(x, y, z);
      if (d <= LEG) continue;
      if (!g.up && g.down !== h.p) { lift(g); h.stepping = true; }
      const k = 1 - sqrt(max(0, LEG * LEG - y * y)) / hypot(x, z); g.x -= x * k; g.z -= z * k;
    }
  }

  // his body, in his own directions (x: his right, z: the way he faces). The running shape is the one from first-morning.
  function pose() {
    const h = him, w = h.pace, ph = TAU * (h.p + lerp(.33, .46, h.run)), cy = cos(h.yaw), sy = sin(h.yaw), py = HIP - h.drop;
    for (let i = 0; i < 2; i++) {
      const g = feet[i], k = i * 4, dx = g.x - h.x, hx = g.s * .088, t = .15 + g.tilt, r = g.yaw - h.yaw;
      const toe = [cy * dx - sy * g.z, g.y, sy * dx + cy * g.z], fx = sin(r), fz = cos(r);
      const an = [toe[0] - fx * .14 * cos(t), g.y + .14 * sin(t), toe[2] - fz * .14 * cos(t)];
      // hip to ankle, with the knee in front
      let vx = an[0] - hx, vy = an[1] - py, vz = an[2], d = hypot(vx, vy, vz);
      const m = max(1, d / LEG), A = .43 * m, B = .42 * m, along = (A * A - B * B + d * d) / (2 * d), out = sqrt(max(0, A * A - along * along));
      let nx = fx * .5, nz = 1; const dot = (nx * vx + nz * vz) / (d * d), kx = nx - vx * dot, ky = -vy * dot, kz = nz - vz * dot, kl = hypot(kx, ky, kz);
      put(k, hx, py, 0); put(k + 1, hx + vx * along / d + kx / kl * out, py + vy * along / d + ky / kl * out, vz * along / d + kz / kl * out);
      put(k + 2, ...an); put(k + 3, ...toe);
    }
    tail[0] = w * .012 * sin(ph); tail[1] = -w * (.045 + .014 * sin(2 * ph)); // the hem moves a little as he runs
    const tw = w * .30 * sin(ph), cl = cos(h.lean), sl = sin(h.lean);
    put(14, 0, py + .03, 0); put(15, 0, py + .03 + .47 * cl, .47 * sl);
    put(16, 0, py + .03 + .575 * cl, .56 * sl); put(17, 0, py + .03 + .715 * cl, .65 * sl);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, f = ph + i * Math.PI, k = 8 + i * 3;
      const sx = s * .165 * cos(tw), sz = .47 * sl + s * .165 * sin(tw), sh = py + .515 * cl;
      // the arm swings from the shoulder against its own leg: closed in front, open as it drives down past the hip
      const n = -sin(f), a = w * (-.22 + lerp(.82, 1, h.run) * n) + (1 - w) * -.03, e = lerp(.16, 1.45 + .2 * n - .4 * (1 - n * n), w), b = a + e;
      const ex = sx + lerp(.075, .105, w) * s, ey = sh - .27 * cos(a), ez = sz + .27 * sin(a);
      put(k, sx, sh, sz); put(k + 1, ex, ey, ez); put(k + 2, ex + lerp(.012, -.035, w) * s, ey - .25 * cos(b), ez + .25 * sin(b));
    }
  }

  // ------------------------------------------------------------------ the light, and what it follows
  // It is placed in the window (on the cursor), in the page (by a link or a tap) or beside him, and is really part of
  // whichever it is, so scrolling can't shake it.
  const s = { x: 0, y: 0, vx: 0, vy: 0, in: 'page', grip: 0 };
  let at = null, link = null, aim = 0, chasing = false, on = false, last = 0, ready = false, away = 0, rim = 1, slow = 0, aa = 9, photo = false, keys = false, kept = false;

  function measure() {
    const r = track.getBoundingClientRect();
    return { x: r.left, y: r.bottom, w: r.width, lo: 24, hi: min(r.width - 24, document.documentElement.clientWidth - r.left - BOX / 2) };
  }
  const origin = (where, t) => where === 'him' ? [t.x, t.y] : where === 'page' ? [-scrollX, -scrollY] : [0, 0];
  function seat(where) {
    const home = where === 'him' ? track : document.body;
    if (spark.parentNode !== home) home.append(spark);
    spark.style.position = where === 'window' ? 'fixed' : 'absolute'; spark.style.top = where === 'him' ? '100%' : ''; s.in = where;
  }
  function hold(where, t) {
    if (s.in === where) return;
    const a = origin(s.in, t), b = origin(where, t); s.x += a[0] - b[0]; s.y += a[1] - b[1]; seat(where);
  }
  // where the light should be: on the cursor, on the last tap, by the link the keyboard is on, or just in front of him
  function target() {
    if (link) { const r = link.getClientRects()[0]; if (r) return { x: r.left + scrollX - 13, y: r.top + scrollY + r.height / 2, in: 'page' }; }
    if (at) return at;
    return { x: him.x * UNIT + him.side * REACH * K + him.v * UNIT * (.12 + 2 / LEAD), y: -78 * K, in: 'him' };
  }

  function step(now) {
    const dt = last ? clamp((now - last) / 1000, .001, .05) : 1 / 120, t = measure(); last = now;
    let p = target(); hold(p.in, t); const his = p.in === 'him';
    // his plan: go to the light, stop just short of it, and never back away from it
    let goal = him.goal ?? him.x * UNIT;
    const lx = p.x + origin(p.in, t)[0] - t.x;
    if (!his) {
      him.goal = null; aim += (lx - aim) * (1 - exp(-9 * dt));
      const gap = aim - him.x * UNIT, d = sign(gap);
      if (abs(gap) > NOTICE * K) chasing = true;
      if (abs(gap) > (chasing ? REACH * K * .4 : 16)) him.side = d;
      goal = chasing && abs(gap) > REACH * K ? clamp(aim - d * REACH * K, t.lo, t.hi) : him.x * UNIT;
    } else if (him.goal == null) { him.goal = goal = clamp(him.x * UNIT + sign(him.v) * him.v * him.v / (2 * BRAKE) * UNIT, t.lo, t.hi); aim = lx; }
    const n = photo ? 0 : Math.ceil(dt * 125);
    for (let i = 0; i < n; i++) {
      const d = goal / UNIT - him.x, far = abs(d), K = 6, near = BRAKE / (K * K);
      const want = far < .012 ? 0 : sign(d) * min(TOP, far < near ? far * K : sqrt(2 * BRAKE * (far - near / 2)));
      move(want, goal / UNIT, dt / n);
    }
    if (!him.v && abs(goal / UNIT - him.x) < .02) chasing = false;

    // the light: quick on the cursor, unhurried when it sets off for somewhere new
    if (his) p = target();
    s.grip += ((his ? LEAD : link ? 16 : 52) - s.grip) * (1 - exp(-(his ? 12 : 5) * dt));
    spring(s, 'x', 'vx', p.x, s.grip, dt); spring(s, 'y', 'vy', p.y, s.grip, dt);
    const lit = clamp((s.x + origin(s.in, t)[0] - t.x - him.x * UNIT) / (40 * K), -1, 1);
    rim += (lit - rim) * (1 - exp(-14 * dt));

    const rest = !him.v && !him.stepping && him.pace < .003 && abs(him.turn) < .01 && abs(him.veer) < .01 && abs(him.lean) < .002 && abs(him.drop) < .001 && abs(lit - rim) < .004
      && feet.every(f => f.tilt < .004) && (his || abs(lx - aim) < .5) && hypot(p.x - s.x, p.y - s.y) < .1 && hypot(s.vx, s.vy) < 2;
    if (rest) { s.x = p.x; s.y = p.y; s.vx = s.vy = 0; on = false; last = 0; }
    // a graphics card that can't keep up gets a simpler picture
    if (dt > .024 && aa > 1 && ++slow > 40) { aa = aa > 4 ? 4 : 1; slow = 0; }
    draw(t);
    if (on) requestAnimationFrame(step);
  }

  // the dark warms up around the light, wherever that is in the window
  // The stars. The sky stays still; only the few stars close to the light ease away from it as it passes, and drift back.
  const stars = (() => {
    const PUSH = 10, NEAR = 170; // the most a star moves, and how close to the light it has to be, in px
    const c = sky.getContext('2d'), all = [], TINTS = ['255,244,226', '255,214,160', '216,227,255']; let W = 0, H = 0, k = 1, x = 0, y = 0, ox = 0, oy = 0, on = false, last = 0, push = 0;
    let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; // the same sky on every page
    const dots = TINTS.map(t => { const d = document.createElement('canvas'), g = d.getContext('2d'); d.width = d.height = 48; const f = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      for (const [p, a] of [[0, 1], [.08, .9], [.17, .55], [.27, .14], [.4, .03], [.6, 0], [1, 0]]) f.addColorStop(p, `rgba(${t},${a})`); g.fillStyle = f; g.fillRect(0, 0, 48, 48); return d; });
    for (let i = 0; i < 420; i++) {
      let u, v; do { u = r(); v = r(); } while (r() > .4 + .6 * exp(-Math.pow((u - .62) * .55 + (v - .36) * .75, 2) / .03)); // more of them along the milky way
      const near = Math.pow(r(), 2.2); all.push({ u, v, near, size: 5 + 4.5 * near, light: .38 + .57 * near, dot: dots[r() < .5 ? 0 : r() < .5 ? 1 : 2], x: 0, y: 0 });
    }
    function draw(dt) {
      const n = min(all.length, max(70, W * H / 6500)), e = 1 - exp(-2.5 * dt); let off = 0;
      c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H);
      for (let i = 0; i < n; i++) {
        const q = all[i], dx = (q.u * W - x) / NEAR, dy = (q.v * H - y) / NEAR, d = dx * dx + dy * dy, f = d < 6 ? push * PUSH * (.5 + .5 * q.near) * 2.33 * exp(-d) : 0;
        q.x += (dx * f - q.x) * e; q.y += (dy * f - q.y) * e; off = max(off, abs(q.x), abs(q.y));
        c.globalAlpha = q.light; c.drawImage(q.dot, q.u * W + q.x - q.size / 2, q.v * H + q.y - q.size / 2, q.size, q.size);
      }
      return off;
    }
    function step(now) {
      const dt = last ? min(.05, max(.001, (now - last) / 1000)) : 1 / 60, v = hypot(x - ox, y - oy) / dt; last = now; ox = x; oy = y;
      const go = 1 - exp(-v / 900); push += (go - push) * (1 - exp(-(go > push ? 5 : 1.5) * dt));
      on = draw(dt) > .04 || push > .02; if (on) requestAnimationFrame(step); else push = 0;
    }
    function size() { const w = sky.clientWidth, h = sky.clientHeight; if (w === W && h === H) return; W = w; H = h; k = min(2, devicePixelRatio || 1); sky.width = W * k; sky.height = H * k; draw(0); }
    addEventListener('resize', size);
    return { follow(a, b) {
      if (!W) { x = ox = a; y = oy = b; size(); return; }
      if (abs(a - x) + abs(b - y) < .1) return; x = a; y = b;
      if (!on && !calm.matches) { on = true; last = 0; requestAnimationFrame(step); }
    } };
  })();
  function warm(t) {
    const o = origin(s.in, t), x = s.x + o[0], y = s.y + o[1]; aura.classList.toggle('near', s.in === 'him'); aura.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    stars.follow(x, y);
  }
  addEventListener('scroll', () => { if (ready && !on && s.in !== 'window') warm(measure()); }, { passive: true });

  function draw(t) {
    // his box sits on whole pixels and he moves inside it, so he stays sharp at any speed
    const r = devicePixelRatio || 1, px = t.x + him.x * UNIT, box = Math.round((px - BOX / 2) * r) / r, dots = min(240, Math.round(BOX * r));
    canvas.style.transform = `translateX(${box - t.x}px)`;
    glow.style.transform = `translateX(${(him.x * UNIT + clamp(sin(him.yaw) / sin(REST), -1, 1) * REACH * K).toFixed(2)}px)`;
    if (U) {
      if (res !== dots) { res = canvas.width = canvas.height = dots; gl.viewport(0, 0, dots, dots); }
      pose(); const up = lerp(1.1, .42, abs(rim)), l = hypot(rim, up, .3);
      gl.uniform3fv(U.J, J); gl.uniform2fv(U.uTail, tail); gl.uniform3f(U.uLight, rim / l, up / l, .3 / l); gl.uniform1i(U.uAA, aa);
      gl.uniform1f(U.uYaw, him.yaw); gl.uniform1f(U.uOff, (px - BOX / 2 - box) / UNIT); gl.uniform1f(U.uRes, dots);
      gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (photo) { photo = false; canvas.style.background = ''; }
    }
    // the light stretches a little the way it is going
    const sp = hypot(s.vx, s.vy), k = .8 * (1 - exp(-sp / 1600)), ang = sp > 1 ? Math.atan2(s.vy, s.vx) : 0;
    spark.style.transform = `translate(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px) rotate(${ang.toFixed(3)}rad) scale(${(1 + k).toFixed(3)}, ${(1 - k * .3).toFixed(3)}) rotate(${(-ang).toFixed(3)}rad)`;
    warm(t);
  }

  // ------------------------------------------------------------------ waking up and settling down
  function place() { // no movement: both where they belong
    const t = measure(); stand(clamp(him.x, t.lo / UNIT, t.hi / UNIT), him.side); him.goal = null; chasing = false;
    if (calm.matches) at = link = null;
    const p = target(); seat(p.in); s.x = p.x; s.y = p.y; s.vx = s.vy = 0; aim = p.x + origin(p.in, t)[0] - t.x; rim = him.side; draw(t);
  }
  function wake() {
    if (!ready || on || calm.matches) return;
    on = true; last = 0; requestAnimationFrame(step);
  }
  const follow = e => {
    clearTimeout(away); away = 0; const touch = e.pointerType === 'touch';
    if (!at || link) s.grip = min(s.grip, 9);
    at = { x: e.clientX, y: touch ? max(12, e.clientY - 40) : e.clientY, in: 'window' }; link = null; keys = false; wake(); // on a phone it floats just above the finger, where it can be seen
  };
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') { kept = false; follow(e); } }, { passive: true });
  // a new page tells us where the cursor already is; a page brought back by the back button tells us where it used to be
  addEventListener('pointerover', e => { if (e.pointerType !== 'touch' && !at && !kept) follow(e); }, { passive: true });
  // on a phone the light goes to the finger as it lands and stays with it, also while the page scrolls under it
  for (const n of ['touchstart', 'touchmove']) addEventListener(n, e => { const f = e.touches[0]; kept = false; follow({ pointerType: 'touch', clientX: f.clientX, clientY: f.clientY }); }, { passive: true });
  // the cursor has left: after a moment the light goes back to him
  document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { clearTimeout(away); away = setTimeout(() => { away = 0; at = null; wake(); }, 350); } });
  addEventListener('keydown', () => { keys = true; });
  addEventListener('focusin', e => { const a = e.target.closest('a'); if (keys && a && a.matches(':focus-visible')) { link = a.querySelector('span') || a; s.grip = min(s.grip, 9); wake(); } });
  addEventListener('focusout', () => { if (link) { link = null; wake(); } });
  addEventListener('resize', () => { const k = size(); if (k !== 1) { him.x *= k; him.goal = null; } if (ready && (k !== 1 || !on)) place(); });
  calm.addEventListener('change', () => { if (ready && !on) place(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); U = null; });
  canvas.addEventListener('webglcontextrestored', () => build().then(() => { if (ready && !on) draw(measure()); }));

  // ------------------------------------------------------------------ from page to page
  const save = () => {
    if (!ready) return;
    const t = measure(), o = origin(s.in, t), light = { ...s }; draw(t);
    if (s.in === 'page') Object.assign(light, { x: s.x + o[0], y: s.y + o[1], in: 'window' });
    const now = { time: Date.now(), him, feet, light, at: at && at.in === 'window' && !away ? at : null, aim, chasing, rim, pic: U ? canvas.toDataURL() : '' };
    try { sessionStorage.setItem('him', JSON.stringify(now)); } catch {}
  };
  for (const n of ['pageswap', 'pagehide']) addEventListener(n, save); // pageswap comes early enough for a page the browser kept in memory
  const saved = () => { try { return JSON.parse(sessionStorage.getItem('him')); } catch { return null; } };
  function resume(o) {
    at = o.at; link = null; chasing = o.chasing; aim = o.aim; rim = o.rim; Object.assign(him, { goal: null }, o.him);
    feet.forEach((f, i) => Object.assign(f, o.feet[i])); Object.assign(s, o.light); seat(s.in); ready = true;
    // until the graphics card is ready he is a photo of his last frame
    if (!U && o.pic) { photo = true; canvas.style.background = `url(${o.pic}) 0 0 / 100%`; }
    draw(measure()); wake();
  }
  const show = () => document.body.classList.add('lit');
  const old = saved(), going = old && !calm.matches && Date.now() - old.time < 8000;
  if (going) { // he was here a moment ago: no fading in, he just carries on
    for (const e of [canvas, glow, spark]) e.style.transition = 'none';
    resume(old); show();
  }
  addEventListener('pageshow', e => { const o = e.persisted && saved(); kept = e.persisted; if (o && ready) calm.matches ? place() : resume(o); });

  build().then(() => {
    if (!U) { photo = false; canvas.style.background = 'url(/man.webp) 0 0 / 100%'; } // no graphics card: he stands and watches the light
    if (going) return U ? wake() || draw(measure()) : 0;
    const t = measure(), home = old ? old.him.x : t.w * .36 / UNIT;
    stand(home, old ? old.him.side : 1); place(); // also draws him once, unseen, so the first real frame is a quick one
    // the first time, he waits until you can see him
    const io = new IntersectionObserver(e => {
      if (!e.some(i => i.isIntersecting)) return;
      io.disconnect(); ready = true;
      if (!calm.matches && !old) { // then runs in from the edge of the window after the light
        const t = measure(); stand(max(-t.x - BOX / 2, home * UNIT - 620) / UNIT, 1);
        Object.assign(him, { v: TOP, pace: 1, run: 1, yaw: RUN, way: RUN, lean: .5, drive: .7, room: 3, goal: home * UNIT });
        seat('him'); s.x = him.x * UNIT + REACH * K + TOP * UNIT * .12; s.y = -78 * K; s.vx = TOP * UNIT; s.grip = LEAD;
      }
      show(); draw(measure()); if (at || link || !old) wake();
    }, { threshold: .6 });
    io.observe(track);
  });
})();
