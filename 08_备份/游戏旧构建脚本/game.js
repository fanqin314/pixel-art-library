/* ================= 像素飞行 · 云端护航（横版跑酷） ================= */
(function(){
"use strict";
try{
const DATAS=DATA.DATAS, IDLE=DATA.IDLE, MAP=DATA.MAP;
const W=960,H=540,S=2;
const cv=document.getElementById('cv'), ctx=cv.getContext('2d');
ctx.imageSmoothingEnabled=false;

const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const rnd=(a,b)=>a+Math.random()*(b-a);
const irnd=(a,b)=>Math.floor(rnd(a,b+1));
function hsh(a,b){ const t=Math.sin(a*127.1+b*311.7)*43758.5453; return t-Math.floor(t); }
function hexA(hex,a){const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
  return 'rgba('+r+','+g+','+b+','+a+')';}
function lum(hex){const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
  return 0.299*r+0.587*g+0.114*b;}

/* ================= 精灵预渲染 ================= */
function bbox(list){
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for(const b of list){if(b[0]<x0)x0=b[0];if(b[0]>x1)x1=b[0];if(b[1]<y0)y0=b[1];if(b[1]>y1)y1=b[1];}
  return {x0,x1,y0,y1};
}
function makeSprite(list,pal){
  const b=bbox(list), w=b.x1-b.x0+1, h=b.y1-b.y0+1;
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  const g=c.getContext('2d');
  for(const p of list){ g.fillStyle=pal[p[2]]; g.fillRect(p[0]-b.x0,p[1]-b.y0,1,1); }
  const accent=pal.reduce((a,h)=>lum(h)>lum(a)?h:a,pal[0]);
  return {cv:c,w:w,h:h,pal:pal,accent:accent};
}
/* 飞行形态（玩家）+ 原素材拖尾（保留原始行列号，供原版拖尾算法使用） */
const MINTAIL=(()=>{ let m=1e9; for(const d of DATAS) for(const b of (d.tail||[])) if(b[0]<m) m=b[0]; return m; })();
function makeHero(d){
  const spr=makeSprite(d.role,d.pal);
  spr.tail=[];
  const colB={};
  let sy=0,n=0;
  for(const b of (d.tail||[])){
    spr.tail.push({col:b[0],row:b[1],c:d.pal[b[2]]});
    const a=colB[b[0]]||(colB[b[0]]=[1e9,-1e9]);
    if(b[1]<a[0])a[0]=b[1]; if(b[1]>a[1])a[1]=b[1];
    sy+=b[1]; n++;
  }
  spr.colB=colB;
  spr.colPix={};
  for(const b of spr.tail) (spr.colPix[b.col]=spr.colPix[b.col]||[]).push(b);
  spr.tspan=Math.max(1,33-MINTAIL);
  spr.rowMid=n?sy/n:14;                /* 拖尾纵向中心行 */
  return spr;
}
/* 原版 hash */
function hsh2(x,y){ const s=Math.sin(x*12.9898+y*78.233)*43758.5453; return s-Math.floor(s); }
/* 原版像素流：像素不断生成 → 消散 → 再生成；外沿明灭、内部实心 */
function pixOnB(b,D,t){
  const w=Math.min(1,Math.max(0,(33-b.col)/D.tspan));
  if(w<0.16) return true;
  const a=D.colB[b.col], hgt=a[1]-a[0]+1;
  const ph=hsh2(b.col*0.413+b.row*1.731+3.1, b.row*0.577+b.col*0.911+7.7);
  const spread=0.5+0.5*Math.sin(t*1.50-b.col*0.42-b.row*0.30+ph*2.2);
  const life=1.30*(0.70+ph*0.70), u=(t/life+ph*7.31)%1;
  if(hgt<=3) return u<(0.42+0.36*spread);
  const e=Math.min(b.row-a[0],a[1]-b.row);
  if(e>=3) return true;
  const base=(e===0?0.58:0.80)*(1-0.26*w);
  return u<base*(0.30+0.70*spread);
}
const HERO=DATAS.map(makeHero);
/* 飞行怪（敌人） */
const FOE=DATAS.map(d=>makeSprite(d.role,d.pal));

/* ================= 音效 ================= */
let AC=null,SOUND=true;
function ac(){ if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){AC=null;}} return AC; }
function tone(f0,f1,dur,type,vol){
  if(!SOUND)return; const a=ac(); if(!a)return;
  const o=a.createOscillator(),g=a.createGain();
  o.type=type||'square'; o.frequency.setValueAtTime(f0,a.currentTime);
  o.frequency.exponentialRampToValueAtTime(Math.max(30,f1),a.currentTime+dur);
  g.gain.setValueAtTime(vol||0.05,a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0008,a.currentTime+dur);
  o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+dur+0.02);
}
const SFX={
  jump(){tone(420,760,0.10,'square',0.04);},
  jet(){tone(220,300,0.06,'sawtooth',0.016);},
  stomp(){tone(760,220,0.12,'square',0.05);},
  coin(){tone(1200,1200,0.06,'triangle',0.055);setTimeout(()=>tone(1800,1800,0.09,'triangle',0.045),60);},
  hurt(){tone(300,90,0.26,'sawtooth',0.085);},
  win(){[660,880,1100,1320].forEach((f,i)=>setTimeout(()=>tone(f,f,0.16,'triangle',0.055),i*120));}
};

