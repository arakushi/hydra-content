// ════════════════════════════════════════════════════════════════
//  Between the frets — audio-reactive Hydra sketch for an ud taksim
//  Turan Arda Dagdeviren · Creative Coding · 2026
//  Pitch detection: pitchy — github.com/ianprime0509/pitchy
//
//  Load in Hydra (hydra.ojack.xyz) with this single line:
//  fetch("https://raw.githubusercontent.com/arakushi/hydra-content/main/ud-visual.js").then(r=>r.text()).then(c=>(0,eval)(c))
//
//  Controls: Alt+P play/pause · Alt+K set tonic · Alt+D hide button · Ctrl+Shift+H hide code
// ════════════════════════════════════════════════════════════════

// ── SETTINGS ──
UD="https://raw.githubusercontent.com/arakushi/hydra-content/main/ud-taksim.mp3"
IMG="https://raw.githubusercontent.com/arakushi/hydra-content/main/horzion-image.jpeg"
TONIC=196    // karar Hz (Alt+K)
CLAR=0.6     // pitch confidence
SEAM=0.6     // 60% warm below, 30% cool above
BAND=1       // burst thickness
GLOW=1.2     // burst brightness
SWELL=1      // rise under the note
SPIKE=1      // stroke columns
STR=1        // string vibration
BLOOM=1      // page glow
WAVE=1       // waves across the page
TRAIL=0.85   // afterglow
WARP=1       // light bends the scene
IMG_A=0.2    // image opacity
EXPO=1.1     // exposure
SNAP=0.28    // note-following speed
FLOW=1       // slow motion speed
setResolution(1280,720)

// ── AUDIO (keeps playing when code is re-run) ──
if(!window.ud){ac=new AudioContext();ud=new Audio();ud.crossOrigin="anonymous";ud.loop=true
const s=ac.createMediaElementSource(ud);s.connect(ac.destination)
const hp=ac.createBiquadFilter();hp.type='highpass';hp.frequency.value=70
const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=1800
an=ac.createAnalyser();an.fftSize=2048;s.connect(hp);hp.connect(lp);lp.connect(an);buf=new Float32Array(2048)
af=ac.createAnalyser();af.fftSize=2048;af.smoothingTimeConstant=0.2;af.minDecibels=-85;af.maxDecibels=-20;s.connect(af);fb=new Uint8Array(1024)
ud.src=UD;ud.play().catch(()=>{})}
ac.resume()
// pitch detection: pitchy — github.com/ianprime0509/pitchy
import("https://esm.sh/pitchy@4").then(m=>{det=m.PitchDetector.forFloat32Array(2048);det.minVolumeDecibels=-50})

// ── ANALYSIS: energy, onsets (plectrum strokes), three bands, pitch ──
E={pk:.02,lvl:0,T:0};B={pk:[.05,.05,.05],v:[0,0,0]};M={p:.5,v:0};O={pr:null,h:[],last:0};P={pos:.5,ok:0,hz:0}
S=[0,1,2,3].map(()=>({x:.5,a:9,p:0}));si=0
band=(lo,hi)=>{const b=ac.sampleRate/2048;let s=0,n=0;for(let i=Math.floor(lo/b);i<=Math.ceil(hi/b);i++){s+=fb[i];n++}return s/(n*255)}
update=(dt)=>{if(!window.det)return;dt=Math.min(dt||16,50);const f=dt/16.67
an.getFloatTimeDomainData(buf);let r=0;for(let i=0;i<2048;i++)r+=buf[i]*buf[i];r=Math.sqrt(r/2048)
E.pk=Math.max(r,E.pk*.9993,.005);const n=Math.min(r/E.pk,1)
E.lvl+=(n-E.lvl)*(n>E.lvl?.08:.025)*f;E.T+=dt/1000*(.12+E.lvl*.9)*FLOW
af.getByteFrequencyData(fb);if(!O.pr)O.pr=new Uint8Array(1024)
let fl=0;for(let i=3;i<180;i++){const d=fb[i]-O.pr[i];if(d>0)fl+=d;O.pr[i]=fb[i]}
O.h.push(fl);if(O.h.length>30)O.h.shift()
const mean=O.h.reduce((a,b)=>a+b,0)/O.h.length,now=performance.now()
if(fl>mean*1.6+40&&now-O.last>65){S[si]={x:.05+(P.ok?P.pos:M.p)*.9,a:0,p:Math.min(fl/(mean*3+1),1)};si=(si+1)%4;O.last=now}
S.forEach(s=>s.a+=dt/1000)
const bs=[band(70,300),band(300,800),band(800,2000)]
for(let k=0;k<3;k++){B.pk[k]=Math.max(bs[k],B.pk[k]*.9995,.05);const nb=Math.min(bs[k]/B.pk[k],1);B.v[k]+=(nb-B.v[k])*(nb>B.v[k]?.5:.08)*f}
const[hz,cl]=det.findPitch(buf,ac.sampleRate);P.ok=cl>CLAR&&hz>60&&hz<1500
if(P.ok){P.hz=hz;P.pos=((1200*Math.log2(hz/TONIC))%1200+1200)%1200/1200}
let tg=P.pos;if(tg-M.p>.5)tg-=1;if(tg-M.p<-.5)tg+=1
M.v+=((tg-M.p)*SNAP-M.v*.5)*f;M.p=(M.p+M.v*f+1)%1}

