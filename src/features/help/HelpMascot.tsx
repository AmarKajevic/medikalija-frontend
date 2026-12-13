import { useEffect, useRef, useState } from "react";

// Lice pomoćnika "Pomoć": 3D medicinska sestra (WebGL, bez biblioteka).
// Miruje i ljulja se, trepće i gleda prema mišu; dok piše odgovor (busy) pogleda gore
// ("razmišlja") i klima glavom. Bez WebGL-a (ili uz "smanji pokrete" u sistemu) prikazuje se
// ista sestra kao sličica (NurseIcon). Crta se samo dok je vidljiva.

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

// Raymarching lika od jednostavnih oblika: glava, kosa, kapa sa krstom, oči, nos, vrat, ramena.
// Obrazi, usta i krst su "naslikani" pri senčenju.
const FRAG = `
precision highp float;
uniform vec2 uRes;uniform float uTime;uniform float uEnergy;uniform vec2 uTilt;uniform float uBlink;
float yaw,pitch,roll,bob;vec2 look;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float sdEll(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/k1;}
float sdRBox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
vec3 toHead(vec3 p){p.y-=bob;p.y+=.85;p.xy*=rot(roll);p.yz*=rot(pitch);p.xz*=rot(yaw);p.y-=.85;return p;}
vec3 capP(vec3 h){vec3 c=h-vec3(0.,.9,.2);c.yz*=rot(.42);return c;}
vec3 eyeP(vec3 h){float s=sign(h.x);vec3 e=vec3(abs(h.x)-.31-look.x*.035*s,h.y-.03-look.y*.04,h.z-.84);return e;}
vec2 opU(vec2 a,vec2 b){return a.x<b.x?a:b;}
vec2 map(vec3 p){
vec3 h=toHead(p);
float head=sdEll(h,vec3(.96,.92,.88));
head=smin(head,length(h-vec3(0.,-.13,.89))-.058,.05);
vec2 r=vec2(head,1.);
float hair=sdEll(h-vec3(0.,.08,-.05),vec3(1.05,1.,.98));
float face=sdEll(h-vec3(0.,-.3,.6),vec3(.8,.8,.72));
hair=max(max(hair,-face),-(h.y+.6));
r=opU(r,vec2(hair,2.));
r=opU(r,vec2(sdRBox(capP(h),vec3(.5,.17,.25),.08),3.));
r=opU(r,vec2(sdEll(eyeP(h),vec3(.085,.12*uBlink+.01,.05)),4.));
vec3 b=p-vec3(0.,bob*.4,0.);
float neck=max(length(b.xz)-.3,abs(b.y+1.)-.3);
r=opU(r,vec2(neck,1.));
float body=sdEll(b-vec3(0.,-1.95,-.05),vec3(1.12,.82,.7));
r=opU(r,vec2(body,6.));
return r;}
vec3 nrm(vec3 p){vec2 e=vec2(.002,0.);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
void main(){
float t=uTime;
yaw=.16*sin(t*.45)+uTilt.x;
pitch=.05*sin(t*.8)+uTilt.y+uEnergy*(.07*sin(t*5.)-.06);
roll=.035*sin(t*.6)+uEnergy*.13;
bob=.03*sin(t*1.3);
look=vec2(uTilt.x*1.6,-uTilt.y*1.6)*(1.-uEnergy)+uEnergy*vec2(.7,.9);
vec2 uv=(gl_FragCoord.xy*2.-uRes)/min(uRes.x,uRes.y);
vec3 ro=vec3(0.,-.02,4.4),rd=normalize(vec3(uv,-2.5));
float d=0.,dist=0.;vec2 m=vec2(1.,0.);
for(int i=0;i<80;i++){m=map(ro+rd*dist);if(m.x<.001||dist>9.)break;dist+=m.x*.9;}
if(m.x>.01){gl_FragColor=vec4(0.);return;}
vec3 p=ro+rd*dist,n=nrm(p),h=toHead(p);
float id=m.y;
vec3 col=vec3(1.,.8,.68);
if(id<1.5){
 vec2 ck=vec2(abs(h.x)-.52,h.y+.24);
 col=mix(col,vec3(1.,.56,.55),smoothstep(.2,.04,length(ck))*.65*step(.4,h.z));
 vec2 q=h.xy-vec2(0.,-.24);float rr=length(q);
 float mw=.026+.02*uEnergy*(.5+.5*sin(t*9.));
 if(h.z>.55&&abs(rr-.2)<mw&&q.y<-.09)col=vec3(.55,.18,.2);
}else if(id<2.5){col=vec3(.42,.26,.17);}
else if(id<3.5){
 col=vec3(.97,.98,.99);vec3 c=capP(h);
 if(c.z>.15&&((abs(c.x)<.05&&abs(c.y)<.13)||(abs(c.x)<.13&&abs(c.y)<.05)))col=vec3(.17,.55,.25);
}else if(id<4.5){
 col=vec3(.1,.08,.08);vec3 e=eyeP(h);
 if(length(e.xy-vec2(-.025,.045))<.03)col=vec3(1.);
}else{
 col=vec3(.26,.64,.56);
 vec3 b=p-vec3(0.,bob*.4,0.);
 float vy=b.y+1.18,vx=-vy*.75;
 if(b.z>0.&&vy<.05&&vy>-.5){if(abs(b.x)<vx-.04)col=vec3(1.,.8,.68);else if(abs(abs(b.x)-vx)<.05)col=vec3(.97);}
 if(b.x>.35&&b.x<.62&&b.y<-1.5&&b.y>-1.72&&b.z>.4)col=vec3(.95,.97,.98);
}
vec3 l=normalize(vec3(.55,.7,.85));
float dif=clamp(dot(n,l),0.,1.);
float ao=clamp(map(p+n*.12).x/.12,0.,1.);
float fr=pow(1.-max(dot(n,-rd),0.),3.);
float spec=pow(max(dot(reflect(-l,n),-rd),0.),id>3.5&&id<4.5?40.:20.)*(id>2.5&&id<4.5?.7:.15);
vec3 lit=col*(.42+.58*dif)*(.65+.35*ao)+col*vec3(.12,.16,.2)*clamp(-n.y,0.,1.)+fr*vec3(.8,.95,1.)*.28+spec;
// Ramena se pri dnu mekano utapaju (bez oštrog reza platna)
float a=smoothstep(-1.,-.72,uv.y);
gl_FragColor=vec4(lit*a,a);
}`;

