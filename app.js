(()=>{'use strict';
const $=id=>document.getElementById(id);
const canvas=$('game'),ctx=canvas.getContext('2d');

/* ---------- constantes ---------- */
const RATIO=458/362;          // proporção real dos sprites (w/h)
const LAPS=3;                 // voltas por corrida
const LAP_LEN=[1100,1250,1150,1400]; // comprimento de cada volta (m), por pista
const LOOK=420;
const ROW_A=36;
// estratégia por segmentos (curva acumulada e altura): cada segmento tem uma curva (ddx) e uma altura (y)
const SEG=20;                 // comprimento de cada segmento (m)
const CAM_H=3;                // altura da câmera acima do chão (m): controla o quanto colinas deformam a tela
const HILL=[0.45,0.7,0.35,0.6]; // amplitude das ondulações por pista (m): suaves, sem degraus
const CSCALE=0.0145;          // escala da curva acumulada (deslocamento lateral)               // distância (m) da linha mais próxima da câmera; cada linha da tela = ROW_A / t
const DASH_P=24, CURB_P=12;  // período (m) do tracejado e das zebras, fixos no mundo
const POST_SP=40, POST_SPAN=240; // postes laterais a cada 40 m, em trecho de 240 m
const rowDist=t=>ROW_A/Math.max(t,.02);               // metros de pista representados do horizonte até o carro
const MAX_LEVEL=5;
const HZ=.5;                  // altura do horizonte (fração da tela) — referência Top Gear ≈ .6
const PLAYER_YF=.74;           // altura do carro do jogador (fração da tela)
const PLAYER_Z=(PLAYER_YF-HZ)/(1-HZ); // profundidade (0..1) da linha do jogador
const ROAD_H=1-HZ;            // altura visível da pista
const VIEW_DIST=500;          // metros de corrida visíveis até o horizonte
const LANES=[-.8,0,.8];       // faixas em deslocamento relativo à meia-largura da pista (espaçadas para não sobrepor)
const PLAYER_OFF=.8;          // deslocamento do jogador por unidade de playerX (mesma escala das faixas)
const CAR_OVERLAP=.92;        // fração do tamanho visível usada na detecção frontal/traseira
const LAT_OVERLAP=.72;        // lateral: exige sobreposição real de carroceria (evita toque por encostar de leve)
const POINTS=[25,18,15,12,10,8,6,4,2,1]; // pontos por colocação no campeonato (10 pilotos)
const CHAMP_BONUS=400;        // bônus de créditos para quem vence o campeonato
const MIRROR_DIST=200;        // metros atrás visíveis no retrovisor
const M_PER_UNIT=1.25/3.6;    // velocidade interna -> m/s (mesma escala do km/h exibido)
const REWARD=[220,180,150,125,105,90,75,60,50,40]; // créditos por colocação
const RIVALS=9;               // adversários (corrida com 10 pilotos)
const GEAR_CAP=[70,120,165,200,250]; // velocidade máxima de cada marcha (limitador)
const GEAR_F=[2.0,1.5,1.2,1.05,1.0]; // força de aceleração por marcha
const BURST_BASE=1.6;         // duração de cada carga de N2O (s), no nível 1
const NITRO_CHARGES=3;        // cargas de N2O por corrida
const CARS={
  '#ef4038':{name:'Vermelho',file:'car-vermelho.png'},
  '#168cff':{name:'Azul',file:'car-azul.png'},
  '#e5e9ef':{name:'Prata',file:'car-prata.png'},
  '#252a35':{name:'Preto',file:'car-preto.png'},
  '#f5f7fa':{name:'Branco',file:'car-branco.png'},
  '#f5b827':{name:'Amarelo',file:'car-amarelo.png'}
};
const TRAFFIC_COLORS=Object.keys(CARS).filter(c=>c!=='#ef4038');
const sprites={};
for(const k in CARS){const im=new Image();im.src=CARS[k].file;sprites[k]=im}
const tracks=[
  {name:'COSTA AZUL',sky:['#58b7f5','#f5b77b'],ground:'#3b8655',road:'#3c414b',curve:.65},
  {name:'SERRA NOTURNA',sky:['#101a3d','#384c79'],ground:'#263e35',road:'#30333e',curve:1.15},
  {name:'DESERTO VELOZ',sky:['#e88e50','#ffe0a1'],ground:'#c58a4c',road:'#514747',curve:.45},
  {name:'CIRCUITO GP',sky:['#74bde9','#e5f5ff'],ground:'#4b8c52',road:'#343b46',curve:1.4}
];

/* ---------- estado ---------- */
let W=0,H=0,dpr=1,active=false,frame=0,last=0;
let speed=0,dist=0,race=0,idleS=0,curLap=1,playerX=0,lean=0,crashes=0,flash=0;
let capS=250;                 // teto de velocidade atual (suavizado)
let gearManual=false,gear=1,shiftT=0,charges=NITRO_CHARGES,burstT=0,nitroPrev=false;
let track=0,color='#ef4038',level=1,nitroLv=1,unlocked=0,credits=500,sound=true,music=true,best=0;
let keys={left:false,right:false,gas:false,brake:false,nitro:false};
let impact=0,sparks=[],hits=0;   // hits: toques laterais e traseiros (sem penalidade de pontos)      // impacto (0..1, decai) e partículas de faísca
let champ=null;              // {round:0..4, done:bool, pts:{player,r0,r1,r2}}
let traffic=[],rivals=[],grace=0;   // grace: segundos sem colisões após a largada
const cam={zoom:1,x:0,kick:0};
const RIVAL_NAMES=['RIVAL 1','RIVAL 2','RIVAL 3','RIVAL 4','RIVAL 5','RIVAL 6','RIVAL 7','RIVAL 8','RIVAL 9'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const topSpeed=()=>250+(level-1)*18;
const topKmh=()=>Math.round(topSpeed()*1.25);
const upgradeCost=()=>level*250;
const nitroCost=()=>nitroLv*200;
const nitroSeconds=()=>BURST_BASE*(1+.1*(nitroLv-1));   // duração de uma carga: +10% por nível
const playerY=()=>H*PLAYER_YF;
const playerWidth=()=>Math.min(W*.22,H*.3*RATIO);    // ~22% da largura (antes 30%)
const halfAt=z=>W*(.045+z*.48);      // meia-largura da pista na profundidade z (t = z)
// tamanho de qualquer carro em uma profundidade z: na linha do jogador é exatamente o tamanho do jogador
const carWidthAt=z=>playerWidth()*halfAt(z)/halfAt(PLAYER_Z);   // carros acompanham a pista: mesma proporção em qualquer profundidade
const place=()=>1+rivals.filter(r=>r.d>race).length;
const totalDist=()=>LAPS*LAP_LEN[track];
const lapOf=()=>Math.min(LAPS,Math.floor(race/LAP_LEN[track])+1);
// curvatura periódica em metros: soma de harmônicos inteiros do comprimento da volta, então a pista fecha exatamente
function curveAt(s){
  const k=2*Math.PI/LAP_LEN[track];
  return .62*Math.sin(k*s)+.38*Math.sin(2*k*s+1.3)+.22*Math.sin(3*k*s+2.1);
}

function resize(){dpr=Math.min(devicePixelRatio||1,2);W=canvas.clientWidth;H=canvas.clientHeight;canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
addEventListener('resize',resize);resize();

/* ---------- persistência ---------- */
function load(){
  try{
    const s=JSON.parse(localStorage.getItem('r2save')||'{}');
    if(CARS[s.color])color=s.color;
    if(Number.isInteger(s.level))level=clamp(s.level,1,MAX_LEVEL);
    if(Number.isInteger(s.nitroLv))nitroLv=clamp(s.nitroLv,1,MAX_LEVEL);
    if(Number.isInteger(s.unlocked))unlocked=clamp(s.unlocked,0,tracks.length-1);
    if(Number.isFinite(s.credits))credits=Math.max(0,Math.floor(s.credits));
    if(Number.isInteger(s.track))track=clamp(s.track,0,unlocked);
    sound=s.sound!==false;
    music=s.music!==false;
    gearManual=s.gearManual===true;
    if(s.champ&&Number.isInteger(s.champ.round)&&s.champ.pts)champ=s.champ;
  }catch{}
  best=Number(localStorage.getItem('r2best'))||0;
}
function save(){
  try{localStorage.setItem('r2save',JSON.stringify({color,level,nitroLv,unlocked,credits,track,sound,music,gearManual,champ}))}catch{}
  refreshUI();
}
function refreshUI(){
  const cost=upgradeCost();
  $('credits').textContent=credits;
  $('level').textContent=level;
  $('topSpeed').textContent=topKmh();
  $('sound').textContent='SOM: '+(sound?'LIGADO':'DESLIGADO');
  $('music').textContent='MÚSICA: '+(music?'LIGADA':'DESLIGADA');
  $('gearMode').textContent='CÂMBIO: '+(gearManual?'MANUAL':'AUTOMÁTICO');
  $('changeTrack').textContent='PISTA: '+tracks[track].name+' ↻';
  $('trackHint').textContent=unlocked<tracks.length-1?'Vença em 1º para desbloquear '+tracks[unlocked+1].name:'Todas as pistas desbloqueadas';
  $('nitroLv').textContent=nitroLv;
  $('champ').textContent=champ?(champ.done?'CAMPEONATO • CONCLUÍDO':'CAMPEONATO • ETAPA '+(champ.round+1)+'/'+tracks.length):'CAMPEONATO';
  $('changeTrack').disabled=!!champ&&!champ.done;
  $('nitroDur').textContent=nitroSeconds().toFixed(1);
  $('trackLabel').textContent=tracks[track].name;
  $('colorName').textContent=CARS[color].name;
  $('carPreview').src=CARS[color].file;
  document.querySelectorAll('[data-color]').forEach(b=>b.classList.toggle('sel',b.dataset.color===color));
  const up=$('upgrade');
  const nu=$('upgradeNitro');
  if(nitroLv>=MAX_LEVEL){nu.textContent='NITRO NO MÁXIMO';nu.disabled=true}
  else if(credits<nitroCost()){nu.textContent='FALTAM '+(nitroCost()-credits)+' CR';nu.disabled=true}
  else{nu.textContent='UPGRADE NITRO • '+nitroCost()+' CR';nu.disabled=false}
  if(level>=MAX_LEVEL){up.textContent='MOTOR NO MÁXIMO';up.disabled=true}
  else if(credits<cost){up.textContent='FALTAM '+(cost-credits)+' CR';up.disabled=true}
  else{up.textContent='UPGRADE • '+cost+' CR';up.disabled=false}
}

/* ---------- áudio (um único AudioContext) ---------- */
let audioCtx=null;
function beep(f,d){
  if(!sound)return;
  try{
    audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();
    if(audioCtx.state==='suspended')audioCtx.resume();
    const o=audioCtx.createOscillator(),g=audioCtx.createGain();
    o.frequency.value=f;g.gain.value=.035;
    o.connect(g);g.connect(audioCtx.destination);
    o.start();o.stop(audioCtx.currentTime+d);
  }catch{}
}

/* ---------- música procedural (Web Audio, sem arquivos) ---------- */
// progressões em semitons a partir de A2, uma por pista; cada compasso tem 16 passos de semicolcheia
const MUSIC={bpm:138,base:45,progs:[[0,5,3,4],[0,3,5,4],[5,3,0,4],[0,4,5,3]]};
let musicPlaying=false,musicGain=null,musicTimer=0,musicNext=0,musicStep=0,noiseBuf=null;
const midiHz=n=>440*Math.pow(2,(n-69)/12);
function ensureAudio(){
  audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();
  if(audioCtx.state==='suspended')audioCtx.resume();
  if(!noiseBuf){
    noiseBuf=audioCtx.createBuffer(1,audioCtx.sampleRate*.5,audioCtx.sampleRate);
    const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  }
  return audioCtx;
}
function note(f,t,d,type,vol,dest){
  const o=audioCtx.createOscillator(),g=audioCtx.createGain();
  o.type=type;o.frequency.setValueAtTime(f,t);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+d);
  o.connect(g);g.connect(dest);o.start(t);o.stop(t+d+.02);
}
function hat(t,d,vol,dest){
  const src=audioCtx.createBufferSource(),f=audioCtx.createBiquadFilter(),g=audioCtx.createGain();
  src.buffer=noiseBuf;f.type='highpass';f.frequency.value=7000;
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);
  src.connect(f);f.connect(g);g.connect(dest);src.start(t);src.stop(t+d+.02);
}
function snare(t,dest){
  const src=audioCtx.createBufferSource(),f=audioCtx.createBiquadFilter(),g=audioCtx.createGain();
  src.buffer=noiseBuf;f.type='bandpass';f.frequency.value=1800;
  g.gain.setValueAtTime(.22,t);g.gain.exponentialRampToValueAtTime(.0001,t+.14);
  src.connect(f);f.connect(g);g.connect(dest);src.start(t);src.stop(t+.16);
}
function kick(t,dest){
  const o=audioCtx.createOscillator(),g=audioCtx.createGain();
  o.frequency.setValueAtTime(130,t);o.frequency.exponentialRampToValueAtTime(42,t+.12);
  g.gain.setValueAtTime(.9,t);g.gain.exponentialRampToValueAtTime(.0001,t+.18);
  o.connect(g);g.connect(dest);o.start(t);o.stop(t+.2);
}
function scheduleStep(step,t,dest){
  const s=step%16,bar=Math.floor(step/16)%4,root=MUSIC.base+MUSIC.progs[track][bar];
  if(s===0||s===8)kick(t,dest);
  if(s===4||s===12)snare(t,dest);
  if(s%2===0)hat(t,.035,.06,dest);
  if(s%2===0)note(midiHz(root-(s%4===0?12:0)),t,.2,'sawtooth',.05,dest);
  note(midiHz(root+24+[0,4,7,12][s%4]),t,.11,'triangle',.035,dest);
}
function musicTick(){
  const stepDur=60/MUSIC.bpm/4;
  while(musicNext<audioCtx.currentTime+.15){scheduleStep(musicStep,musicNext,musicGain);musicNext+=stepDur;musicStep++}
}
function startMusic(){
  if(!music||!sound||musicPlaying)return;
  try{
    ensureAudio();
    musicGain=audioCtx.createGain();musicGain.gain.value=.5;musicGain.connect(audioCtx.destination);
    musicNext=audioCtx.currentTime+.05;musicStep=0;musicPlaying=true;
    musicTick();musicTimer=setInterval(musicTick,25);
  }catch{musicPlaying=false}
}
function stopMusic(){
  if(!musicPlaying)return;
  clearInterval(musicTimer);musicPlaying=false;
  const g=musicGain;musicGain=null;
  if(g&&audioCtx)g.gain.setTargetAtTime(0,audioCtx.currentTime,.08);
}

/* ---------- geometria da pista ---------- */
function poly(points,fill){ctx.fillStyle=fill;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fill()}
const segN=()=>Math.round(LAP_LEN[track]/SEG);
// curva de cada segmento (ddx): soma de harmônicos inteiros do comprimento da volta, então fecha
function segCurve(k){
  const n=segN(),tc=tracks[track].curve;
  return tc*.05*(Math.sin(2*Math.PI*2*k/n)+.6*Math.sin(2*Math.PI*5*k/n+1.1)+.3*Math.sin(2*Math.PI*9*k/n+2.3));
}
// altura de cada segmento (Y): ondulações periódicas por volta
function segHeight(k){
  const n=segN();
  return HILL[track]*(Math.sin(2*Math.PI*3*k/n+.4)+.25*Math.sin(2*Math.PI*6*k/n+1.9));
}
// inclinação acumulada por volta (sem deriva: média removida, então a pista fecha)
let _dxCache={track:-1,part:null,mean:0};
function dxInfo(){
  if(_dxCache.track===track)return _dxCache;
  const n=segN(),part=new Float64Array(n);
  let acc=0;
  for(let k=0;k<n;k++){acc+=segCurve(k);part[k]=acc}
  let mean=0;for(let k=0;k<n;k++)mean+=part[k];mean/=n;
  _dxCache={track,part,mean};
  return _dxCache;
}
function dxAt(k){
  const info=dxInfo(),n=info.part.length;
  return info.part[((k%n)+n)%n]-info.mean;
}
// tabelas do quadro: lateral acumulada X e altura relativa à do carro, a cada segmento à frente
let roadTab={NJ:0,fr:0,X:null,Hh:null};
function buildRoadTables(){
  const S=active?race:idleS,b=Math.floor(S/SEG),fr=S-b*SEG,NJ=Math.ceil(1400/SEG)+1;
  const X=new Float64Array(NJ+1),Hh=new Float64Array(NJ+1);
  const h0=segHeight(b);
  let x=0;
  for(let j=1;j<=NJ;j++){
    const dx=dxAt(b+j);               // inclinação acumulada até este segmento (soma das curvas ddx)
    x+=dx*SEG;                         // a posição lateral acumula a inclinação, segmento a segmento
    X[j]=x*CSCALE;
    Hh[j]=segHeight(b+j)-h0;          // altura relativa à do carro (Y)
  }
  roadTab={NJ,fr,X,Hh};
}
function tabAt(arr,d){
  const f=(d+roadTab.fr)/SEG;
  const i=Math.max(0,Math.min(roadTab.NJ-1,Math.floor(f)));
  const q=Math.max(0,Math.min(1,f-i));
  return arr[i]*(1-q)+arr[i+1]*q;
}
const hAt=d=>tabAt(roadTab.Hh,d), XAt=d=>tabAt(roadTab.X,d);
// linha da tela de uma profundidade z (0..1): altura da pista nessa distância desloca a linha
function roadY(z){
  return H*HZ+H*ROAD_H*z*(1-hAt(ROW_A/Math.max(z,.02))/CAM_H);
}
function roadPoint(y){
  const Y=(y-H*HZ)/(H*ROAD_H);
  let u=Y;
  for(let it=0;it<3;it++){
    const h=hAt(ROW_A/Math.max(u,.02));
    u=Y/Math.max(.2,1-h/CAM_H);           // Y = u*(1 - altura/câmera): resolve a profundidade da linha
  }
  u=clamp(u,.01,1.6);
  const d=ROW_A/u;
  const center=W*.5+XAt(d)*W*.3*u;        // curva acumulada até esta distância
  const half=W*(.045+u*.48);
  return {center,half,t:u,d};
}

/* ---------- câmera ---------- */
function stepCamera(dt,tz,tx){
  cam.zoom+=(tz-cam.zoom)*Math.min(1,dt*3);
  cam.x+=(tx-cam.x)*Math.min(1,dt*4);
  cam.kick=Math.max(0,cam.kick-dt*.8);
}
// o mundo é desenhado em torno do carro: zoom acompanha velocidade/nitro, deslocamento lateral acompanha a direção
function beginWorld(){
  const py=playerY(),amp=(speed/topSpeed())*1.8+impact*4;
  const sx=(Math.sin(frame*.9)+Math.sin(frame*2.3)*.6)*amp*.5;
  const sy=Math.sin(frame*1.1)*amp*.35;
  ctx.save();ctx.translate(W/2+cam.x+sx,py+sy);ctx.scale(cam.zoom,cam.zoom);ctx.translate(-W/2,-py);
}
function endWorld(){ctx.restore()}

/* ---------- desenho ---------- */
function flames(w,h){
  const L=h*(.32+Math.random()*.14);
  for(const s of [-1,1]){
    const x=s*w*.285,y=h*.34;
    const g=ctx.createLinearGradient(0,y,0,y+L);
    g.addColorStop(0,'#fff6c2');g.addColorStop(.35,'#ffb12e');g.addColorStop(1,'rgba(255,60,20,0)');
    ctx.fillStyle=g;ctx.beginPath();
    ctx.moveTo(x-w*.045,y);ctx.quadraticCurveTo(x,y+L*1.25,x+w*.045,y);ctx.fill();
  }
}
function brakeGlow(w,h){
  for(const s of [-1,1]){
    const x=s*w*.3,y=h*.02,r=w*.11;
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba(255,60,60,.85)');g.addColorStop(1,'rgba(255,60,60,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
}
function drawCar(x,y,w,c,o={}){
  const h=w/RATIO,im=sprites[c];
  ctx.save();
  // sombra no asfalto, fora da rotação para não girar com a carroceria
  ctx.fillStyle='rgba(0,0,0,.42)';
  ctx.beginPath();ctx.ellipse(x,y+h*.43,w*.46,h*.075,0,0,Math.PI*2);ctx.fill();
  ctx.translate(x,y+(o.bob||0));
  ctx.rotate(o.lean||0);
  if(o.nitro)flames(w,h);
  if(im&&im.complete&&im.naturalWidth)ctx.drawImage(im,-w/2,-h/2,w,h);
  else{ctx.fillStyle=c;ctx.fillRect(-w*.4,-h*.4,w*.8,h*.8)}
  if(o.brake)brakeGlow(w,h);
  ctx.restore();
}
function drawScenery(p,y){
  const t=p.t;
  ctx.fillStyle=tracks[track].ground;ctx.fillRect(0,y,W,Math.max(1,H-y));
  const horizon=H*HZ;
  ctx.fillStyle=track===1?'#17243b':track===2?'#a66c3f':'#377b89';
  for(let k=0;k<7;k++){
    const xx=((k*W/5+dist*.025)%(W+120))-60;
    const hh=(track===2?35:70)+Math.sin(k*8)*25;
    poly([[xx-90,horizon+10],[xx,horizon-hh],[xx+85,horizon+8]],ctx.fillStyle);
  }
  for(const side of [-1,1]){
    const xx=p.center+side*(p.half+W*.07),scale=.35+t*1.5;
    poly([[xx-15*scale,y],[xx,y-60*scale],[xx+15*scale,y]],track===2?'#73502f':'#234e3b');
    ctx.fillStyle='#426c3c';ctx.beginPath();ctx.arc(xx,y-55*scale,18*scale,0,Math.PI*2);ctx.fill();
  }
}

/* ---------- cenários de fundo em pixel art (gerados no código, sem arquivos de terceiros) ---------- */
const PX=4;                       // tamanho de cada pixel do cenário (px de tela)
let bgCache={key:'',canvas:null,pw:0};
function rngSeed(seed){let v=seed>>>0;return()=>{v=(v*1664525+1013904223)>>>0;return v/4294967296}}
function px(g,x,y,w,h,c){g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.max(1,Math.round(w)),Math.max(1,Math.round(h)))}
// cadeia de picos em grade de pixels; topo claro para neve/luz
function peaks(g,r,pw,baseY,hMin,hMax,col,top){
  const pts=[];let x=-4;
  while(x<=pw+4){pts.push([x,baseY-(hMin+r()*(hMax-hMin))]);x+=8+r()*18}
  for(let i=0;i<pts.length-1;i++){
    const [x1,y1]=pts[i],[x2,y2]=pts[i+1];
    for(let q=Math.floor(x1);q<x2;q++){
      const y=Math.round(y1+(y2-y1)*((q-x1)/(x2-x1)));
      px(g,q,y,1,baseY-y,col);
      if(top&&baseY-y>hMin+(hMax-hMin)*.55)px(g,q,y,1,3,top);
    }
  }
}
function cloud(g,r,x,y,s,c,shade){
  for(let k=0;k<5;k++){const w=(6+r()*8)*s,h=(3+r()*3)*s;px(g,x+k*5*s+r()*3*s,y-r()*2*s,w,h,c)}
  px(g,x,y+3*s,28*s,2*s,shade);
}
function pines(g,r,pw,baseY,col,hMin,hMax){
  for(let x=0;x<pw;x+=3+Math.floor(r()*5)){
    const h=hMin+r()*(hMax-hMin);
    for(let k=0;k<h;k+=2){const w=(h-k)*.35;px(g,x-w/2,baseY-h+k,w,2,col)}
    px(g,x,baseY-h,1,1,col);
  }
}
// desenho por pista: 0 COSTA (montanhas diurnas), 1 SERRA (noturna com lua), 2 DESERTO (dunas), 3 CIRCUITO (cidade diurna)
function paintBackdrop(g,t,pw,ph){
  const r=rngSeed(7+t*131);
  const sky=g.createLinearGradient(0,0,0,ph);
  const palettes=[
    {sky:['#4aa8ea','#bfe6fb'],far:'#8fb6d6',mid:'#5a86b0',snow:'#ffffff',hill:'#4fa35a',tree:'#2f6f3d'},
    {sky:['#070b22','#1c2a5a'],far:'#1f3d4a',mid:'#2b5f63',snow:'#cfe9d8',hill:'#17302f',tree:'#0a1619'},
    {sky:['#e8763a','#ffd98c'],far:'#d98a4a',mid:'#c06f3a',snow:'#ffe7b0',hill:'#b86a33',tree:'#4c7a3a'},
    {sky:['#58b8ef','#e6f6ff'],far:'#8d9bb0',mid:'#6c7a92',snow:'#b8c4d6',hill:'#55606e',tree:'#3a4450'}
  ][t];
  sky.addColorStop(0,palettes.sky[0]);sky.addColorStop(1,palettes.sky[1]);
  g.fillStyle=sky;g.fillRect(0,0,pw,ph);
  if(t===1){                                   // noturna: estrelas e lua
    for(let i=0;i<60;i++)px(g,r()*pw,r()*ph*.6,1,1,'#f4f1d6');
    px(g,pw*.78,ph*.12,ph*.22,ph*.22,'#f2f0d8');
    for(let i=0;i<5;i++)px(g,pw*.78+r()*ph*.2,ph*.12+r()*ph*.2,2,2,'#c9c7aa');
  }
  if(t===2){px(g,pw*.2,ph*.12,ph*.14,ph*.14,'#ffe9a8')}   // sol do deserto
  if(t===0||t===2){
    cloud(g,r,pw*.1,ph*.18,2,'#ffffff','#d6e9f7');
    cloud(g,r,pw*.6,ph*.12,2,'#ffffff','#d6e9f7');
  }
  if(t===3){                                   // cidade: prédios em grade de pixels
    let x=0;
    while(x<pw){
      const w=6+r()*12,h=ph*(.25+r()*.45);
      const col=r()<.2?'#e7bd43':(r()<.5?palettes.far:palettes.mid);
      px(g,x,ph-h,w,h,col);
      for(let wy=ph-h+3;wy<ph-6;wy+=4)for(let wx=x+2;wx<x+w-2;wx+=4)if(r()<.5)px(g,wx,wy,2,2,'#e8f1ff');
      x+=w+1;
    }
  }else{
    peaks(g,r,pw,ph*.72,ph*.28,ph*.55,palettes.far,null);
    peaks(g,r,pw,ph*.8,ph*.18,ph*.42,palettes.mid,palettes.snow);
  }
  if(t===1)pines(g,r,pw,ph*.92,palettes.tree,ph*.08,ph*.16);
  if(t===0){px(g,0,ph*.84,pw,ph*.2,palettes.hill);pines(g,r,pw,ph*.9,palettes.tree,ph*.04,ph*.1)}
  if(t===2){peaks(g,r,pw,ph*.92,ph*.04,ph*.14,palettes.mid,null);
    for(let i=0;i<3;i++){const cx=pw*(.15+i*.3);px(g,cx,ph*.8,3,ph*.14,palettes.tree);px(g,cx-3,ph*.84,3,2,palettes.tree);px(g,cx+3,ph*.78,3,2,palettes.tree)}}
  if(t===3)px(g,0,ph*.9,pw,ph*.1,palettes.hill);
}
// cenário em duas larguras de tela, rolando com a distância e com a direção do carro
function drawBackdrop(){
  const hTop=Math.max(1,Math.floor(H*HZ));
  const key=track+'|'+W+'|'+hTop;
  if(bgCache.key!==key){
    const pw=Math.ceil(W*2/PX),ph=Math.ceil(hTop/PX);
    const c=document.createElement('canvas');c.width=pw;c.height=ph;
    paintBackdrop(c.getContext('2d'),track,pw,ph);
    bgCache={key,canvas:c,pw};
  }
  const S=active?race:idleS;
  const off=((S*.12+playerX*W*.08)%W+W)%W;
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(bgCache.canvas,-off,0,bgCache.pw*PX,hTop);
  ctx.restore();
}

function drawRoad(){
  const tr=tracks[track];
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,tr.sky[0]);g.addColorStop(1,tr.sky[1]);
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  drawBackdrop();
  const S=active?race:idleS;               // distância percorrida: as marcações descem na tela
  for(let y=H*HZ;y<H+8;y+=5){
    const p=roadPoint(y),q=roadPoint(Math.min(H,y+6));
    const d=p.d;
    drawScenery(p,y);
    poly([[p.center-p.half,y],[p.center+p.half,y],[q.center+q.half,y+6],[q.center-q.half,y+6]],tr.road);
    const edge=p.half*.035;
    poly([[p.center-p.half,y],[p.center-p.half+edge,y],[q.center-q.half+edge,y+6],[q.center-q.half,y+6]],'#e8e8e6');
    poly([[p.center+p.half-edge,y],[p.center+p.half,y],[q.center+q.half,y+6],[q.center+q.half-edge,y+6]],'#e8e8e6');
    const dash=((d+S)%DASH_P+DASH_P)%DASH_P;
    if(dash<DASH_P*.5&&p.t>.1){const lw=p.half*.018;poly([[p.center-lw,y],[p.center+lw,y],[q.center+lw,y+6],[q.center-lw,y+6]],'#f5f2dd')}
    const curb=((d+S)%CURB_P+CURB_P)%CURB_P;
    if(curb<CURB_P*.5){poly([[p.center-p.half-edge*2,y],[p.center-p.half-edge,y],[q.center-q.half-edge,y+6],[q.center-q.half-edge*2,y+6]],'#e34c4c')}
  }
  // postes laterais fixos no mundo: crescem e descem na tela como o resto da pista
  for(let k=0;k<6;k++){
    const dd=((k*POST_SP-S)%POST_SPAN+POST_SPAN)%POST_SPAN+ROW_A;
    const t=ROW_A/dd;
    if(t<.05||t>1)continue;
    const y=roadY(t),p=roadPoint(y),side=k%2?1:-1;
    const x=p.center+side*(p.half*1.12+W*.02),s=.25+t*.9;
    ctx.fillStyle='#e7bd43';ctx.fillRect(x-8*s,y-24*s,16*s,15*s);
    ctx.fillStyle='#242c31';ctx.font=`bold ${12*s}px sans-serif`;ctx.fillText('›',x-4*s,y-13*s);
  }
}

/* ---------- tráfego e adversários ---------- */
// z: 0 = horizonte, 1 = câmera. Quanto maior z, mais perto do carro do jogador (PLAYER_Z).
// faixa sem carro em volta (mesma faixa e profundidade até ~um carro de distância); null se não houver
function freeLane(z,self){
  const others=[...traffic,...rivals].filter(o=>o!==self);
  const opts=LANES.filter(L=>!others.some(o=>Math.abs(o.lane-L)<.3&&Math.abs(o.z-z)<.36));
  return opts.length?opts[Math.floor(Math.random()*opts.length)]:null;
}
// tráfego em ritmo de cruzeiro: velocidade próxima à do jogador
function newCar(z,lane){
  return{z,lane,v:150+Math.random()*50,c:TRAFFIC_COLORS[Math.floor(Math.random()*TRAFFIC_COLORS.length)],hit:false};
}
let spawnT=0;
function resetTraffic(){traffic=[];spawnT=.6}
// adversários: avançam em distância de corrida; a posição na tela depende da diferença para o jogador
function resetRivals(){
  rivals=[];
  for(let i=0;i<RIVALS;i++){
    // faixas se alternam e cada carro fica a 60 m do anterior: mesma faixa fica a 180 m (sem sobreposição)
    const b=LANES[i%3],d=40+60*i;
    rivals.push({k:'r'+i,name:RIVAL_NAMES[i],d,v:0,target:(182+(i%5)*4+level*4)*(.97+Math.random()*.06),
      base:b,lane:b,ph:Math.random()*6,t:0,z:PLAYER_Z-d/VIEW_DIST,hit:false,cool:0,rival:true,
      c:TRAFFIC_COLORS[i%TRAFFIC_COLORS.length]});
  }
}
// tráfego: colisão (-25% de velocidade, conta na pontuação).
// adversário: contato leve (-10%), sem penalidade de pontuação: evita muro intransponível com 3 carros lado a lado.
// intensidade: velocidade de aproximação (km/h relativos) mapeada para 0.25..1
// tráfego: perde até 45% da velocidade; adversário: encontrão, até 20%. Empurra o carro para fora da faixa.
// caixa de um carro na pista: x em pixels, w/h do sprite e profundidade z
function carBox(z,off){
  const y=roadY(z),p=roadPoint(y),w=carWidthAt(z);
  return {x:p.center+off*p.half,w,zh:.2*w/(H*ROAD_H),z};   // zh: meia-profundidade da pegada no chão
}
// contato do jogador com um carro: null, 'frontal' (carro à frente), 'traseira' (carro atrás) ou 'lateral'
function contactOf(z,lane){
  const A=carBox(PLAYER_Z,playerX*PLAYER_OFF),B=carBox(z,lane);
  const dx=Math.abs(A.x-B.x);
  const wHalf=(A.w+B.w)/2*LAT_OVERLAP;
  const zHalf=(A.zh+B.zh)*CAR_OVERLAP;
  const dz=Math.abs(PLAYER_Z-z);
  if(dx>=wHalf||dz>=zHalf)return null;
  const penX=(wHalf-dx)/wHalf,penZ=(zHalf-dz)/zHalf;
  if(penX<=penZ)return 'lateral';
  return z<PLAYER_Z?'frontal':'traseira';
}
// resposta física por tipo: frontal freia, traseira empurra, lateral raspa e desloca para fora da faixa
// frontal: penaliza (colisão de tráfego custa velocidade e pontos); lateral e traseira: toque, sem penalidade de pontos
function collide(o,kind,closing){
  if(grace>0)return;
  const I=clamp(closing/160,.25,1);
  impact=Math.max(impact,I);
  cam.kick=.02+.05*I;flash=.1+.15*I;
  spawnSparks(I);
  if(kind==='lateral'){
    const side=Math.sign(playerX*PLAYER_OFF-o.lane)||(playerX>=0?1:-1);
    playerX=clamp(playerX+side*.15*I,-1.2,1.2);
    speed*=1-.05*I;hits++;
    beep(o.rival?180:110,.1);
    toast(o.rival?'RASPADA (ADVERSÁRIO)':'RASPADA');
  }else if(kind==='traseira'){
    speed+=25*I;hits++;
    beep(o.rival?180:110,.1);
    toast(o.rival?'TOQUE NA TRASEIRA':'BATIDA NA TRASEIRA');
  }else{
    if(o.rival){speed*=1-.2*I;beep(180,.12);toast('CONTATO FRONTAL');return}
    speed*=1-.45*I;crashes++;beep(90,.12);toast('COLISÃO FRONTAL');
  }
}
// cada carro registra no máximo um contato por aproximação, e toques repetidos são espaçados em 1 s
function checkContacts(list,dt){
  for(const o of list){
    o.cool=Math.max(0,(o.cool||0)-dt);
    const k=contactOf(o.z,o.lane);
    if(k&&!o.hit&&o.cool<=0){
      const rel=k==='traseira'?o.v-speed:speed-o.v;
      collide(o,k,Math.max(40,rel));
      if(k!=='frontal')o.cool=1;
    }
    o.hit=!!k;
  }
}
function spawnSparks(I){
  const p=roadPoint(playerY()),w=playerWidth();
  const cx=p.center+playerX*p.half*PLAYER_OFF,cy=playerY()+w/RATIO*.4;
  const n=Math.round(12+20*I);
  for(let i=0;i<n;i++)sparks.push({x:cx+(Math.random()-.5)*w*.5,y:cy,vx:(Math.random()-.5)*280,vy:-(90+Math.random()*220),life:.35+Math.random()*.3});
}
function stepSparks(dt){
  sparks=sparks.filter(q=>(q.life-=dt)>0);
  for(const q of sparks){q.vy+=520*dt;q.x+=q.vx*dt;q.y+=q.vy*dt}
}
function drawSparks(){
  ctx.save();
  for(const q of sparks){ctx.globalAlpha=Math.min(1,q.life*3);ctx.fillStyle=q.life>.3?'#fff4a0':'#ff9a2e';ctx.fillRect(q.x,q.y,4,4)}
  ctx.restore();
}
// vinheta de velocidade: escurece as bordas conforme a velocidade sobe
function drawVignette(k){
  if(k<=0)return;
  const g=ctx.createRadialGradient(W/2,H*.55,Math.min(W,H)*.35,W/2,H*.55,Math.max(W,H)*.75);
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(0,0,0,${(.55*k).toFixed(3)})`);
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
}
// tráfego: avança/recua conforme a velocidade; sai da tela quando recua ao horizonte ou fica para trás;
// novos carros nascem no horizonte, apenas em faixa livre (sem sobreposição)
function moveTraffic(dt){
  for(const a of traffic)a.z+=(speed-a.v)*.0016*dt;   // jogador mais rápido: o carro à frente se aproxima (z cresce)
  traffic=traffic.filter(a=>a.z>=.03&&a.z<=PLAYER_Z+.25);
  spawnT-=dt;
  if(spawnT<=0&&traffic.length<3){
    const lane=freeLane(.035,null);
    if(lane!==null){traffic.push(newCar(.035,lane));spawnT=1.2+Math.random()*1.2}
    else spawnT=.25;
  }
}
function updateRivals(dt){
  for(const r of rivals){
    r.v=Math.min(r.target,r.v+90*dt);
    r.d+=r.v*dt*M_PER_UNIT;
    r.t+=dt;
    r.lane=r.base+Math.sin(r.t*.8+r.ph)*.08;
    r.z=PLAYER_Z-(r.d-race)/VIEW_DIST;
  }
}
function drawTraffic(part){
  [...traffic,...rivals]
    .filter(a=>a.z>.03&&(part==='front'?a.z<=PLAYER_Z:(a.z>PLAYER_Z&&a.z<=PLAYER_Z+.25)))
    .sort((a,b)=>a.z-b.z)
    .forEach(a=>{
      const y=roadY(a.z),p=roadPoint(y);
      const x=p.center+a.lane*p.half,w=carWidthAt(a.z);
      drawCar(x,y,w,a.c);
    });
}
// linhas de velocidade: partem do horizonte e crescem em direção às laterais, como na referência
function drawSpeedLines(k){
  if(k<=0)return;
  const vx=W/2,vy=H*HZ;
  ctx.save();ctx.strokeStyle=`rgba(255,255,255,${Math.min(.5,k*.45)})`;ctx.lineWidth=2;
  for(let i=0;i<26;i++){
    const p=((i*.0713+dist*.00031)%1);
    const ang=(i%2?1:-1)*(.25+(i*.37)%.5);
    const r0=W*.08+p*W*.2, r1=r0+W*.16*k*(.4+p);
    const x0=vx+Math.cos(ang)*r0*1.6, y0=vy+Math.sin(ang)*r0*.9+p*0;
    const x1=vx+Math.cos(ang)*r1*1.6, y1=vy+Math.sin(ang)*r1*.9;
    if(y0>H)continue;
    ctx.beginPath();ctx.moveTo(x0,Math.max(vy,y0));ctx.lineTo(x1,Math.min(H,y1));ctx.stroke();
  }
  ctx.restore();
}
// retrovisor: adversários que já passaram do jogador aparecem como marcadores com a distância
function drawMirror(){
  const mw=Math.min(W*.22,170),mh=40,mx=W/2-mw/2,my=44;
  const behind=rivals.filter(r=>race-r.d>0&&race-r.d<=MIRROR_DIST);
  ctx.save();
  ctx.fillStyle='rgba(7,23,43,.85)';ctx.fillRect(mx,my,mw,mh);
  ctx.strokeStyle=behind.some(r=>race-r.d<40)?'#ff5a5a':'#56c7ff';ctx.lineWidth=2;ctx.strokeRect(mx,my,mw,mh);
  ctx.fillStyle='#a9dfff';ctx.font='bold 9px system-ui,Arial';ctx.textAlign='left';ctx.fillText('ATRÁS',mx+4,my+11);
  ctx.beginPath();ctx.rect(mx,my,mw,mh);ctx.clip();
  for(const r of behind){
    const back=race-r.d,t=back/MIRROR_DIST;
    const y=my+mh-7-(mh-16)*t;
    const x=mx+mw/2+r.lane*mw*.4;
    const sz=5+(1-t)*4;
    ctx.fillStyle=r.c;ctx.fillRect(x-sz,y-sz*.6,sz*2,sz*1.2);
    ctx.fillStyle='#fff';ctx.font='8px system-ui,Arial';ctx.fillText(Math.round(back)+'m',x,y-sz*.6-2);
  }
  ctx.restore();
}
function drawPlayer(top,boosting){
  const p=roadPoint(playerY());
  const shake=0;
  drawCar(p.center+playerX*p.half*PLAYER_OFF+shake,playerY(),playerWidth(),color,{
    lean,bob:Math.sin(frame*.4)*(speed/top)*2.5,nitro:boosting,brake:keys.brake
  });
}

/* ---------- simulação ---------- */
function hud(){
  $('speedVal').textContent=String(Math.round(speed*1.25)).padStart(3,'0');
  $('nitro').style.width=(burstT/nitroSeconds()*100)+'%';
  $('nitroCount').textContent='N2O ×'+charges;
  $('gearLbl').textContent=gearManual?'MARCHA '+gear:'AUTO:'+gear;
  $('progress').style.width=Math.min(100,race/totalDist()*100)+'%';
  $('lapLabel').textContent='VOLTA '+lapOf()+'/'+LAPS;
  $('place').textContent=place()+'º / '+(rivals.length+1);
}
function update(dt){
  buildRoadTables();
  const top=topSpeed();
  // N2O: cada toque gasta uma carga e libera um impulso de duração fixa
  if(keys.nitro&&!nitroPrev&&charges>0&&burstT<=0&&speed>35){charges--;burstT=nitroSeconds();toast('N2O • '+charges+' restantes')}
  nitroPrev=keys.nitro;
  burstT=Math.max(0,burstT-dt);
  const boosting=burstT>0;
  // câmbio automático troca sozinho; no manual, o jogador troca
  if(!gearManual){
    shiftT-=dt;
    if(shiftT<=0){
      if(gear<5&&speed>GEAR_CAP[gear-1]*.96){gear++;shiftT=.35}
      else if(gear>1&&speed<GEAR_CAP[gear-2]*.8){gear--;shiftT=.35}
    }
  }
  // teto de velocidade suavizado: sobe rápido com o N2O e desce gradualmente ao fim da carga (sem degrau)
  const capTarget=boosting?top*1.2:Math.min(top,GEAR_CAP[gear-1]);
  capS+=(capTarget-capS)*Math.min(1,dt*(capTarget>capS?3:1.2));
  const maxS=capS;
  const cap=maxS;
  const accel=keys.gas?155*GEAR_F[gear-1]:0,brake=keys.brake?220:0;
  speed+=(accel-brake-speed*.72)*dt;
  if(boosting&&speed>35)speed+=105*dt;      // aceleração progressiva (antes era um salto de 190)
  if(speed>cap)speed-=(speed-cap)*Math.min(1,40*dt);   // limitador de rotação: a marcha segura a velocidade no limite
  speed=clamp(speed,0,maxS);

  const steer=(keys.right?1:0)-(keys.left?1:0);
  const grip=.4+.6*(speed/top);
  if(steer)playerX+=steer*dt*2.4*grip;
  else playerX*=Math.pow(.5,dt);   // retorno suave ao centro: meia-vida de 1 s (permite manter a faixa)
  playerX=clamp(playerX,-1.2,1.2);
  lean+=(steer*.06*clamp(speed/120,0,1)-lean)*Math.min(1,dt*10);

  grace=Math.max(0,grace-dt);
  impact=Math.max(0,impact-dt*2.5);
  stepSparks(dt);
  dist+=speed*dt*2.6;           // distância visual (scroll do cenário)
  race+=speed*dt*M_PER_UNIT;    // distância de corrida em metros
  moveTraffic(dt);
  updateRivals(dt);
  checkContacts([...traffic,...rivals],dt);

  stepCamera(dt,1+.16*(speed/top)+(boosting?.1:0)+cam.kick,-playerX*W*.012);
  beginWorld();
  drawRoad();
  drawSpeedLines(clamp((speed-72)/(top-72),0,1)+(boosting?.4:0));
  drawTraffic('front');
  drawPlayer(top,boosting);
  drawTraffic('back');
  endWorld();
  if(rivals.length)drawMirror();

  drawVignette(clamp((speed/top-.6)/.4,0,1)*.9+(boosting?.2:0));
  drawSparks();
  if(flash>0){ctx.fillStyle=`rgba(255,40,40,${flash*.5})`;ctx.fillRect(0,0,W,H);flash=Math.max(0,flash-dt*2)}
  hud();
  const lap=lapOf();
  if(lap!==curLap){curLap=lap;toast(lap===LAPS?'ÚLTIMA VOLTA':'VOLTA '+lap+'/'+LAPS)}
  if(race>=totalDist())finishRace();
}
function idle(dt){
  buildRoadTables();
  dist+=dt*60;idleS+=dt*60;
  rivals=[];
  lean*=Math.pow(.02,dt);
  moveTraffic(dt);
  stepCamera(dt,1,0);
  beginWorld();
  drawRoad();drawTraffic('front');drawPlayer(topSpeed(),false);drawTraffic('back');
  endWorld();
}
function finishRace(){
  active=false;resetKeys();stopMusic();
  const p=place(),n=rivals.length+1;
  const reward=REWARD[p-1]||REWARD[REWARD.length-1];
  const score=Math.max(0,Math.round(totalDist()+speed*5-crashes*60+(n-p)*100));
  credits+=reward;
  let unlockMsg='',champMsg='';
  if(champ&&!champ.done){
    const order=[{k:'player',d:race}].concat(rivals.map(r=>({k:r.k,d:r.d})));
    order.sort((a,b)=>b.d-a.d);
    order.forEach((e,i)=>{champ.pts[e.k]=(champ.pts[e.k]||0)+POINTS[i]});
    champ.round++;
    const pts=champ.pts.player;
    champMsg=` • Campeonato +${POINTS[p-1]||0} (total ${pts})`;
    if(champ.round>=tracks.length){
      champ.done=true;
      const top=Math.max(...Object.values(champ.pts));
      if(champ.pts.player===top){credits+=CHAMP_BONUS;champMsg+=' • CAMPEÃO! +'+CHAMP_BONUS+' créditos'}
      else champMsg+=' • Campeonato encerrado'
    }
  }else if(p===1&&!champ&&track===unlocked&&unlocked<tracks.length-1){unlocked++;unlockMsg=' • Nova pista: '+tracks[unlocked].name}
  best=Math.max(best,score);
  localStorage.setItem('r2best',best);
  save();
  race=totalDist();hud();
  $('controls').style.display='none';$('quit').hidden=true;
  $('resultTitle').textContent=p===1?'🏆 VITÓRIA':'🏁 CORRIDA CONCLUÍDA';
  $('resultText').textContent=`Chegada: ${p}º de ${n} • Colisões: ${crashes} • Toques: ${hits} • Pontuação: ${score} • Recorde: ${best} • +${reward} créditos${unlockMsg}${champMsg}`;
  $('retry').textContent=champ?(champ.done?'VER CLASSIFICAÇÃO':'PRÓXIMA ETAPA'):'CORRER NOVAMENTE';
  $('changeTrack').disabled=!!champ;
  $('result').classList.remove('hidden');
}
function loop(t){
  const dt=Math.min(.04,(t-last)/1000||0);last=t;frame++;
  if(active)update(dt);else idle(dt);
  requestAnimationFrame(loop);
}

/* ---------- ações ---------- */
function resetKeys(){for(const k in keys)keys[k]=false}
function start(){
  if(champ){track=champ.round;}
  resetKeys();
  dist=0;race=0;curLap=1;speed=0;capS=topSpeed();charges=NITRO_CHARGES;burstT=0;nitroPrev=false;gear=1;shiftT=0;playerX=0;lean=0;crashes=0;hits=0;flash=0;cam.kick=0;
  resetRivals();resetTraffic();grace=2.5;impact=0;sparks=[];
  $('gearBtns').hidden=!gearManual;
  active=true;
  ['menu','result','garagePanel'].forEach(id=>$(id).classList.add('hidden'));
  $('controls').style.display='flex';$('quit').hidden=false;
  beep(420,.08);
  startMusic();
  refreshUI();
}
function quitToMenu(){
  active=false;resetKeys();stopMusic();
  $('controls').style.display='none';$('quit').hidden=true;
  $('menu').classList.remove('hidden');
}
function shiftGear(d){
  if(!gearManual||!active)return;
  const g=clamp(gear+d,1,5);
  if(g===gear)return;
  gear=g;beep(300+g*40,.05);toast('MARCHA '+gear);
}
let toastTimer=0;
function toast(t){
  const el=$('toast');el.textContent=t;el.style.display='block';
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.style.display='none',1600);
}

$('start').onclick=start;
function champTable(){
  if(!champ)return 'Nenhum campeonato em andamento.';
  const names={player:'VOCÊ'};
  RIVAL_NAMES.forEach((n,i)=>names['r'+i]=n);
  const order=Object.keys(names).sort((a,b)=>(champ.pts[b]||0)-(champ.pts[a]||0));
  const etapa=champ.done?'CONCLUÍDO':'ETAPA '+(champ.round+1)+' de '+tracks.length+' • '+tracks[champ.round].name;
  const lines=order.map((k,i)=>(i+1)+'º  '+names[k]+'  —  '+(champ.pts[k]||0)+' pts');
  return etapa+'\n\n'+lines.join('\n')+'\n\nPontos: 1º 10 • 2º 6 • 3º 4 • 4º 2';
}
function showChamp(){
  $('champTable').textContent=champTable();
  $('champGo').hidden=!champ||champ.done;
  $('champNew').hidden=!champ||!champ.done;
  $('champPanel').classList.remove('hidden');
  $('menu').classList.add('hidden');$('result').classList.add('hidden');
}
$('champ').onclick=()=>{if(!champ)newChamp();else showChamp()};
function newChamp(){
  champ={round:0,done:false,pts:Object.fromEntries([['player',0]].concat(RIVAL_NAMES.map((_,i)=>['r'+i,0])))};
  track=0;save();showChamp();
}
$('champNew').onclick=()=>{newChamp()};
$('champGo').onclick=()=>{$('champPanel').classList.add('hidden');start()};
$('champClose').onclick=()=>{$('champPanel').classList.add('hidden');$('menu').classList.remove('hidden')};
$('retry').onclick=()=>{
  if(champ&&champ.done){$('result').classList.add('hidden');showChamp();return}
  start();
};
$('back').onclick=()=>{$('result').classList.add('hidden');$('menu').classList.remove('hidden');refreshUI()};
$('quit').onclick=quitToMenu;
$('changeTrack').onclick=()=>{track=(track+1)%(unlocked+1);save()};
$('sound').onclick=()=>{sound=!sound;if(!sound)stopMusic();save()};
$('gearMode').onclick=()=>{gearManual=!gearManual;if(!gearManual)gear=1;save()};
$('gUp').onclick=()=>shiftGear(1);
$('gDown').onclick=()=>shiftGear(-1);
$('music').onclick=()=>{music=!music;if(!music)stopMusic();else if(active)startMusic();save()};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopMusic();else if(active)startMusic()});
$('garage').onclick=()=>{$('garagePanel').classList.remove('hidden');$('menu').classList.add('hidden');refreshUI()};
$('close').onclick=()=>{$('garagePanel').classList.add('hidden');$('menu').classList.remove('hidden')};
document.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>{color=b.dataset.color;save()});
$('upgrade').onclick=()=>{
  if(level>=MAX_LEVEL){toast('Motor já está no máximo');return}
  const cost=upgradeCost();
  if(credits<cost){toast('Créditos insuficientes: faltam '+(cost-credits));return}
  credits-=cost;level++;save();
  toast('Motor nível '+level+' • vel. máx. '+topKmh()+' km/h');
};
$('upgradeNitro').onclick=()=>{
  if(nitroLv>=MAX_LEVEL){toast('Nitro já está no máximo');return}
  const cost=nitroCost();
  if(credits<cost){toast('Créditos insuficientes: faltam '+(cost-credits));return}
  credits-=cost;nitroLv++;save();
  toast('Nitro nível '+nitroLv+' • duração '+nitroSeconds().toFixed(1)+' s');
};

/* ---------- controles touch ---------- */
document.querySelectorAll('[data-key]').forEach(b=>{
  const k=b.dataset.key;
  b.addEventListener('pointerdown',e=>{
    e.preventDefault();
    if(active)keys[k]=true;
    try{b.setPointerCapture(e.pointerId)}catch{}
  });
  ['pointerup','pointercancel','lostpointercapture'].forEach(ev=>b.addEventListener(ev,()=>{keys[k]=false}));
});

/* ---------- teclado ---------- */
const KEYMAP={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'gas',w:'gas',ArrowDown:'brake',s:'brake',' ':'brake',Shift:'nitro',n:'nitro'};
const keyName=e=>e.key.length===1?e.key.toLowerCase():e.key;
addEventListener('keydown',e=>{
  const n=keyName(e);
  if(!e.repeat&&active&&gearManual){if(n==='e')shiftGear(1);if(n==='q')shiftGear(-1)}
  const k=KEYMAP[n];if(!k)return;e.preventDefault();if(active)keys[k]=true});
addEventListener('keyup',e=>{const k=KEYMAP[keyName(e)];if(k)keys[k]=false});
addEventListener('blur',resetKeys);

/* ---------- PWA ---------- */
let deferredPrompt=null;
const installBtn=$('install');
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;installBtn.hidden=false});
installBtn.onclick=async()=>{
  if(!deferredPrompt)return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice.catch(()=>{});
  deferredPrompt=null;installBtn.hidden=true;
};
addEventListener('appinstalled',()=>{installBtn.hidden=true;deferredPrompt=null});
if('serviceWorker' in navigator&&/^https?:/.test(location.protocol)){
  addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}

load();refreshUI();resetTraffic();
requestAnimationFrame(loop);
})();