/* ================= 关卡生成 ================= */
const GRAV=2400, JUMP=900, RUN=330, DASH=520, JET=2100;
function buildLevel(seed){
  let s=(seed>>>0)||1;
  const R=()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; };
  const L={plats:[],pillars:[],bricks:[],coins:[],boxes:[],foes:[],w:5400,goal:0};
  let x=-200, y=330;
  L.plats.push({x:x,y:y,w:520});
  while(x<L.w-900){
    const gap=170+R()*130;            /* 岛与岛之间 170~300，自由飞行足够 */
    const dy=(R()<0.5?-1:1)*(40+R()*70);
    const ny=clamp(y+dy,190,455);
    x+=gap;
    const w=210+R()*190;
    L.plats.push({x:x,y:ny,w:w});
    /* 悬垂/拔起的石柱：限制通道高度 */
    if(R()<0.55){
      const up=R()<0.5;
      const len=120+R()*150;
      L.pillars.push({x:x-30,w:36,y:up?0:H-len,h:len});
    }
    /* 砖块：往上顶碎，弹出金币 */
    if(R()<0.5) L.bricks.push({x:x+40+R()*(w-110),y:ny-64,w:30,h:16,alive:true});
    /* 金币 */
    const nc=2+Math.floor(R()*3);
    for(let i=0;i<nc;i++)
      L.coins.push({x:x+34+R()*(w-68),y:ny-42-R()*52,got:false,t:R()*6});
    /* 问号箱：碰到补护盾 */
    if(R()<0.55) L.boxes.push({x:x+40+R()*(w-90),y:ny-40,got:false});
    /* 飞行怪 */
    if(R()<0.72){
      const fx=x+60+R()*(w-120);
      L.foes.push({x:fx,y:ny-52,x0:fx-64,x1:fx+64,dir:R()<0.5?-1:1,alive:true,hit:0,ph:R()*6});
    }
    x+=w; y=ny;
  }
  L.plats.push({x:x,y:y,w:L.w-x+260});
  L.goal=x+210;
  for(let i=0;i<5;i++) L.coins.push({x:L.goal-320+i*60,y:y-50-R()*90,got:false,t:i});
  return L;
}

/* ================= 像素小素材 ================= */
const STARSPR=(function(){
  const c=document.createElement('canvas'); c.width=13;c.height=13;
  const g=c.getContext('2d');
  const P=[[6,0],[7,0],[5,1],[6,1],[7,1],[8,1],[4,2],[5,2],[6,2],[7,2],[8,2],[9,2],
           [3,3],[4,3],[5,3],[6,3],[7,3],[8,3],[9,3],[10,3],[1,4],[2,4],[3,4],[4,4],
           [5,4],[6,4],[7,4],[8,4],[9,4],[10,4],[11,4],[5,5],[6,5],[7,5],[8,5],
           [5,6],[6,6],[7,6],[5,7],[6,7],[7,7],[4,8],[8,8],[3,9],[9,9]];
  g.fillStyle='#F27BB8';
  for(const p of P) g.fillRect(p[0]-1,p[1],2,2);
  g.fillStyle='#FFD9EC';
  g.fillRect(5,3,2,2); g.fillRect(4,4,2,2);
  return c;
})();
const BOXSPR=(function(){
  const c=document.createElement('canvas'); c.width=18;c.height=18;
  const g=c.getContext('2d');
  g.fillStyle='#F5C542'; g.fillRect(0,0,18,18);
  g.fillStyle='#FFE38A'; g.fillRect(0,0,18,4); g.fillRect(0,0,4,18);
  g.fillStyle='#C99A1F'; g.fillRect(0,14,18,4); g.fillRect(14,0,4,18);
  g.fillStyle='#3A2A08'; g.font='bold 13px monospace'; g.textAlign='center'; g.textBaseline='top';
  g.fillText('?',6,1);
  return c;
})();
const RABBIT=(function(){
  const c=document.createElement('canvas'); c.width=15;c.height=19;
  const g=c.getContext('2d');
  g.fillStyle='#F2EEF6'; g.fillRect(4,0,2,7); g.fillRect(9,0,2,7);   /* 耳 */
  g.fillStyle='#F7B8C8'; g.fillRect(5,1,1,5); g.fillRect(10,1,1,5);
  g.fillStyle='#FFFFFF'; g.fillRect(4,4,7,6);                        /* 头 */
  g.fillStyle='#F4F0F6'; g.fillRect(3,9,9,7);                        /* 身 */
  g.fillStyle='#FFFFFF'; g.fillRect(3,9,9,3);
  g.fillStyle='#E03A5B'; g.fillRect(5,6,2,2); g.fillRect(9,6,2,2);     /* 眼 */
  g.fillStyle='#B98AA0'; g.fillRect(6,9,3,1);                        /* 嘴 */
  g.fillStyle='#FFFFFF'; g.fillRect(2,15,4,3); g.fillRect(9,15,4,3);  /* 脚 */
  return c;
})();

/* ================= 游戏状态 ================= */
const G={state:'menu',t:0,score:0,stars:0,best:+(localStorage.getItem('pf_best2')||0),
         sel:0,cam:0,shake:0,flash:0,parts:[],pop:[],tstars:[],level:null};
let P=null;

