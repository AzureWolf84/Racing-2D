(()=>{'use strict';
const $=id=>document.getElementById(id);
const canvas=$('game'),ctx=canvas.getContext('2d');

/* ---------- constantes ---------- */
const RATIO=458/362;          // proporção real dos sprites (w/h)
const FINISH=1900;            // distância da corrida (m de jogo)
const MAX_LEVEL=5;
const PLAYER_Z=.718;          // profundidade (0..1) da linha do jogador
const VIEW_DIST=500;          // metros de corrida visíveis até o horizonte
const LANES=[-.6,0,.6];       // faixas em deslocamento relativo à meia-largura da pista
const POINTS=[10,6,4,2];      // pontos por colocação no campeonato
const CHAMP_BONUS=400;        // bônus de créditos para quem vence o campeonato
const MIRROR_DIST=200;        // metros atrás visíveis no retrovisor
const M_PER_UNIT=1.25/3.6;    // velocidade interna -> m/s (mesma escala do km/h exibido)
const REWARD=[220,150,100,60];// créditos por colocação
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
let speed=0,dist=0,race=0,playerX=0,nitro=100,lean=0,crashes=0,flash=0;
let track=0,color='#ef4038',level=1,nitroLv=1,unlocked=0,credits=500,sound=true,best=0;
let keys={left:false,right:false,gas:false,brake:false,nitro:false};
let champ=null;              // {round:0..4, done:bool, pts:{player,r0,r1,r2}}
let traffic=[],rivals=[],grace=0;   // grace: segundos sem colisões após a largada
const cam={zoom:1,x:0,kick:0};
const RIVAL_NAMES=['RIVAL 1','RIVAL 2','RIVAL 3'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const topSpeed=()=>250+(level-1)*18;
const topKmh=()=>Math.round(topSpeed()*1.25);
const upgradeCost=()=>level*250;
const nitroCost=()=>nitroLv*200;
const nitroDrain=()=>28*(1-.12*(nitroLv-1));   // consumo por segundo: cai 12% por nível
const nitroSeconds=()=>100/nitroDrain();
const playerY=()=>H*.22+PLAYER_Z*H*.78;
const playerWidth=()=>Math.min(W*.22,H*.3*RATIO);
const place=()=>1+rivals.filter(r=>r.d>race).length;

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
    if(s.champ&&Number.isInteger(s.champ.round)&&s.champ.pts)champ=s.champ;
  }catch{}
  best=Number(localStorage.getItem('r2best'))||0;
}
function save(){
  try{localStorage.setItem('r2save',JSON.stringify({color,level,nitroLv,unlocked,credits,track,sound,champ}))}catch{}
  refreshUI();
}
function refreshUI(){
  const cost=upgradeCost();
  $('credits').textContent=credits;
  $('level').textContent=level;
  $('topSpeed').textContent=topKmh();
  $('sound').textContent='SOM: '+(sound?'LIGADO':'DESLIGADO');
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

/* ---------- geometria da pista ---------- */
function poly(points,fill){ctx.fillStyle=fill;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fill()}
function roadPoint(y){
  const t=(y-H*.22)/(H*.78);
  const curve=Math.sin(dist*.00065+t*2.4)*tracks[track].curve;
  const center=W*.5+curve*W*.25*(t*t)+Math.sin(dist*.00025)*W*.08;
  const half=W*(.045+t*.48);
  return {center,half,t};
}

/* ---------- câmera ---------- */
function stepCamera(dt,tz,tx){
  cam.zoom+=(tz-cam.zoom)*Math.min(1,dt*3);
  cam.x+=(tx-cam.x)*Math.min(1,dt*4);
  cam.kick=Math.max(0,cam.kick-dt*.8);
}
// o mundo é desenhado em torno do carro: zoom acompanha velocidade/nitro, deslocamento lateral acompanha a direção
function beginWorld(){const py=playerY();ctx.save();ctx.translate(W/2+cam.x,py);ctx.scale(cam.zoom,cam.zoom);ctx.translate(-W/2,-py)}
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
  const horizon=H*.22;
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
function drawRoad(){
  const tr=tracks[track];
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,tr.sky[0]);g.addColorStop(1,tr.sky[1]);
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  for(let i=0;i<8;i++){const x=i*W/7;ctx.fillStyle=track===1?'#202b4b':'#7894a6';ctx.fillRect(x,H*.19-(i%3)*10,W/10,H*.12)}
  for(let y=H*.22;y<H+8;y+=5){
    const p=roadPoint(y),q=roadPoint(Math.min(H,y+6));
    drawScenery(p,y);
    poly([[p.center-p.half,y],[p.center+p.half,y],[q.center+q.half,y+6],[q.center-q.half,y+6]],tr.road);
    const edge=p.half*.035;
    poly([[p.center-p.half,y],[p.center-p.half+edge,y],[q.center-q.half+edge,y+6],[q.center-q.half,y+6]],'#e8e8e6');
    poly([[p.center+p.half-edge,y],[p.center+p.half,y],[q.center+q.half,y+6],[q.center+q.half-edge,y+6]],'#e8e8e6');
    if(Math.floor((dist+y*2)/34)%2===0){const lw=p.half*.018;poly([[p.center-lw,y],[p.center+lw,y],[q.center+lw,y+6],[q.center-lw,y+6]],'#f5f2dd')}
    if(Math.floor((dist+y)/24)%2===0){poly([[p.center-p.half-edge*2,y],[p.center-p.half-edge,y],[q.center-q.half-edge,y+6],[q.center-q.half-edge*2,y+6]],'#e34c4c')}
  }
  for(let i=0;i<4;i++){
    const y=H*.3+((i*190+dist*.6)%(H*.8)),p=roadPoint(y),side=i%2?1:-1;
    const x=p.center+side*(p.half+30+y*.08),s=.3+y/H;
    ctx.fillStyle='#e7bd43';ctx.fillRect(x-8*s,y-24*s,16*s,15*s);
    ctx.fillStyle='#242c31';ctx.font=`bold ${12*s}px sans-serif`;ctx.fillText('›',x-4*s,y-13*s);
  }
}

/* ---------- tráfego e adversários ---------- */
// z: 0 = horizonte, 1 = câmera. Quanto maior z, mais perto do carro do jogador (PLAYER_Z).
function newCar(z){
  // tráfego em ritmo de cruzeiro: velocidade próxima à do jogador, para não ser ultrapassado a cada segundo
  return{z,lane:LANES[Math.floor(Math.random()*LANES.length)],v:150+Math.random()*50,
         c:TRAFFIC_COLORS[Math.floor(Math.random()*TRAFFIC_COLORS.length)],hit:false};
}
function resetTraffic(){
  traffic=[];
  for(let i=0;i<3;i++)traffic.push(newCar(.14+i*.25));
}
// adversários: avançam em distância de corrida; a posição na tela depende da diferença para o jogador
function resetRivals(){
  const bases=[-.6,0,.6];
  rivals=bases.map((b,i)=>({k:'r'+i,name:RIVAL_NAMES[i],
    d:20*(i+1),v:0,target:(185+i*5+level*4)*(.97+Math.random()*.06),
    base:b,lane:b,ph:Math.random()*6,t:0,z:PLAYER_Z,hit:false,rival:true,
    c:TRAFFIC_COLORS[i%TRAFFIC_COLORS.length]
  }));
}
// tráfego: colisão (-25% de velocidade, conta na pontuação).
// adversário: contato leve (-10%), sem penalidade de pontuação: evita muro intransponível com 3 carros lado a lado.
function crash(a){
  if(grace>0)return;
  flash=.35;cam.kick=.06;beep(140,.18);
  if(a.rival){speed*=.9;toast('CONTATO');return}
  speed*=.75;crashes++;
  toast('COLISÃO!');
}
function moveTraffic(dt,check){
  for(const a of traffic){
    a.z+=(speed-a.v)*.0016*dt;   // jogador mais rápido: o carro à frente se aproxima (z cresce)
    // recuou ao horizonte ou foi ultrapassado pelo jogador: reaparece à frente
    if(a.z<.03||a.z>PLAYER_Z+.06)Object.assign(a,newCar(.04+Math.random()*.08));
    // uma colisão por sobreposição: só conta de novo depois que o carro sai da zona de contato
    const inside=Math.abs(a.z-PLAYER_Z)<.045&&Math.abs(playerX*.67-a.lane)<.25;
    if(check&&inside&&!a.hit)crash(a);
    a.hit=inside;
  }
}
function updateRivals(dt){
  for(const r of rivals){
    r.v=Math.min(r.target,r.v+90*dt);
    r.d+=r.v*dt*M_PER_UNIT;
    r.t+=dt;
    r.lane=r.base+Math.sin(r.t*.8+r.ph)*.12;
    r.z=PLAYER_Z-(r.d-race)/VIEW_DIST;
    const inside=Math.abs(r.z-PLAYER_Z)<.045&&Math.abs(playerX*.67-r.lane)<.25;
    if(inside&&!r.hit)crash(r);
    r.hit=inside;
  }
}
function drawTraffic(){
  [...traffic,...rivals]
    .filter(a=>a.z>.03&&a.z<=PLAYER_Z+.02)
    .sort((a,b)=>a.z-b.z)
    .forEach(a=>{
      const y=H*.22+a.z*H*.78,p=roadPoint(y);
      const x=p.center+a.lane*p.half*.67,w=W*(.05+a.z*.2);
      drawCar(x,y,w,a.c);
    });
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
  const shake=speed>190?Math.sin(frame*.6)*1.3:0;
  drawCar(p.center+playerX*p.half*.67+shake,playerY(),playerWidth(),color,{
    lean,bob:Math.sin(frame*.4)*(speed/top)*2.5,nitro:boosting,brake:keys.brake
  });
}

/* ---------- simulação ---------- */
function hud(){
  $('speedVal').textContent=String(Math.round(speed*1.25)).padStart(3,'0');
  $('nitro').style.width=nitro+'%';
  $('progress').style.width=Math.min(100,race/FINISH*100)+'%';
  $('place').textContent=place()+'º / '+(rivals.length+1);
}
function update(dt){
  const top=topSpeed();
  const accel=keys.gas?155:0,brake=keys.brake?220:0;
  speed+=(accel-brake-speed*.72)*dt;
  const boosting=keys.nitro&&nitro>0&&speed>35;
  if(boosting){speed+=190*dt;nitro=Math.max(0,nitro-nitroDrain()*dt)}
  else nitro=Math.min(100,nitro+8*dt);
  speed=clamp(speed,0,top);

  const steer=(keys.right?1:0)-(keys.left?1:0);
  const grip=.4+.6*(speed/top);
  if(steer)playerX+=steer*dt*2.4*grip;
  else playerX*=Math.pow(.5,dt);   // retorno suave ao centro: meia-vida de 1 s (permite manter a faixa)
  playerX=clamp(playerX,-1.2,1.2);
  lean+=(steer*.06*clamp(speed/120,0,1)-lean)*Math.min(1,dt*10);

  grace=Math.max(0,grace-dt);
  dist+=speed*dt*2.6;           // distância visual (scroll do cenário)
  race+=speed*dt*M_PER_UNIT;    // distância de corrida em metros
  moveTraffic(dt,true);
  updateRivals(dt);

  stepCamera(dt,1+.05*(speed/top)+(boosting?.035:0)+cam.kick,-playerX*W*.012);
  beginWorld();
  drawRoad();
  drawTraffic();
  drawPlayer(top,boosting);
  endWorld();
  if(rivals.length)drawMirror();

  if(flash>0){ctx.fillStyle=`rgba(255,40,40,${flash*.6})`;ctx.fillRect(0,0,W,H);flash=Math.max(0,flash-dt)}
  hud();
  if(race>=FINISH)finishRace();
}
function idle(dt){
  dist+=dt*60;
  rivals=[];
  lean*=Math.pow(.02,dt);
  moveTraffic(dt,false);
  stepCamera(dt,1,0);
  beginWorld();
  drawRoad();drawTraffic();drawPlayer(topSpeed(),false);
  endWorld();
}
function finishRace(){
  active=false;resetKeys();
  const p=place(),n=rivals.length+1;
  const reward=REWARD[p-1]||REWARD[REWARD.length-1];
  const score=Math.max(0,Math.round(FINISH+speed*5-crashes*60+(n-p)*100));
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
  race=FINISH;hud();
  $('controls').style.display='none';$('quit').hidden=true;
  $('resultTitle').textContent=p===1?'🏆 VITÓRIA':'🏁 CORRIDA CONCLUÍDA';
  $('resultText').textContent=`Chegada: ${p}º de ${n} • Colisões: ${crashes} • Pontuação: ${score} • Recorde: ${best} • +${reward} créditos${unlockMsg}${champMsg}`;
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
  dist=0;race=0;speed=0;nitro=100;playerX=0;lean=0;crashes=0;flash=0;cam.kick=0;
  resetTraffic();resetRivals();grace=2.5;
  active=true;
  ['menu','result','garagePanel'].forEach(id=>$(id).classList.add('hidden'));
  $('controls').style.display='flex';$('quit').hidden=false;
  beep(420,.08);
  refreshUI();
}
function quitToMenu(){
  active=false;resetKeys();
  $('controls').style.display='none';$('quit').hidden=true;
  $('menu').classList.remove('hidden');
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
  champ={round:0,done:false,pts:{player:0,r0:0,r1:0,r2:0}};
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
$('sound').onclick=()=>{sound=!sound;save()};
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
const KEYMAP={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'gas',w:'gas',ArrowDown:'brake',s:'brake',' ':'brake',Shift:'nitro'};
const keyName=e=>e.key.length===1?e.key.toLowerCase():e.key;
addEventListener('keydown',e=>{const k=KEYMAP[keyName(e)];if(!k)return;e.preventDefault();if(active)keys[k]=true});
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