const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
}

/** Pokreće sestru na platnu; vraća funkcije za stanje i gašenje (null ako WebGL nije dostupan) */
function startMascot(canvas: HTMLCanvasElement, still: boolean) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, antialias: false, alpha: true });
  if (!gl || gl.isContextLost()) return null;
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uRes = u("uRes"), uTime = u("uTime"), uEnergy = u("uEnergy"), uTilt = u("uTilt"), uBlink = u("uBlink");

  let target = 0, energy = 0, raf = 0, last = performance.now(), time = 0;
  let nextBlink = 1.5, blinkAt = -1;
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };

  const resize = () => {
    // Dvostruka rezolucija = glatke ivice (platno je malo, pa je to jeftino)
    const dpr = Math.min((window.devicePixelRatio || 1) * 2, 3);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uRes, w, h);
  };
  const draw = (blink: number) => {
    gl.uniform1f(uTime, time);
    gl.uniform1f(uEnergy, energy);
    gl.uniform2f(uTilt, tilt.x, tilt.y);
    gl.uniform1f(uBlink, blink);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (document.hidden) return;
    time += dt;
    energy += (target - energy) * Math.min(dt * 3, 1);
    tilt.x += (tilt.tx - tilt.x) * Math.min(dt * 2.5, 1);
    tilt.y += (tilt.ty - tilt.y) * Math.min(dt * 2.5, 1);
    // Treptaj na svakih 2,5–5 s (ponekad dvaput zaredom), traje 0,16 s
    if (time >= nextBlink) {
      blinkAt = time;
      nextBlink = time + (Math.random() < 0.2 ? 0.3 : 2.5 + Math.random() * 2.5);
    }
    const k = (time - blinkAt) / 0.16;
    const blink = k >= 0 && k <= 1 ? Math.abs(1 - 2 * k) : 1;
    resize();
    draw(blink);
  };
  // Gleda prema mišu
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    tilt.tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 500)) * 0.35;
    tilt.ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / 500)) * 0.22;
  };

  if (still) {
    resize();
    draw(1);
  } else {
    raf = requestAnimationFrame(frame);
    window.addEventListener("pointermove", onMove, { passive: true });
  }
  return {
    setBusy: (busy: boolean) => {
      target = busy ? 1 : 0;
      if (still) {
        energy = target;
        draw(1);
      }
    },
    stop: () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      // Kontekst se ne uništava ručno: React (StrictMode) ponovo pokreće efekat na istom platnu
      gl.deleteProgram(prog);
      gl.deleteBuffer(buf);
    },
  };
}

/** Ista sestra kao mala sličica: dugme u traci i rezerva kad nema WebGL-a */
export function NurseIcon({ size, className = "" }: { size: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={`shrink-0 ${className}`}>
      <defs>
        <radialGradient id="nurse-skin" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#ffe3d3" />
          <stop offset="1" stopColor="#f2b79c" />
        </radialGradient>
      </defs>
      <ellipse cx="32" cy="35" rx="23" ry="22" fill="#6b4329" />
      <ellipse cx="32" cy="38" rx="18" ry="18" fill="url(#nurse-skin)" />
      <path d="M14 33c2-12 34-12 36 0-6-5-30-5-36 0z" fill="#6b4329" />
      <rect x="20" y="9" width="24" height="12" rx="4" fill="#fff" stroke="#d9e2e8" strokeWidth="1" />
      <path d="M30.5 11h3v3h3v3h-3v3h-3v-3h-3v-3h3z" fill="#2c8c45" />
      <ellipse cx="25" cy="37" rx="2.2" ry="3" fill="#231b1a" />
      <ellipse cx="39" cy="37" rx="2.2" ry="3" fill="#231b1a" />
      <circle cx="24.3" cy="35.8" r="0.8" fill="#fff" />
      <circle cx="38.3" cy="35.8" r="0.8" fill="#fff" />
      <circle cx="21" cy="43" r="3" fill="#ff8f8a" opacity=".45" />
      <circle cx="43" cy="43" r="3" fill="#ff8f8a" opacity=".45" />
      <path d="M27 45q5 4 10 0" stroke="#8c2f33" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export default function HelpMascot({ size, busy = false, className = "" }: { size: number; busy?: boolean; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ref = useRef<ReturnType<typeof startMascot>>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let m: ReturnType<typeof startMascot> = null;
    try {
      m = startMascot(canvas, reducedMotion());
    } catch {
      m = null;
    }
    if (!m) {
      setFallback(true);
      return;
    }
    ref.current = m;
    return () => {
      m.stop();
      ref.current = null;
    };
  }, []);

  useEffect(() => {
    ref.current?.setBusy(busy);
  }, [busy]);

  if (fallback) return <NurseIcon size={size} className={`help-mascot-fallback ${className}`} />;
  return <canvas ref={canvasRef} aria-hidden="true" className={`block ${className}`} style={{ width: size, height: size }} />;
}