/* ================= 背景：蓝天 + 像素城市远景（静态预渲染） ================= */
const SKY=document.createElement('canvas'); SKY.width=W; SKY.height=H;
const CITY=[],CLOUD=[];
(function buildBG(){
  const g=SKY.getContext('2d');
  const grd=g.createLinearGradient(0,0,0,H);
  grd.addColorStop(0,'#2F86D6'); grd.addColorStop(0.38,'#6BBEF0');
  grd.addColorStop(0.72,'#A8DFF6'); grd.addColorStop(1,'#D6F0FB');
  g.fillStyle=grd; g.fillRect(0,0,W,H);
  /* 半调网点，像原图的印刷质感 */
  g.fillStyle='rgba(255,255,255,0.16)';
  for(let x=4;x<W;x+=6) for(let y=4;y<H;y+=6) g.fillRect(x,y,1,1);
  /* 三层城市远景 */
  const layers=[
    {w:1400,h:210,col:'#5FA8D8',win:'rgba(255,255,255,0.30)',y:250,seed:7},
    {w:1100,h:170,col:'#4C8CC4',win:'rgba(255,255,255,0.36)',y:300,seed:23},
    {w:900, h:130,col:'#3A6EA8',win:'rgba(255,255,255,0.42)',y:345,seed:41}
  ];
  for(const L of layers){
    const c=document.createElement('canvas'); c.width=L.w; c.height=L.h;
    const q=c.getContext('2d');
    let s2=L.seed;
    const R=()=>{ s2=(s2*1103515245+12345)&0x7fffffff; return s2/0x7fffffff; };
    let x=0;
    while(x<L.w){
      const bw=28+Math.floor(R()*54), bh=30+Math.floor(R()*(L.h-40));
      q.fillStyle=L.col;
      q.fillRect(x,L.h-bh,bw,bh);
      q.fillStyle='rgba(0,0,0,0.10)';
      q.fillRect(x,L.h-bh,bw,3);
      q.fillStyle=L.win;
      for(let wy=L.h-bh+7;wy<L.h-6;wy+=9)
        for(let wx=x+4;wx<x+bw-5;wx+=8)
          if(R()<0.42) q.fillRect(wx,wy,3,4);
      x+=bw+4+Math.floor(R()*16);
    }
    CITY.push({cv:c,w:L.w,h:L.h,y:L.y,sp:[0.06,0.14,0.26][CITY.length]});
  }
  /* 云 */
  for(let k=0;k<3;k++){
    const c=document.createElement('canvas'); c.width=250; c.height=80;
    const q=c.getContext('2d');
    for(let i=0;i<5;i++){
      const cx=30+i*48, cy=44+Math.sin(i*1.9+k)*8, rx=36+((i*29+k*11)%18), ry=13+((i*7+k*5)%7);
      q.fillStyle='#FFFFFF';
      q.beginPath(); q.ellipse(cx,cy,rx,ry,0,0,6.283); q.fill();
      q.fillStyle='rgba(140,196,230,0.55)';
      q.beginPath(); q.ellipse(cx+6,cy+ry*0.55,rx*0.8,ry*0.5,0,0,6.283); q.fill();
    }
    CLOUD.push(c);
  }
})();
function drawSky(cam,t){
  ctx.drawImage(SKY,0,0);
  for(let k=0;k<CITY.length;k++){
    const c=CITY[k];
    const off=((-(cam*c.sp))%c.w+c.w)%c.w;
    for(let x=off-c.w;x<W;x+=c.w) ctx.drawImage(c.cv,Math.round(x),c.y);
  }
  for(let k=0;k<CLOUD.length;k++){
    const c=CLOUD[k], sp=0.10+k*0.10;
    const off=((-(cam*sp)+t*(3+k*2))%(W+420)+W+420)%(W+420);
    for(let x=off-(W+420);x<W+420;x+=W+300)
      ctx.drawImage(c,Math.round(x),34+k*84+Math.sin(t*0.22+k)*6);
  }
}

/* ================= 立绘绘制（选人 / 结算） ================= */
function drawIdle(cvs,id,t){
  const g=cvs.getContext('2d'), d=IDLE[id], b=bbox(d.body);
  const w=b.x1-b.x0+1, h=b.y1-b.y0+1;
  g.clearRect(0,0,cvs.width,cvs.height);
  const k=Math.min(cvs.width/(w+8),cvs.height/(h+10));
  const ox=Math.round((cvs.width-w*k)/2-b.x0*k), oy=Math.round((cvs.height-h*k)/2-b.y0*k);
  const bob=Math.round(Math.sin(t*1.4)*1.2*k/2);
  const cx=ox+(b.x0+b.x1+1)/2*k, cy=oy+(b.y0+b.y1+1)/2*k, R=Math.max(w,h)*k*0.62;
  const rg=g.createRadialGradient(cx,cy,0,cx,cy,R);
  rg.addColorStop(0,hexA(d.pale,0.32)); rg.addColorStop(0.55,hexA(d.pale,0.13)); rg.addColorStop(1,hexA(d.pale,0));
  g.fillStyle=rg; g.fillRect(0,0,cvs.width,cvs.height);
  for(const p of d.body){
    g.fillStyle=d.pal[p[2]];
    g.fillRect(Math.round(ox+p[0]*k),Math.round(oy+p[1]*k)+bob,Math.max(1,Math.round(k)+1),Math.max(1,Math.round(k)+1));
  }
  for(let i=0;i<5;i++){
    const ph=(t*0.5+i*0.37)%1, a=Math.sin(Math.PI*ph);
    const sx=ox+(b.x0+((i*37)%w))*k, sy=oy+(b.y1+3-((ph*40)%40))*k;
    g.globalAlpha=a*0.85;
    const S=Math.max(1,Math.round(k));
    g.fillStyle='#FFFFFF'; g.fillRect(Math.round(sx),Math.round(sy),S,S);
    if(k>1.4){ g.fillStyle=d.pale;
      g.fillRect(Math.round(sx)-S,Math.round(sy),S,S); g.fillRect(Math.round(sx)+S,Math.round(sy),S,S);
      g.fillRect(Math.round(sx),Math.round(sy)-S,S,S); g.fillRect(Math.round(sx),Math.round(sy)+S,S,S);
    }
    g.globalAlpha=1;
  }
  for(let i=0;i<10;i++){
    const ph=(t*0.34+i*0.11)%1, a=Math.sin(Math.PI*ph)*0.5;
    g.globalAlpha=a; g.fillStyle=i%3===0?'#FFFFFF':d.pale;
    const px=ox+(b.x0+((i*53)%w))*k, py=oy+(b.y1+2-ph*26)*k;
    g.fillRect(Math.round(px),Math.round(py),Math.max(1,Math.round(k)),Math.max(1,Math.round(k)));
    g.globalAlpha=1;
  }
}

/* ================= 选人界面 ================= */
const picksBox=document.getElementById('picks');
DATAS.forEach((d,k)=>{
  const el=document.createElement('div');
  el.className='pick'+(k===G.sel?' on':'');
  el.innerHTML='<canvas width="96" height="96"></canvas><b></b><s></s>';
  el.querySelector('b').textContent=d.label;
  el.querySelector('s').textContent='飞行怪 ×'+(DATAS.length-1);
  el.onclick=()=>{ G.sel=k; [...picksBox.children].forEach((c,i)=>c.classList.toggle('on',i===k)); drawIdle(el.querySelector('canvas'),MAP[k],0); };
  picksBox.appendChild(el);
  drawIdle(el.querySelector('canvas'),MAP[k],Math.random()*3);
});