// ── CONTROLS ──
window.onkeydown=e=>{if(!e.altKey)return
if(e.code=='KeyP'){ac.resume();ud.paused?ud.play():ud.pause()}
if(e.code=='KeyK'&&P.ok)TONIC=P.hz
if(e.code=='KeyD')btn.style.display=btn.style.display=='none'?'block':'none'}
pk=document.getElementById('pk')||document.createElement('input');pk.id='pk';pk.type='file';pk.accept='audio/*';pk.style.display='none';document.body.appendChild(pk)
pk.onchange=()=>{const f=pk.files[0];if(f){ud.src=URL.createObjectURL(f);ac.resume();ud.play()}}
btn=document.getElementById('ub')||document.createElement('button');btn.id='ub';btn.textContent='Load ud file'
btn.style.cssText='position:fixed;left:16px;bottom:16px;z-index:9999;font:14px monospace;padding:8px 12px'
btn.onclick=()=>pk.click();document.body.appendChild(btn)

// ── SHADERS: seam (shared) · field (60% warm + 30% cool) · light (10% burst) ──
U='t lvl pos sw v1 v2 v3 str glow base spk bloom band fw'.split(' ')
inp=U.map(n=>({type:'float',name:n,default:0}));SG=''
for(let i=0;i<4;i++){inp.push({type:'float',name:'sx'+i,default:.5},{type:'float',name:'sa'+i,default:9},{type:'float',name:'sp'+i,default:0})
SG+=`{float l=sp${i}*exp(-sa${i}*4.);float dx=x-sx${i};sk+=l*exp(-abs(dx)*22.)*.2*spk;
float a=x-(sx${i}+sa${i}*.7),b=x-(sx${i}-sa${i}*.7);sk+=l*(exp(-abs(a)*35.)+exp(-abs(b)*35.))*.05*spk;
fl+=sp${i}*exp(-sa${i}*8.)*exp(-abs(dx)*14.)*1.6;rg+=exp(-pow((length(vec2(dx*1.78,Y-base-.03))-sa${i}*1.1)*8.,2.))*l;}`}

SC=`float x=_st.x,Y=1.-_st.y;float k=2.+pos*6.,w=10.+pos*12.;
float vib=(v1*.016*sin(3.1416*k*x)*sin(time*w)+v2*.01*sin(6.2832*k*x)*sin(time*w*2.)+v3*.005*sin(12.566*k*x+time*3.)*sin(time*w*3.))*str;
float px=.05+pos*.9;float sk=0.,fl=0.,rg=0.;${SG}
float seamY=base+_noise(vec3(x*1.6,0.,t*.08))*.07+_noise(vec3(x*4.,3.,t*.15))*.025+exp(-abs(x-px)*7.)*(.03+lvl*.14*sw)+vib+sk;
float s=Y-seamY;float bw=(.035+lvl*.12+fl*.04)*band;`

setFunction({name:'field',type:'src',inputs:inp,glsl:`${SC}
vec2 p=vec2(x*1.78,Y);vec2 q=vec2(_noise(vec3(p*1.4,t*.05)),_noise(vec3(p*1.4+4.1,t*.05)));
float f1=_noise(vec3(p*2.2+q*1.3,t*.07)),f2=_noise(vec3(p*4.+q*2.,t*.09+2.)),tone=f1*.6+f2*.25,ms=_noise(vec3(p*.9+q*.6,t*.04));
float sb=s+rg*.05+tone*(.05+lvl*.06)+sin(abs(s)*18.-t*5.)*exp(-abs(s)*2.5)*(.2+lvl)*.014*fw;
float mg=_noise(vec3(p.x*1.6+q.y,p.y*2.4-t*.12,t*.06));
float dn=clamp(-sb/(seamY+.001),0.,1.);float wt=clamp(dn*.6+tone*.45+ms*.3+mg*.15+.12,0.,1.);
vec3 wa=vec3(.965,.627,.29);
wa=mix(wa,vec3(.941,.478,.157),smoothstep(.1,.32,wt));
wa=mix(wa,vec3(.851,.325,.102),smoothstep(.3,.55,wt));
wa=mix(wa,vec3(.557,.18,.047),smoothstep(.52,.8,wt));
wa=mix(wa,vec3(.353,.102,.039),smoothstep(.78,1.,wt));
wa+=vec3(1.,.62,.28)*smoothstep(.45,0.,abs(mg))*smoothstep(.2,.7,f1+.5)*(.06+lvl*.12)*exp(-dn*2.);
wa*=(.78+.22*(.5+.5*ms))*mix(1.,.68,dn*dn);
float up=clamp(sb/(1.-seamY+.001),0.,1.);
float c1=_noise(vec3(p.x+q.x*.8-t*.04,p.y*3.5,t*.04)),c2=_noise(vec3(p.x*1.8-t*.05,p.y*6.+q.y,t*.05));
float ct=clamp(up*.6+tone*.4+c1*.2+.05,0.,.85);
vec3 co=vec3(.722,.784,.871);
co=mix(co,vec3(.788,.761,.855),smoothstep(.1,.4,ct));
co=mix(co,vec3(.914,.902,.918),smoothstep(.35,.7,ct));
co=mix(co,vec3(.965,.953,.933),smoothstep(.65,1.,ct));
co=mix(co,mix(vec3(.82,.84,.95),vec3(.96,.88,.88),.5+.5*c2),smoothstep(-.1,.8,c1*.7+c2*.3)*.3);
co*=.88+.12*(.5+.5*c1);co=mix(co,vec3(.98,.85,.72),exp(-up*6.)*(.15+lvl*.3));
vec3 c=mix(wa,co,smoothstep(-bw,bw,sb+f2*.04));
c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.015;
return vec4(c,1.);`})

