// ═════════════ KOMMA · VISUAL LAYER v3.2 · now & memory, open soundhole ═════════════
// Turan Arda Dagdeviren · Creative Coding · UE Potsdam · 2026
// Load in Hydra with one line:
// fetch("https://raw.githubusercontent.com/arakushi/hydra-content/main/komma-visual-v3.js").then(r=>r.text()).then(c=>(0,eval)(c))
// Needs komma-audio.js and kafes.png in the same repo. Click once to start the sound.
// Alt+K set tonic · Alt+M mic · Alt+F file · Alt+P play/pause · Alt+D monitor

fetch("https://raw.githubusercontent.com/arakushi/hydra-content/main/komma-audio.js")
  .then(r => r.text()).then(c => { (0,eval)(c); VISUAL() })
s0.initImage("https://raw.githubusercontent.com/arakushi/hydra-content/main/kafes.png")

HOLE   = .17    // soundhole radius
GLOW   = .09    // strength of the light from the hole
FRESH  = .93    // "now" layer: how fast the newest note fades (.9 – .96)
MEMORY = .988   // "memory" layer: how long old notes linger (.98 – .995)
FEED   = .015   // how much of "now" sinks into memory
MEMV   = .8     // how visible the memory is

// 12-colour wheel; t = 0 is the tonic (orange)
PAL = t => `(vec3(.6,.45,.4)+vec3(.4,.35,.4)*cos(6.2832*((${t})+vec3(0.,.15,.32))))`

V = { ang: 0, hue: 0, q: 1, amt: 0, home: 0, hole: .17, nn: 0, lastC: -999, wr: 9, ws: 0 }
VUPDATE = (dt) => {
  let d = K.pos * 6.2832 - V.ang
  d = Math.atan2(Math.sin(d), Math.cos(d))
  V.ang += d * .18
  V.hue = ((V.ang / 6.2832) % 1 + 1) % 1
  const q = 1 - Math.min(Math.max((Math.abs(K.dev) - 6) / 14, 0), 1)       // 1 = on a step, 0 = between
  V.q += (q - V.q) * .08
  const a = K.silent ? 0 : K.energy * (.4 + K.body.lvl * .6)
  V.amt += (a - V.amt) * (a > V.amt ? .25 : .05)
  const h = !K.silent && Math.min(K.cents, 1200 - K.cents) < 25 ? 1 : 0
  V.home += (h - V.home) * .05
  V.hole = HOLE + K.root.lvl * .006
  // a new note: pitch moved more than 40 cents
  const jump = Math.abs(((K.cents - V.lastC) % 1200 + 1800) % 1200 - 600)
  if (!K.silent && K.clarity > CLARITY && 600 - jump > 40) { V.lastC = K.cents; V.nn = 1 }
  V.nn *= Math.pow(.5, dt / 250)
  // stroke wave travelling outwards
  V.wr += dt * .0009
  V.ws *= Math.pow(.5, dt / 600)
}