/* ================= 玩家 ================= */
function newPlayer(){
  const spr=HERO[G.sel];
  P={spr:spr,x:90,y:280,vx:260,vy:0,dir:1,fuel:1,jumpHeld:false,
     lives:5,iframe:0,anim:0,dead:false,jet:0,hist:[]};
}
function heroBox(){
  const w=P.spr.w*S*0.60, h=P.spr.h*S*0.88;
  return {x:P.x-w/2, y:P.y-h, w:w, h:h};
}

/* ================= 输入 ================= */
const keys={};
window.addEventListener('keydown',e=>{
  const k=e.key.toLowerCase();
  if(k===' '||k==='arrowup'||k==='arrowdown'||k==='arrowleft'||k==='arrowright') e.preventDefault();
  if(P&&!keys[k]&&(k===' '||k==='w'||k==='arrowup')){ P.jumpHeld=true; P.jumpBuf=0.12; }
  if(P&&!keys[k]&&k==='shift') P.jumpBuf=0.12;
  keys[k]=true;
  if(k==='p') togglePause();
  if(k==='r') startGame();
});
window.addEventListener('keyup',e=>{
  keys[e.key.toLowerCase()]=false;
  if(P&&(e.key===' '||e.key==='w'||e.key==='ArrowUp')) P.jumpHeld=false;
});
cv.addEventListener('pointerdown',e=>{ if(e.button===0){if(P)P.jumpHeld=true;ac();} });
window.addEventListener('pointerup',e=>{ if(e.button===0&&P) P.jumpHeld=false; });

let toastEl=null,toastT=0;
function toast(msg){
  if(!toastEl){ toastEl=document.createElement('div'); toastEl.style.cssText=
    'position:absolute;left:50%;top:16px;transform:translateX(-50%);background:rgba(138,74,104,.92);color:#fff;'+
    'padding:5px 14px;border-radius:16px;font-size:12px;pointer-events:none;transition:opacity .3s;z-index:5';
    document.querySelector('.stage').appendChild(toastEl); }
  toastEl.textContent=msg; toastEl.style.opacity='1'; toastT=1.2;
}

/* ================= HUD（画在画面上） ================= */
function updHud(){ /* 数值直接读 G，无需同步 DOM */ }

/* ================= 画面内 HUD ================= */
function hudTag(t,x,y,size,align){
  ctx.font='bold '+size+'px "Courier New",monospace';
  ctx.textBaseline='top'; ctx.textAlign=align||'left';
  const w=ctx.measureText(t).width;
  const bx=align==='right'?x-w-11:align==='center'?x-w/2-11:x-11;
  ctx.fillStyle='rgba(8,18,38,0.66)';
  ctx.fillRect(bx,y-4,w+22,size+10);
  ctx.fillStyle='#FFFFFF';
  ctx.fillText(t,x,y);
}
function drawHeart(x,y,on){
  ctx.fillStyle=on?'#FF4E8A':'rgba(255,255,255,0.26)';
  ctx.fillRect(x+2,y,3,1); ctx.fillRect(x+8,y,3,1);
  ctx.fillRect(x+1,y+1,11,1);
  ctx.fillRect(x,y+2,13,1);
  ctx.fillRect(x+1,y+3,11,1);
  ctx.fillRect(x+2,y+4,9,1);
  ctx.fillRect(x+3,y+5,7,1);
  ctx.fillRect(x+4,y+6,5,1);
  ctx.fillRect(x+5,y+7,3,1);
}
function drawCoin(x,y){
  ctx.fillStyle='#B8860B'; ctx.fillRect(x,y+1,10,10);
  ctx.fillStyle='#F5C542'; ctx.fillRect(x+1,y,8,8); ctx.fillRect(x,y+1,10,10);
  ctx.fillStyle='#FFE38A'; ctx.fillRect(x+2,y+1,4,4);
}
function drawHUD(){
  /* 左上 LIFE */
  hudTag('LIFE',16,12,15);
  for(let i=0;i<3;i++) drawHeart(18+i*17,34,i<P.lives);
  /* 中上 ITEM */
  hudTag('ITEM',W/2+30,12,15,'center');
  ctx.drawImage(BOXSPR,Math.round(W/2-4),28,16,16);
  hudTag('x'+P.lives,Math.round(W/2+18),30,14);
  /* 右上 COOKIE */
  hudTag('COOKIE',W-16,12,15,'right');
  drawCoin(W-72,32);
  hudTag(String(G.stars)+' x',W-52,32,15);
  /* 右下 SCORE */
  hudTag('SCORE',W-16,H-52,15,'right');
  hudTag(String(G.score),W-16,H-30,18,'right');
  /* 左下头像 */
  const cx=44, cy=H-44, R=26;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx,cy,R+4,0,6.283); ctx.clip();
  ctx.fillStyle='#A8DFF6'; ctx.fillRect(cx-R-4,cy-R-4,R*2+8,R*2+8);
  const spr=HERO[G.sel];
  const k=Math.min((R*2)/spr.w,(R*2)/spr.h);
  ctx.drawImage(spr.cv,Math.round(cx-spr.w*k/2),Math.round(cy-spr.h*k/2),Math.round(spr.w*k),Math.round(spr.h*k));
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx,cy,R+3,0,6.283);
  ctx.strokeStyle='#F5C542'; ctx.lineWidth=3; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx,cy,R+5.5,0,6.283);
  ctx.strokeStyle='#E03A5B'; ctx.lineWidth=1.5; ctx.stroke();
}

