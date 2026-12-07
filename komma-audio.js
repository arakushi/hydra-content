// ═════════════ KOMMA · AUDIO LAYER ═════════════
// Listens to the ud and splits it into layers. The visual layer only reads K and s1.
// Load in Hydra with:
// fetch("https://raw.githubusercontent.com/arakushi/hydra-content/main/komma-audio.js").then(r=>r.text()).then(c=>(0,eval)(c))
UD = "https://raw.githubusercontent.com/arakushi/hydra-content/main/ud-taksim.mp3"
if (!window.TONIC) TONIC = 196   // karar (Hz) — Alt+K while it sounds
CLARITY = 0.8                    // pitch confidence threshold
NAMES = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']

// ── 1 · AUDIO GRAPH (built once, survives re-runs) ──
if (!window.KA) {
  const ac = new AudioContext()
  const input = ac.createGain()
  const full = ac.createAnalyser()
  full.fftSize = 4096; full.smoothingTimeConstant = 0.25
  full.minDecibels = -90; full.maxDecibels = -20
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 65
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass';  lp.frequency.value = 1500
  const pitchA = ac.createAnalyser(); pitchA.fftSize = 2048
  input.connect(full); input.connect(hp); hp.connect(lp); lp.connect(pitchA)
  const el = new Audio(); el.crossOrigin = 'anonymous'; el.loop = true
  const fileSrc = ac.createMediaElementSource(el)
  fileSrc.connect(input); fileSrc.connect(ac.destination)
  KA = { ac, input, full, pitchA, el, mic: null,
         fbuf: new Uint8Array(full.frequencyBinCount),
         prev: new Uint8Array(full.frequencyBinCount),
         tbuf: new Float32Array(2048) }
  el.src = UD
}
if (!window.PD) import("https://esm.sh/pitchy@4").then(m => {   // github.com/ianprime0509/pitchy
  PD = m.PitchDetector.forFloat32Array(2048); PD.minVolumeDecibels = -45
})