VISUAL = () => {
  K.onHit = s => { if (s > .25) { V.wr = V.hole; V.ws = Math.min(s * 1.2, 1) } }

  // light leaving the hole: the note, the whole rim, the stroke wave — patterned by the kafes
  setFunction({ name: 'emit', type: 'src',
    inputs: [ { type: 'sampler2D', name: 'mem', default: NaN }, { type: 'sampler2D', name: 'kaf', default: NaN },
              { type: 'float', name: 'ang', default: 0 }, { type: 'float', name: 'hue', default: 0 },
              { type: 'float', name: 'q', default: 1 },   { type: 'float', name: 'amt', default: 0 },
              { type: 'float', name: 'hit', default: 0 }, { type: 'float', name: 'hole', default: .17 },
              { type: 'float', name: 'wht', default: 0 }, { type: 'float', name: 'nn', default: 0 },
              { type: 'float', name: 'wr', default: 9 },  { type: 'float', name: 'ws', default: 0 },
              { type: 'float', name: 'en', default: 0 } ],
    glsl: `
      vec2 uv = (_st - .5) * vec2(resolution.x / resolution.y, 1.);
      float r = length(uv), a = atan(uv.x, -uv.y);
      float da = mod(a - ang + 3.14159, 6.28318) - 3.14159;
      float t = mix(hue, floor(hue * 12. + .5) / 12., q);
      vec3 nc = mix(${PAL('t')}, vec3(1., .93, .85), wht * .4);
      float pat = mix(1., .2 + 1.3 * texture2D(kaf, uv / (2. * hole * 2.6) + .5).a, .75);   // lantern shadow
      float w = .35 + hit * .4 + nn * .3;
      float note = exp(-da * da / (w * w)) * exp(-pow((r - hole - .03) / (.05 + hit * .05 + nn * .04), 2.))
                 * (amt + hit * .5 + nn * .9);
      vec3 m = texture2D(mem, _st).rgb;
      vec3 mc = m / (max(max(m.r, m.g), m.b) + .02);
      float base = exp(-pow((r - hole - .015) / .03, 2.)) * en * (.15 + .5 * exp(-da * da * .5));
      float wave = exp(-pow((r - wr) / .025, 2.)) * ws * (.35 + .65 * exp(-da * da * .4));
      vec3 col = nc * note * pat + mix(nc, mc, .6) * base * pat + mix(vec3(1., .9, .8), nc, .5) * wave;
      return vec4(col, 1.);`
  })

  setFunction({ name: 'soft', type: 'src',
    inputs: [ { type: 'sampler2D', name: 'tex', default: NaN }, { type: 'float', name: 'k', default: .002 } ],
    glsl: `
      vec3 s = texture2D(tex, _st).rgb * .4
        + (texture2D(tex, _st + vec2(k, 0.)).rgb + texture2D(tex, _st - vec2(k, 0.)).rgb
        +  texture2D(tex, _st + vec2(0., k)).rgb + texture2D(tex, _st - vec2(0., k)).rgb) * .15;
      return vec4(s, 1.);`
  })

  setFunction({ name: 'post', type: 'src',
    inputs: [ { type: 'sampler2D', name: 'tex', default: NaN }, { type: 'sampler2D', name: 'mem', default: NaN },
              { type: 'sampler2D', name: 'kaf', default: NaN },
              { type: 'float', name: 'hole', default: .17 }, { type: 'float', name: 'ang', default: 0 },
              { type: 'float', name: 'hue', default: 0 },    { type: 'float', name: 'q', default: 1 },
              { type: 'float', name: 'amt', default: 0 },    { type: 'float', name: 'home', default: 0 },
              { type: 'float', name: 'nn', default: 0 },     { type: 'float', name: 'mv', default: .8 },
              { type: 'float', name: 'ex', default: 1 },     { type: 'float', name: 'ca', default: .003 } ],
    glsl: `
      vec2 c = _st - .5, o = c * ca, asp = vec2(resolution.x / resolution.y, 1.);
      vec3 f = vec3(texture2D(tex, _st + o).r, texture2D(tex, _st).g, texture2D(tex, _st - o).b);
      vec3 b = vec3(0.);
      for (int i = 0; i < 8; i++) {
        vec2 d = vec2(cos(float(i) * .785), sin(float(i) * .785));
        b += texture2D(tex, _st + d * .015).rgb + texture2D(tex, _st + d * .04).rgb;
      }
      vec3 x = (f + b / 16. * .5 + texture2D(mem, _st).rgb * mv) * ex;       // now + memory
      x = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14);
      vec3 bg = vec3(.078, .059, .043);
      x = bg + x * .95;

      vec2 uv = c * asp;
      float r = length(uv), a = atan(uv.x, -uv.y);
      float da = mod(a - ang + 3.14159, 6.28318) - 3.14159;
      float t = mix(hue, floor(hue * 12. + .5) / 12., q);
      vec3 nc = ${PAL('t')};

      // soundhole: the cloud flows inside, folded by circle inversion, deepening to the centre
      vec2 iu = uv * hole * hole / max(r * r, 1e-4) / asp + .5;
      vec3 xi = (texture2D(tex, iu).rgb + texture2D(mem, iu).rgb * mv) * ex;
      xi = xi * (2.51 * xi + .03) / (xi * (2.43 * xi + .59) + .14);
      xi = bg + xi * .95;
      float depth = smoothstep(0., hole, r);
      float lit = exp(-da * da * 1.2) * (amt + nn * .6);
      vec3 pool = mix(bg * .5, xi, .35 + .55 * depth * depth)
                + nc * .07 * lit * smoothstep(hole * .3, hole, r)
                + vec3(1., .6, .28) * home * .22 * exp(-r * r / (hole * hole) * 2.5);

      // kafes: a mask that appears only where the light of the note leaves the hole
      vec2 ku = uv / (2. * hole) + .5; float e = .004;
      vec4 k = texture2D(kaf, ku);
      float nb = (texture2D(kaf, ku + vec2(e, 0.)).a + texture2D(kaf, ku - vec2(e, 0.)).a
               +  texture2D(kaf, ku + vec2(0., e)).a + texture2D(kaf, ku - vec2(0., e)).a) * .25;
      float edge = clamp(k.a - nb, 0., 1.);
      vec3 metal = pool * .3 + mix(vec3(.9, .85, .78), nc, .45) * (lit * (.2 + edge * 2.2) + home * .15);
      float kvis = exp(-da * da * 5.) * clamp((amt + nn) * 2., 0., 1.) + home * .35;
      pool = mix(pool, metal, k.a * .92 * clamp(kvis, 0., 1.));

      x = mix(x, pool, 1. - smoothstep(hole - .0015, hole + .0015, r));
      float rim = exp(-pow((r - hole) / .0022, 2.)) * (.04 + amt * .25 + exp(-da * da * 8.) * (amt + nn) * 1.2);
      x += mix(vec3(1., .9, .8), nc, .55) * rim;

      x *= 1. - dot(c, c) * 1.1;
      x += (fract(sin(dot(_st * resolution + time, vec2(12.99, 78.23))) * 43758.5) - .5) * .028;
      return vec4(clamp(x, 0., 1.), 1.);`
  })

  // NOW: bright, quick, calmer outward drift
  soft(o1, .0012)
    .modulate(noise(1.6, .03), () => .0015 + K.harm.att * .004)
    .scale(() => 1.002 + V.amt * .005 + K.hit * .004)
    .color(() => FRESH, () => FRESH, () => FRESH)
    .add(emit(o2, s0, () => V.ang, () => V.hue, () => V.q, () => V.amt, () => K.hit, () => V.hole,
              () => K.bright.lvl, () => V.nn, () => V.wr, () => V.ws, () => K.energy), () => GLOW)
    .out(o1)

  // MEMORY: slow, diffusing — old notes linger and spread gently
  soft(o2, .0035)
    .modulate(noise(1.2, .02), .003)
    .modulate(noise(4, .05), .001)
    .scale(() => 1.001 + V.amt * .0015)
    .rotate(.0004)
    .color(() => MEMORY, () => MEMORY * .997, () => MEMORY * .993)
    .add(src(o1), () => FEED)
    .out(o2)

  post(o1, o2, s0, () => V.hole, () => V.ang, () => V.hue, () => V.q, () => V.amt, () => V.home,
       () => V.nn, () => MEMV, () => .9 + V.amt * .5, () => .002 + K.pick.att * .008).out(o0)
  render(o0)
}