/* ================= 流程 ================= */
const ovStart=document.getElementById('ovStart'), ovPause=document.getElementById('ovPause'), ovEnd=document.getElementById('ovEnd');
function show(el){ [ovStart,ovPause,ovEnd].forEach(o=>o.classList.toggle('hide',o!==el)); }
function startGame(){
  G.level=buildLevel((Math.random()*1e9)|0);
  G.score=0; G.stars=0; G.parts=[]; G.pop=[]; G.tstars=[]; G.deathLog=[]; G.tailLen=6; G.shake=0; G.flash=0; G.t=0; G.cam=0; G.state='play';
  newPlayer(); updHud(); show(null); ac();
}
function togglePause(){
  if(G.state==='play'){ G.state='pause'; show(ovPause); }
  else if(G.state==='pause'){ G.state='play'; show(null); }
}
function finish(win){
  const best=Math.max(G.best,G.score);
  if(best>G.best){ G.best=best; localStorage.setItem('pf_best2',String(best)); }
  document.getElementById('endTitle').textContent=win?'抵达旗子 · 通关！':'护盾耗尽';
  document.getElementById('endScore').textContent=G.score;
  document.getElementById('endStar').textContent=G.stars;
  document.getElementById('endProg').textContent=Math.round(clamp(P.x/G.level.goal,0,1)*100);
  document.getElementById('endBest').textContent=best;
  drawIdle(document.getElementById('endAvatar'),MAP[G.sel],0);
  G.state='over'; show(ovEnd); updHud();
  if(win) SFX.win();
}
document.getElementById('btnStart').onclick=startGame;
document.getElementById('btnRetry').onclick=startGame;
document.getElementById('btnBack').onclick=()=>{ G.state='menu'; show(ovStart); };
document.getElementById('btnQuit').onclick=()=>{ G.state='menu'; show(ovStart); };
document.getElementById('btnResume').onclick=togglePause;
document.getElementById('btnPause').onclick=togglePause;
document.getElementById('btnRestart').onclick=startGame;
document.getElementById('btnSound').onclick=e=>{ SOUND=!SOUND; e.target.textContent='音效：'+(SOUND?'开':'关'); };

function hit(a,b){
  return a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;
}