// ── 2 · SOURCES ──
useFile = (url) => {
  if (KA.mic) { KA.mic.disconnect(); KA.mic = null }
  KA.el.src = url; KA.ac.resume(); KA.el.play()
}
useMic = async () => {
  const s = await navigator.mediaDevices.getUserMedia({ audio:
    { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
  KA.el.pause()
  KA.mic = KA.ac.createMediaStreamSource(s); KA.mic.connect(KA.input)
}
picker = document.getElementById('kpick') || document.createElement('input')
picker.id = 'kpick'; picker.type = 'file'; picker.accept = 'audio/*'; picker.style.display = 'none'
document.body.appendChild(picker)
picker.onchange = () => { const f = picker.files[0]; if (f) useFile(URL.createObjectURL(f)) }
document.onclick = () => { KA.ac.resume(); if (!KA.mic) KA.el.play() }

// ── 3 · OUTPUT: everything the visual layer can read ──
LAYERS = { root: [60, 250], body: [250, 700], harm: [700, 2000], bright: [2000, 5000], pick: [5000, 10000] }
K = { energy: 0, silent: true, hit: 0, hitStrength: 0, rate: 0, centroid: 0,
      hz: 0, note: '—', clarity: 0, cents: 0, pos: 0, comma: 0, dev: 0, between: false,
      onHit: (window.K && K.onHit) || null }
for (const n in LAYERS) K[n] = { lvl: 0, att: 0, pk: .05 }
O = { hist: [], last: 0, epk: .01, quiet: 0 }

// spectrum texture → s1 (R = level, G = attack, B = current note)
N = 256; F0 = 60; F1 = 8000
if (!window.kcv) {
  kcv = document.createElement('canvas'); kcv.width = N; kcv.height = 1
  kcx = kcv.getContext('2d'); kimg = kcx.createImageData(N, 1)
  kspec = new Float32Array(N)
}
s1.init({ src: kcv, dynamic: true })

// ── 4 · ANALYSIS (every frame) ──
KUPDATE = (dt) => {
  dt = Math.min(dt || 16, 50)
  const { ac, full, pitchA, fbuf, prev, tbuf } = KA
  const binHz = ac.sampleRate / full.fftSize
  full.getByteFrequencyData(fbuf)

  for (const n in LAYERS) {
    const [lo, hi] = LAYERS[n], L = K[n]
    let s = 0, c = 0
    for (let b = Math.floor(lo / binHz); b <= Math.ceil(hi / binHz); b++) { s += fbuf[b]; c++ }
    const v = s / c / 255
    L.pk = Math.max(v, L.pk * .9995, .05)
    const nv = Math.min(v / L.pk, 1)
    L.att = Math.max(L.att * .85, nv - L.lvl)
    L.lvl += (nv - L.lvl) * (nv > L.lvl ? .5 : .1)
  }

  let flux = 0, w = 0, fw = 0
  for (let b = 2; b < fbuf.length / 2; b++) {
    const d = fbuf[b] - prev[b]; if (d > 0) flux += d
    prev[b] = fbuf[b]; w += fbuf[b]; fw += fbuf[b] * b
  }
  O.hist.push(flux); if (O.hist.length > 40) O.hist.shift()
  const mean = O.hist.reduce((a, b) => a + b, 0) / O.hist.length
  const now = performance.now()
  if (!K.silent && flux > mean * 1.5 + 60 && now - O.last > 60) {
    K.hit = 1; K.hitStrength = Math.min(flux / (mean * 3 + 1), 1); K.rate += 1; O.last = now
    if (K.onHit) K.onHit(K.hitStrength)
  }
  K.hit *= Math.pow(.5, dt / 80)
  K.rate *= Math.pow(.5, dt / 700)

  const cHz = w ? fw / w * binHz : F0
  K.centroid += (Math.log2(Math.max(cHz, F0) / F0) / Math.log2(F1 / F0) - K.centroid) * .1

  pitchA.getFloatTimeDomainData(tbuf)
  let rms = 0; for (const v of tbuf) rms += v * v; rms = Math.sqrt(rms / tbuf.length)
  O.epk = Math.max(rms, O.epk * .9993, .005)
  K.energy += (Math.min(rms / O.epk, 1) - K.energy) * .2
  O.quiet = rms < O.epk * .08 ? O.quiet + dt : 0
  K.silent = O.quiet > 400

  if (window.PD && !K.silent) {
    const [hz, cl] = PD.findPitch(tbuf, ac.sampleRate)
    K.clarity = cl
    if (cl > CLARITY && hz > 60 && hz < 1500) {
      const midi = 69 + 12 * Math.log2(hz / 440), near = Math.round(midi)
      K.hz = hz
      K.note = NAMES[((near % 12) + 12) % 12] + (Math.floor(near / 12) - 1)
      K.cents = ((1200 * Math.log2(hz / TONIC)) % 1200 + 1200) % 1200
      K.pos = K.cents / 1200
      K.comma = K.cents / 22.64
      K.dev = K.cents - Math.round(K.cents / 100) * 100
      K.between = Math.abs(K.dev) > 15
    }
  }

  const noteBin = K.hz ? Math.round(N * Math.log(K.hz / F0) / Math.log(F1 / F0)) : -9
  let mx = .15
  for (let i = 0; i < N; i++) {
    const f0 = F0 * Math.pow(F1 / F0, i / N), f1 = F0 * Math.pow(F1 / F0, (i + 1) / N)
    let v = 0
    for (let b = Math.floor(f0 / binHz); b <= Math.ceil(f1 / binHz); b++) v = Math.max(v, fbuf[b])
    v /= 255
    const old = kspec[i]
    kspec[i] = v > old ? v : old * .9
    kimg.data[i * 4 + 1] = Math.min(Math.max(v - old, 0) * 4, 1) * 255
    kimg.data[i * 4 + 2] = Math.abs(i - noteBin) <= 1 && K.clarity > CLARITY ? 255 : 0
    kimg.data[i * 4 + 3] = 255
    mx = Math.max(mx, kspec[i])
  }
  for (let i = 0; i < N; i++) kimg.data[i * 4] = Math.min(kspec[i] / mx, 1) * 255
  kcx.putImageData(kimg, 0, 0)

  if (HUD) hud()
  if (window.VUPDATE) VUPDATE(dt)   // hook for the visual layer
}
update = KUPDATE

// ── 5 · MONITOR (Alt+D) ──
if (window.HUD === undefined) HUD = true
kh = document.getElementById('khud') || document.createElement('div')
kh.id = 'khud'
Object.assign(kh.style, { position: 'fixed', top: '16px', right: '16px', zIndex: 9999,
  font: '14px monospace', color: '#f3ebe1', background: 'rgba(0,0,0,.72)',
  padding: '12px 14px', whiteSpace: 'pre', pointerEvents: 'none', lineHeight: '1.45' })
document.body.appendChild(kh)
bar = (v, n = 18) => '█'.repeat(Math.round(Math.min(Math.max(v, 0), 1) * n)).padEnd(n, '·')
hud = () => {
  kh.style.display = 'block'
  let t = ''
  for (const n in LAYERS) t += `${n.padEnd(7)}${bar(K[n].lvl)} ${K[n].att > .2 ? '▲' : ' '}\n`
  t += `energy ${bar(K.energy)}\nhit    ${bar(K.hit)}  ${K.rate.toFixed(1)}/s\n`
  t += `bright ${bar(K.centroid)}\n`
  t += `note   ${K.note.padEnd(4)} ${K.hz.toFixed(1)} Hz  clarity ${K.clarity.toFixed(2)}\n`
  t += `tonic  +${K.cents.toFixed(0)}¢ = ${K.comma.toFixed(1)} commas\n`
  t += `west   ${K.dev >= 0 ? '+' : ''}${K.dev.toFixed(0)}¢ ${K.between ? '→ between the frets' : '→ on a step'}\n`
  t += `${K.silent ? 'silent' : 'playing'} · ${KA.mic ? 'mic' : 'file'}`
  kh.textContent = t
}

// ── 6 · SHORTCUTS ──
window.onkeydown = (e) => {
  if (!e.altKey) return
  if (e.code === 'KeyP') { KA.ac.resume(); KA.el.paused ? KA.el.play() : KA.el.pause() }
  if (e.code === 'KeyK' && K.hz) TONIC = K.hz
  if (e.code === 'KeyM') useMic()
  if (e.code === 'KeyF') picker.click()
  if (e.code === 'KeyD') { HUD = !HUD; if (!HUD) kh.style.display = 'none' }
}
console.log('KOMMA audio layer ready')