setFunction({name:'light',type:'src',inputs:inp,glsl:`${SC}
float I=(.25+lvl*.8*glow)*(.4+.6*exp(-abs(x-px)*3.))+fl;
float tu=_noise(vec3(x*4.,Y*6.-time*.5,t*.4))*.6+_noise(vec3(x*8.,Y*10.,time*.7))*.2;
float d=abs(s+tu*bw*.6);float bo=smoothstep(bw*1.2,0.,d);bo*=bo;float inn=exp(-d/(bw*.5));
float am=_noise(vec3(x*3.,Y*5.-time*.4,t*.5))*.6+_noise(vec3(x*6.+tu,Y*9.,time*.6))*.3;
float at=fract(am*.8+x*.6+pos*.5+t*.05);
vec3 ac=vec3(1.,.82,.48);
ac=mix(ac,vec3(.95,.47,.54),smoothstep(.15,.35,at));
ac=mix(ac,vec3(.61,.3,.59),smoothstep(.35,.55,at));
ac=mix(ac,vec3(.62,.85,.9),smoothstep(.55,.75,at));
ac=mix(ac,vec3(1.,.82,.48),smoothstep(.75,.95,at));
vec3 L=mix(ac,vec3(1.,.94,.86),inn*.45)*bo*I*(.6+.4*_noise(vec3(x*5.,Y*4.,time*.6)));
L+=(vec3(.95,.55,.6)*smoothstep(bw*1.8,0.,abs(s-bw*.6))*.18+vec3(.62,.8,.92)*smoothstep(bw*1.8,0.,abs(s+bw*.6))*.15)*I;
L+=mix(vec3(1.,.72,.42),vec3(.95,.58,.62),.5+.5*sin(x*4.+t*.7))*exp(-pow(s/(bw*2.5+.04),2.))*(.6+.4*sin(time*1.3+x*3.))*I*.2;
L+=vec3(1.,.78,.52)*exp(-abs(s)/(.2+lvl*.35))*bloom*I*.07;
return vec4(L,1.);`})

setFunction({name:'grade',type:'color',inputs:[{type:'float',name:'ex',default:1}],
glsl:`vec3 c=_c0.rgb*ex;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return vec4(clamp(c,0.,1.),1.);`})
setFunction({name:'vig',type:'src',inputs:[],
glsl:`return vec4(vec3(1.-smoothstep(.35,.95,length((_st-.5)*vec2(1.25,1.)))*.45),1.);`})

args=[()=>E.T,()=>E.lvl,()=>M.p,()=>SWELL,()=>B.v[0],()=>B.v[1],()=>B.v[2],()=>STR,()=>GLOW,()=>SEAM,()=>SPIKE,()=>BLOOM,()=>BAND,()=>WAVE]
for(let i=0;i<4;i++)args.push(()=>S[i].x,()=>S[i].a,()=>S[i].p)

// ── COMPOSE ──
s0.initImage(IMG)
light(...args).out(o2)
src(o3).scale(1.006).modulate(noise(2,.1),.004).blend(src(o2),()=>1-TRAIL).out(o3)
field(...args).blend(src(s0).saturate(.6).contrast(1.15).color(1.05,.95,.85).scale(()=>1.03+E.lvl*.02).modulate(noise(2,.04),.012).modulate(o3,.06),()=>IMG_A).out(o1)
src(o1).modulate(o3,()=>.03*WARP).add(src(o3),.35).add(src(o2),.4).grade(()=>EXPO).mult(vig()).out(o0)
render(o0)