/* ================= 更新 ================= */
function hurt(reason){
  if(P.iframe>0) return;
  P.lives--; P.iframe=1.6; G.shake=10; G.flash=1; SFX.hurt();
  for(let i=0;i<14;i++) G.parts.push({x:P.x,y:P.y-30,vx:rnd(-160,160),vy:rnd(-220,60),life:rnd(.3,.7),col:'#E43790',s:irnd(2,4),g:400});
  updHud();
  if(P.lives<=0){ P.dead=true; G.state='over'; finish(false); }
  else { P.vx=Math.max(120,P.vx*0.5); }
}
function update(dt){
  const L=G.level;
  const vxTrail=P.vx;
  /* ---- 前进：自动向右，Shift 加速 ---- */
  let ax=0;
  if(keys['arrowleft']||keys['a']) ax-=1;
  if(keys['arrowright']||keys['d']) ax+=1;
  const boost=keys['shift']&&P.fuel>0.15;
  const target=270+(boost?150:0)+(ax<0?-110:0);
  P.vx+=(target-P.vx)*Math.min(1,dt*2.6);
  if(ax!==0) P.dir=ax>0?1:-1;

  /* ---- 垂直：零重力，完全由操控者决定；松手就静止悬停 ---- */
  const up=P.jumpHeld||keys['arrowup']||keys['w'];
  const down=keys['arrowdown']||keys['s'];
  if(up) P.vy-=1500*dt;
  /* 拖尾上的十字星光（原版效果） */
  G.starT=(G.starT||0)-dt;
  if(G.starT<=0){
    G.starT=0.34+rnd(0,0.4);
    G.tstars.push({x:P.x-rnd(24,150),y:P.y+rnd(-26,26),life:0.55,age:0});
  }
  for(let i=G.tstars.length-1;i>=0;i--){
    const st=G.tstars[i];
    st.age+=dt; st.life-=dt;
    st.x-=vxTrail*dt;                    /* 星光随气流后退 */
    if(st.life<=0) G.tstars.splice(i,1);
  }
  /* 拖尾逐段生长（原版特性）：飞得越久，拖尾越长 */
  G.tailLen=Math.min(38,(G.tailLen||6)+dt*7.5);
  /* 星屑：从喷口飘出的少量碎点 */
  if(Math.random()<0.30) G.parts.push({x:P.x-P.spr.w*S*0.44+rnd(-4,4),y:P.y+rnd(-8,8),
    vx:rnd(-90,-240),vy:rnd(-22,22),life:rnd(.3,.6),col:P.spr.accent,s:irnd(1,3),g:0});
  if(down) P.vy+=1500*dt;
  P.vy*=Math.pow(0.055,dt);        /* 阻尼：松手很快停住，稳稳悬停 */
  if(P.vy<-430)P.vy=-430;
  if(P.vy>430)P.vy=430;
  P.onGround=false;

  const prevX=P.x, prevY=P.y;
  P.x+=P.vx*dt; P.y+=P.vy*dt;
  P.anim+=dt*6;
  /* 记录轨迹：拖尾靠它做惯性甩动 */
  P.hist.push({x:P.x,y:P.y});
  if(P.hist.length>96) P.hist.shift();

  const hb=heroBox();
  const x0=P.x-320, x1=P.x+320;
  /* ---- 浮空岛：主动下压可以贴住悬停；侧面撞上去要掉盾 ---- */
  let landed=false;
  if(down&&P.vy>0){
    for(let i=0;i<L.plats.length;i++){
      const pl=L.plats[i];
      if(pl.x+pl.w<x0||pl.x>x1) continue;
      if(P.x+hb.w*0.5<=pl.x||P.x-hb.w*0.5>=pl.x+pl.w) continue;
      if(P.y>=pl.y-6&&P.y<=pl.y+40){ P.y=pl.y; P.vy=0; landed=true; break; }
    }
  }
  P.onGround=landed;   /* 岛是单向平台：侧面/下方可直接穿过，不会卡住横向飞行 */

  /* ---- 石柱：撞上去要弹开并掉盾 ---- */
  for(let i=0;i<L.pillars.length;i++){
    const pl=L.pillars[i];
    if(pl.x+pl.w<x0||pl.x>x1) continue;
    if(!hit(hb,{x:pl.x,y:pl.y,w:pl.w,h:pl.h})) continue;
    const fromLeft=prevX<=pl.x+pl.w*0.5;
    P.x=fromLeft?pl.x-hb.w*0.5-1:pl.x+pl.w+hb.w*0.5+1;
    P.vx=fromLeft?-150:150; P.vy=0;
    hurt('pillar');
  }
  /* ---- 砖块：从下往上顶碎，弹出金币 ---- */
  for(let i=0;i<L.bricks.length;i++){
    const br=L.bricks[i];
    if(!br.alive) continue;
    if(br.x+br.w<x0||br.x>x1) continue;
    if(!hit(hb,{x:br.x,y:br.y,w:br.w,h:br.h})) continue;
    if(P.vy>-40) continue;                 /* 得是往上顶 */
    br.alive=false;
    G.pop.push({x:br.x+br.w*0.5,y:br.y-6,vy:-450,life:2.2,t:0});
    for(let k=0;k<12;k++) G.parts.push({x:br.x+br.w*0.5,y:br.y+6,vx:rnd(-170,170),vy:rnd(-100,80),life:rnd(.25,.55),col:k%2?'#E9A34B':'#F6C97A',s:irnd(3,5),g:620});
  }
  /* ---- 弹出的金币 ---- */
  for(let i=G.pop.length-1;i>=0;i--){
    const c=G.pop[i];
    c.vy+=1600*dt; c.y+=c.vy*dt; c.life-=dt; c.t+=dt*9;
    if(Math.abs(c.x-P.x)<32&&Math.abs(c.y-P.y)<38){
      G.pop.splice(i,1); G.score+=50; SFX.coin(); updHud();
      for(let k=0;k<8;k++) G.parts.push({x:c.x,y:c.y,vx:rnd(-130,130),vy:rnd(-170,40),life:rnd(.25,.5),col:'#FFD24A',s:irnd(2,4),g:260});
      continue;
    }
    if(c.life<=0||c.y>H+60) G.pop.splice(i,1);
  }
  /* ---- 平台上的金币 ---- */
  for(let i=0;i<L.coins.length;i++){
    const c=L.coins[i];
    if(c.got) continue;
    if(c.x<x0-100||c.x>x1+100) continue;
    if(Math.abs(c.x-P.x)<26&&Math.abs(c.y-P.y)<26){
      c.got=true; G.stars++; G.score+=50; SFX.coin();
      if(G.stars%6===0&&P.lives<5){ P.lives++; toast('护盾 +1'); }
      updHud();
      for(let k=0;k<8;k++) G.parts.push({x:c.x,y:c.y,vx:rnd(-140,140),vy:rnd(-180,60),life:rnd(.25,.55),col:'#F2C14E',s:irnd(2,4),g:300});
    }
  }
  /* ---- 问号箱：补护盾 ---- */
  for(let i=0;i<L.boxes.length;i++){
    const bx=L.boxes[i];
    if(bx.got) continue;
    if(bx.x<x0-100||bx.x>x1+100) continue;
    if(Math.abs(bx.x-P.x)<28&&Math.abs(bx.y-P.y)<28){
      bx.got=true;
      if(P.lives<5){ P.lives++; toast('护盾 +1'); }
      G.score+=30; SFX.coin(); updHud();
      for(let k=0;k<12;k++) G.parts.push({x:bx.x,y:bx.y,vx:rnd(-170,170),vy:rnd(-200,60),life:rnd(.3,.6),col:k%2?'#F5C542':'#FFE38A',s:irnd(2,4),g:320});
    }
  }
  /* ---- 飞行怪：踩死 / 撞伤 ---- */
  for(let i=0;i<L.foes.length;i++){
    const f=L.foes[i];
    if(!f.alive) continue;
    if(f.x<x0-200||f.x>x1+200) continue;
    f.ph+=dt*2.2;
    f.x+=f.dir*54*dt;
    if(f.x<f.x0){f.x=f.x0;f.dir=1;}
    if(f.x>f.x1){f.x=f.x1;f.dir=-1;}
    f.y+=Math.sin(f.ph)*22*dt;
    if(f.hit>0) f.hit-=dt;
    if(Math.abs(f.x-P.x)<26&&Math.abs(f.y-P.y)<30){
      if(P.vy>40&&prevY<=f.y+12){
        f.alive=false; G.score+=150; P.vy=-560; SFX.stomp(); updHud();
        for(let k=0;k<16;k++) G.parts.push({x:f.x,y:f.y,vx:rnd(-210,210),vy:rnd(-290,40),life:rnd(.3,.75),col:k%2?'#E43790':'#FFD24A',s:irnd(2,5),g:420});
      }else if(P.iframe<=0){ hurt('foe'); P.vy=-240; P.vx-=110; }
    }
  }
  /* ---- 出界 ---- */
  if(P.y<-60){ P.y=76; P.vy=0; }
  else if(P.y>H+70){ P.y=H-80; P.vy=0; }
  /* ---- 终点 ---- */
  if(P.x>=L.goal){ G.state='over'; finish(true); }
  /* ---- 相机 ---- */
  const tc=clamp(P.x-340,0,Math.max(0,L.w-W));
  G.cam+=(tc-G.cam)*Math.min(1,dt*7);
  /* ---- 粒子 ---- */
  for(let i=G.parts.length-1;i>=0;i--){
    const pt=G.parts[i]; pt.life-=dt; pt.x+=pt.vx*dt; pt.y+=pt.vy*dt; pt.vy+=pt.g*dt;
    if(pt.life<=0) G.parts.splice(i,1);
  }
  if(G.parts.length>120) G.parts.splice(0,G.parts.length-120);
  if(P.iframe>0)P.iframe-=dt;
  if(G.shake>0)G.shake-=dt*30;
  if(G.flash>0)G.flash-=dt*3;
  if(toastT>0){ toastT-=dt; if(toastT<=0&&toastEl) toastEl.style.opacity='0'; }
}

/* ================= 渲染 ================= */
function drawSprite(spr,x,y,flip,alpha){
  const w=spr.w*S, h=spr.h*S;
  ctx.save();
  ctx.globalAlpha=alpha===undefined?1:alpha;
  if(flip){ ctx.translate(Math.round(x),Math.round(y)); ctx.scale(-1,1);
    ctx.drawImage(spr.cv,Math.round(-w/2),Math.round(-h/2),w,h);
  } else ctx.drawImage(spr.cv,Math.round(x-w/2),Math.round(y-h/2),w,h);
  ctx.restore();
}
function draw(dt){
  ctx.setTransform(1,0,0,1,0,0);
  ctx.save();
  if(G.shake>0) ctx.translate(rnd(-G.shake,G.shake)*0.5,rnd(-G.shake,G.shake)*0.5);
  drawSky(G.cam,G.t);
  const cam=G.cam, L=G.level;
  const x0=cam-40, x1=cam+W+40;

  /* ---- 浮空平台 ---- */
  for(let i=0;i<L.plats.length;i++){
    const pl=L.plats[i];
    if(pl.x+pl.w<x0||pl.x>x1) continue;
    const gx=Math.round(pl.x-cam), gy=Math.round(pl.y), pw=Math.round(pl.w);
    ctx.fillStyle='#8E9BAA'; ctx.fillRect(gx,gy,pw,18);
    ctx.fillStyle='#DCE6F0'; ctx.fillRect(gx,gy,pw,4);
    ctx.fillStyle='#6E7A88'; ctx.fillRect(gx,gy+13,pw,5);
    ctx.fillStyle='#B4C0CD'; ctx.fillRect(gx+2,gy+4,pw-4,3);
    ctx.fillStyle='#59646F';
    for(let x=gx+10;x<gx+pw-8;x+=26) ctx.fillRect(x,gy+8,3,3);
    ctx.fillStyle='#7C8896'; ctx.fillRect(gx,gy-3,7,24); ctx.fillRect(gx+pw-7,gy-3,7,24);
    ctx.fillStyle='#5A646F'; ctx.fillRect(gx+6,gy+18,pw-12,3);
  }
  /* ---- 石柱 ---- */
  for(let i=0;i<L.pillars.length;i++){
    const pl=L.pillars[i];
    if(pl.x+pl.w<x0||pl.x>x1) continue;
    const px2=Math.round(pl.x-cam), py2=Math.round(pl.y), pw=Math.round(pl.w), ph=Math.round(pl.h);
    ctx.fillStyle='#8E9BAA'; ctx.fillRect(px2,py2,pw,ph);
    ctx.fillStyle='#DCE6F0'; ctx.fillRect(px2,py2,pw,4);
    ctx.fillStyle='#6E7A88'; ctx.fillRect(px2+5,py2,pw-10,3);
    ctx.fillStyle='#59646F';
    for(let y=py2+12;y<py2+ph-6;y+=22) ctx.fillRect(px2+pw/2-1,y,3,3);
  }
  /* ---- 砖块 ---- */
  for(let i=0;i<L.bricks.length;i++){
    const br=L.bricks[i];
    if(!br.alive) continue;
    if(br.x+br.w<x0||br.x>x1) continue;
    const bx=Math.round(br.x-cam), by=Math.round(br.y);
    ctx.fillStyle='#E9A34B'; ctx.fillRect(bx,by,br.w,br.h);
    ctx.fillStyle='#F6C97A'; ctx.fillRect(bx+2,by+2,br.w-4,4);
    ctx.fillStyle='#C9802F'; ctx.fillRect(bx,by+br.h-3,br.w,3);
  }
  /* ---- 粉色星星（COOKIE） ---- */
  for(let i=0;i<L.coins.length;i++){
    const c=L.coins[i];
    if(c.got) continue;
    if(c.x<x0-60||c.x>x1+60) continue;
    const b=0.72+0.28*Math.sin(G.t*5+c.t);
    ctx.globalAlpha=b;
    ctx.drawImage(STARSPR,Math.round(c.x-cam-13),Math.round(c.y-13+Math.sin(G.t*2+c.t)*3),26,26);
    ctx.globalAlpha=1;
  }
  /* ---- 问号箱 ---- */
  for(let i=0;i<L.boxes.length;i++){
    const bx=L.boxes[i];
    if(bx.got) continue;
    if(bx.x<x0-60||bx.x>x1+60) continue;
    const bob=Math.sin(G.t*3+bx.x*0.01)*2;
    ctx.drawImage(BOXSPR,Math.round(bx.x-cam-18),Math.round(bx.y-18+bob),36,36);
  }
  /* ---- 顶出来的金币 ---- */
  for(let i=0;i<G.pop.length;i++){
    const c=G.pop[i];
    const cx=Math.round(c.x-cam), cy=Math.round(c.y);
    const sw=Math.abs(Math.cos(c.t))*8+3;
    ctx.fillStyle='#F2C14E'; ctx.fillRect(Math.round(cx-sw/2),cy-7,Math.round(sw),14);
    ctx.fillStyle='#FFF3C4'; ctx.fillRect(Math.round(cx-sw/2),cy-7,Math.max(1,Math.round(sw/2)),14);
  }
  /* ---- 终点旗子 ---- */
  const gx=Math.round(L.goal-cam);
  const lastPl=L.plats[L.plats.length-1];
  const flagBase=lastPl?lastPl.y:H-120;
  if(gx>-60&&gx<W+60){
    ctx.fillStyle='#8a7a83'; ctx.fillRect(gx,140,4,Math.max(40,flagBase-140));
    ctx.fillStyle='#E43790'; ctx.fillRect(gx+4,142,56,34);
    ctx.fillStyle='#FFD24A'; ctx.fillRect(gx+4,176,56,6);
    ctx.fillStyle='#FFFFFF'; ctx.fillRect(gx+13,151,15,15);
  }
  /* ---- 兔子怪 ---- */
  for(let i=0;i<L.foes.length;i++){
    const f=L.foes[i];
    if(!f.alive) continue;
    if(f.x<x0-140||f.x>x1+140) continue;
    const bob=Math.round(Math.sin(f.ph*1.4)*2);
    ctx.drawImage(RABBIT,Math.round(f.x-cam-15),Math.round(f.y-19+bob),30,38);
  }
  /* ---- 玩家 + 像素拖尾 ---- */
  if(P&&!P.dead){
    const spr=P.spr, w=spr.w*S, h=spr.h*S;
    const sy=1+clamp(P.vy/1500,-0.14,0.14);
    const sx2=1-clamp(P.vy/1500,-0.14,0.14)*0.5;
    ctx.save();
    if(P.iframe>0&&Math.floor(G.t*14)%2===0) ctx.globalAlpha=0.5;
    ctx.translate(Math.round(P.x-cam),Math.round(P.y));
    if(P.dir<0) ctx.scale(-1,1);
    /* 拖尾：素材自带的 tail 像素 + 按历史位置做惯性滞后，尾端渐隐 */
    const blink=(P.iframe>0&&Math.floor(G.t*14)%2===0)?0.5:1;
    /* 拖尾：照搬《多角色飞行对比》drawTail —— 每列取不同延迟的历史位置形成弯曲，
       每块向右补到下一列的左缘（列间无缝），再叠加向后渐隐与像素流明灭 */
    const TC=6, COLMAX=39;
    const hist=P.hist, hn=hist.length;
    const COPIES=2, LAG=1.35;                 /* LAG：每列延迟多少帧 */
    for(let c=COPIES-1;c>=0;c--){
      const fade=c===0?1:0.30;
      /* 每列的历史位置：越靠后延迟越大 → 拖尾随动作弯曲 */
      const ox={}, oy={};
      let prevY=null;
      for(let col=1;col<=COLMAX;col++){
        const back=Math.max(0,Math.min(hn-1,Math.round((COLMAX-col)*LAG)));
        const hp=hn>0?hist[hn-1-back]:null;
        let yy=hp?(P.y-hp.y):0;
        if(prevY!==null) yy=Math.max(prevY-TC,Math.min(prevY+TC,yy));  /* 相邻列最多差 1 格 */
        prevY=yy; oy[col]=yy; ox[col]=hp?(P.x-hp.x):0;
      }
      const grown=33-(G.tailLen||6);
      for(let col=1;col<=COLMAX;col++){
        if(col<grown) continue;                                   /* 还没长出来 */
        const X=Math.round(-w/2+(col-33)*TC+ox[col]);
        const nX=Math.round(-w/2+(col+1-33)*TC+ox[col+1]);
        const wdt=Math.max(TC,nX-X+TC*0.25);                      /* 补到下一列左缘 */
        const wgt=1-(COLMAX-col)/COLMAX;
        const pix=spr.colPix[col];
        if(!pix) continue;
        for(let i=0;i<pix.length;i++){
          const b=pix[i];
          if(!pixOnB(b,spr,G.t+c*0.31)) continue;
          const wob=Math.sin(G.t*4.4+col*0.5)*1.1*wgt;
          const Y=Math.round(-h*0.5+(b.row-spr.rowMid)*TC+oy[col]+wob);
          ctx.globalAlpha=blink*fade*(0.08+0.82*wgt*wgt);
          ctx.fillStyle=wgt<0.30?'#FFFFFF':b.c;                   /* 远端泛白 */
          ctx.fillRect(X,Y,wdt,TC);
        }
      }
    }
    ctx.drawImage(spr.cv,Math.round(-w*sx2/2),Math.round(-h*sy/2),Math.round(w*sx2),Math.round(h*sy));
    ctx.restore();
  }
  /* ---- 拖尾星光 ---- */
  for(let i=0;i<G.tstars.length;i++){
    const st=G.tstars[i];
    const a=Math.sin(Math.PI*Math.min(1,st.age/0.55))*0.9;
    const X=Math.round(st.x-cam), Y=Math.round(st.y);
    const arm=Math.max(0,Math.round(3*Math.sin(Math.PI*Math.min(1,st.age/0.55))));
    ctx.globalAlpha=a;
    ctx.fillStyle='#FFFFFF';
    ctx.fillRect(X,Y,2,2);
    ctx.fillStyle='#FBCFE2';
    if(arm>=1){ ctx.fillRect(X-2,Y,2,2); ctx.fillRect(X+2,Y,2,2); ctx.fillRect(X,Y-2,2,2); ctx.fillRect(X,Y+2,2,2); }
    if(arm>=2){ ctx.fillRect(X-4,Y,2,2); ctx.fillRect(X+4,Y,2,2); ctx.fillRect(X,Y-4,2,2); ctx.fillRect(X,Y+4,2,2); }
    ctx.globalAlpha=1;
  }
  /* ---- 粒子 ---- */
  for(let i=0;i<G.parts.length;i++){
    const pt=G.parts[i];
    ctx.globalAlpha=clamp(pt.life*2,0,1);
    ctx.fillStyle=pt.col;
    ctx.fillRect(Math.round(pt.x-cam-pt.s/2),Math.round(pt.y-pt.s/2),pt.s,pt.s);
  }
  ctx.globalAlpha=1;
  ctx.restore();
  if(G.flash>0){ ctx.fillStyle='rgba(228,55,144,'+(G.flash*0.26).toFixed(3)+')'; ctx.fillRect(0,0,W,H); }
  drawHUD();
}

/* ================= 主循环 ================= */
let last=0;
function loop(now){
  try{
    const dt=Math.min(0.033,(now-last)/1000||0); last=now;
    G.t+=dt;
    if(G.state==='play'){ update(dt); draw(dt); }
    else draw(dt);
  }catch(e){ (window.__PFERR=window.__PFERR||[]).push((e&&e.message||String(e))+' @ '+(e&&e.stack||'').split('\n')[1]); }
  requestAnimationFrame(loop);
}
G.level=buildLevel(12345);
newPlayer(); updHud();
requestAnimationFrame(loop);
let endT=0;
setInterval(()=>{ if(G.state==='over'){ endT+=0.05; drawIdle(document.getElementById('endAvatar'),MAP[G.sel],endT); } },50);
window.__PF={get G(){return G;},get P(){return P;},HERO:HERO,FOE:FOE,MAP:MAP,
  start:startGame, drawIdle:drawIdle, buildLevel:buildLevel,
  step:function(dt){ dt=dt||1/60; G.t+=dt; if(G.state==='play'){update(dt);draw(dt);} else draw(dt); }};
}catch(e){ window.__initErr=(e&&e.message||String(e))+' @ '+((e&&e.stack||'').split('\n')[1]||''); }
})();
