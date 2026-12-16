'use strict';
const $=id=>document.getElementById(id), field=$('field'), ctx=field.getContext('2d',{alpha:false});
const bg=new Image(),keeper=new Image(), scene=document.createElement('canvas');
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>clamp(t)**2*(3-2*clamp(t)), PI=Math.PI, lime='#c1ff39';
const less=matchMedia('(prefers-reduced-motion:reduce)').matches;
const sheet=[[141,8,346,620],[691,83,478,536],[7,629,590,625],[558,791,696,345]];
const actions=new Image();
// Post-shot motion uses a separate atlas. Contact is resolved before this starts.
// Rectangles, physical heights and pivots are measured relative to the goal.
const moves=[
  [53,131,303,299,.543,.52,.55],   // rise from the dive
  [477,110,260,319,.604,.56,.53],  // compress
  [943,3,212,438,.865,.44,.56],    // launch
  [55,502,346,230,.43,.49,.55],    // draw knees up
  [507,484,268,215,.403,.44,.53],  // tuck
  [898,498,315,325,.62,.32,.53],   // absorb landing
  [96,815,260,437,.838,.50,.54],   // raised fists
  [500,856,255,384,.623,.50,.52],  // hands on head
  [923,892,228,346,.567,.50,.52]   // head bowed
];
const landingTime=1.79;
function reactionDuration(s){
  if(!s)return 0;
  if(s.outcome==='KURTARDI!')return less?1.72:2.66;
  if(s.outcome==='GOL!')return 2.16;
  return s.outcome==='AUT!'?1.72:1.32;
}
function movePose(i,x,side,y,angle=0){
  const [ ,,,,h,px,py]=moves[i];
  return {index:4+i,x,y:y??(h*(1-py)-.006),h,side,angle,px,py,air:y!==undefined};
}
function responsePose(s,a,p){
  if(a<.535||!s||!['KURTARDI!','GOL!'].includes(s.outcome))return p;
  const side=p.x<0?-1:1;
  const start=clamp(p.x,-1.22,1.22);
  const spot=start-side*.075*smooth((a-.53)/.34);
  if(a<.71)return movePose(0,spot,side);
  if(s.outcome==='GOL!'){
    if(a<1.34){
      const kneel=movePose(7,spot,side);
      kneel.angle=side*.044*Math.sin((a-.71)*8);
      return kneel;
    }
    const bowed=movePose(8,spot,side);
    bowed.angle=side*.019*Math.sin((a-1.34)*9);
    return bowed;
  }
  if(less)return movePose(6,spot,1);
  if(a<.91)return movePose(1,spot,side);
  if(a<1.02)return movePose(2,spot,side);
  // Follow the centre of mass on a ballistic arc. The rotation accelerates
  // as the knees fold and slows when the legs open for contact with the turf.
  const u=clamp((a-1.02)/(landingTime-1.02));
  const drift=side*Math.min(.48,.255+Math.abs(spot)*.34);
  const x=spot-drift*u;
  if(u<1){
    const y=lerp(.376,.314,u)+4*.396*u*(1-u);
    const turn=2*PI*(.34*u+.66*smooth(u));
    if(u<.09)return movePose(2,x,side,y,-side*turn);
    if(u<.235)return movePose(3,x,side,y,side*(.85-turn));
    if(u<.806)return movePose(4,x,side,y,-side*turn);
    return movePose(5,x,side,y,side*(2*PI-turn));
  }
  if(a<1.96)return movePose(5,x,side);
  const victory=movePose(6,x,1);
  victory.angle=.025*Math.sin((a-1.96)*11);
  return victory;
}
function celebration(c,p,a){
  const elapsed=a-1.96;
  if(less||p.index!==10||elapsed<0||elapsed>.68)return;
  c.save();
  c.globalAlpha=clamp(1-elapsed/.68);
  for(let i=0;i<32;i++){
    const d=i%2?1:-1,r=(i*31%53)/53;
    const x=C+G*(p.x+d*(.145+elapsed*(.27+r*.63)));
    const y=F-G*(.78+elapsed*(.29+.74*((i*47)%71)/71)-1.51*elapsed**2);
    c.save();c.translate(x,y);c.rotate(i+elapsed*(7+r*10));
    c.fillStyle=[lime,'#fff','#ffd562','#ff8f32'][i%4];
    c.fillRect(-G*.006,-G*.013,G*.012,G*.026);
    c.restore();
  }
  c.restore();
}
function responseSound(s,a){
  if(less||s.outcome!=='KURTARDI!')return;
  if(a>=1.02&&s.cue===0){s.cue++;noise(1600,.175,.48);tone(125,295,.066,.28)}
  if(a>=landingTime&&s.cue===1){s.cue++;tone(105,44,.36,.15);noise(470,.32,.19)}
  if(a>=1.96&&s.cue===2){s.cue++;mixCrowd(.99,.12)}
}
const sprites=sheet.concat(moves).map(()=>document.createElement('canvas'));
let W,H,D,C,G,A,B,T,F,R,Y,portrait,loaded=false,ball,clock=0,prev=0;
let phase='loading',aim=null,pointer=null,held=0,shot=null,results=[],goals=0,record=0,replaying=false,paused=false;
const particles=[], dots=$('dots'), panel=$('panel');
const presets=[
  {label:'Basit',key:'kaleciBestEasy',read:.46,penalty:.27,range:1.25,error:.39},
  {label:'Orta',key:'kaleciBest',read:.77,penalty:.32,range:1.49,error:.22},
  {label:'Zor',key:'kaleciBestHard',read:.955,penalty:.22,range:1.65,error:.105}
];
const options=[...$('levels').querySelectorAll('button')];
let level=1;
try{const saved=Number(localStorage.kaleciLevel);if(presets[saved])level=saved}catch{}
function loadLevel(){
  record=0;
  try{record=+localStorage.getItem(presets[level].key)||0}catch{}
  options.forEach((b,i)=>{
    b.setAttribute('aria-pressed',String(level===i));
    b.title=level===i?'Seçili seviye':presets[i].label+' seviyesinde yeni seri başlat';
  });
}
function resetSeries(){
  results=[];goals=0;lastSpeed=null;$('speed').textContent='–';
  $('meter').hidden=true;ready();field.focus({preventScroll:true});
}
options.forEach((b,i)=>b.onclick=()=>{
  if(!loaded||phase!=='ready'||pointer!==null)return;
  soundStart();field.focus({preventScroll:true});
  if(i===level)return;
  level=i;try{localStorage.kaleciLevel=level}catch{}
  loadLevel();resetSeries();
  tone(370,480,.11,.09);tone(490+level*85,515+level*85,.08,.13,.05);
});
loadLevel();
function hud(){
  $('turn').textContent=Math.min(5,results.length+1);
  $('goals').textContent=goals;
  $('record').innerHTML=record+' <em>/ 5</em>';
  dots.replaceChildren();
  for(let i=0;i<5;i++){
    const d=document.createElement('i');
    d.className=i<results.length?(results[i]==='GOL!'?'yes':'no'):i===results.length?'current':'';
    d.title=results[i]||'Şut '+(i+1);dots.append(d);
  }
}
function line(c,x,y,u,v,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function disc(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*PI);c.fill();
}
function gradient(c,x,y,a,b,colors){
  const g=c.createLinearGradient(x,y,a,b);
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
}
function shadow(c,x,y,rx,ry,strength){
  c.save();c.translate(x,y);c.scale(rx,ry);
  const grad=c.createRadialGradient(0,0,0,0,0,1);
  grad.addColorStop(0,'rgba(0,7,14,'+strength+')');grad.addColorStop(1,'#00071000');
  disc(c,0,0,1,grad);c.restore();
}
function fit(){
  W=innerWidth;H=innerHeight;D=Math.min(2,devicePixelRatio||1,2880/Math.max(W,H));
  portrait=W<=H&&H>=500;C=W/2;
  G=Math.min(W*(portrait?.91:.735)/3,H*.385);
  F=H*(portrait?.563:.603);
  const minTop=$('levels').getBoundingClientRect().bottom+Math.min(18,H*.024);
  G=Math.min(G,Math.max(30,(F-minTop)/1.041));
  A=C-G*1.5;B=C+G*1.5;T=F-G;
  R=Math.min(W*.1,H*(portrait?.049:.061));Y=H*(portrait?.737:.783);
  field.width=scene.width=W*D;field.height=scene.height=H*D;
  ctx.setTransform(D,0,0,D,0,0);
  if(loaded)backdrop();
}
function backdrop(){
  const c=scene.getContext('2d'), horizon=F-G*.247;
  c.setTransform(D,0,0,D,0,0);
  const w=Math.max(W,horizon*1.78);
  c.drawImage(bg,0,0,1672,551,C-w/2,0,w,horizon+1);
  c.drawImage(bg,0,551,1672,390,C-w/2,horizon,w,H-horizon);
  c.fillStyle=gradient(c,0,0,0,H,['#01092399','#0313330a','#011c3940','#052e2b33','#001320c7']);
  c.fillRect(0,0,W,H);
  // Perspective markings and illuminated perimeter boards.
  const p=G*.027,box=F+(Y+R-F)*.50;
  line(c,0,F,W,F,'#f1fff1e0',p);
  line(c,0,box,W,box,'#e3faece0',p*1.28);
  const band=G*.118;
  c.fillStyle='#031538';c.fillRect(0,horizon-band,W,band);
  line(c,0,horizon-band,W,horizon-band,'#668fff',1);
  line(c,0,horizon,W,horizon,'#cbedff',1.4);
  c.save();c.textAlign='center';c.font='italic 1000 '+band*.6+'px Arial';
  for(let i=-Math.ceil(W/G);i<=Math.ceil(W/G);i++){
    c.fillStyle=i%2?'#e3f5ff':lime;
    c.fillText('KALECİ',C+i*G*.99,horizon-band*.27);
    for(let j=-1;j<=1;j++){
      let x=C+(i+.5)*G*.99+j*band*.32;
      line(c,x-band*.12,horizon-band*.2,x+band*.12,horizon-band*.8,c.fillStyle,band*.18);
    }
  }c.restore();
  c.fillStyle='#02173460';c.fillRect(A,T,3*G,G);
  for(const x of [A,B])shadow(c,x,F,G*.22,G*.032,.72);
  const vignette=c.createRadialGradient(C,H*.46,H*.15,C,H*.46,Math.hypot(W,H)*.57);
  vignette.addColorStop(0,'#00102b00');vignette.addColorStop(1,'#000a21a3');c.fillStyle=vignette;c.fillRect(0,0,W,H);
}
function goal(c,impact){
  const depth=.123*G, left=A+depth,right=B-depth,top=T+depth*.68,bottom=F-depth*.47;
  const thick=Math.max(.55,G*.0034);
  const bend=(x,y)=>{
    if(!impact)return [x,y];
    const r=Math.hypot(x-impact.x,y-impact.y)/G;
    const z=impact.k*Math.exp(-r*r*5);
    return [x+(C-x)*z*.11,y+(T+G*.42-y)*z*.21];
  };
  c.lineWidth=thick;c.strokeStyle='#f2feff9c';c.beginPath();
  for(let i=0;i<=54;i++){
    const x=lerp(left,right,i/54);
    c.moveTo(lerp(A,B,i/54),T);
    if(impact)for(let j=0;j<16;j++)c.lineTo(...bend(x,lerp(top,bottom,j/16)));
    else c.lineTo(x,top);
    c.lineTo(x,bottom);c.lineTo(lerp(A,B,i/54),F);
  }
  for(let j=0;j<=16;j++){
    const y=lerp(top,bottom,j/16);
    c.moveTo(A,lerp(T,F,j/16));
    if(impact)for(let i=0;i<54;i++)c.lineTo(...bend(lerp(left,right,i/54),y));
    else c.lineTo(left,y);
    c.lineTo(right,y);c.lineTo(B,lerp(T,F,j/16));
  }
  for(let j=1;j<=4;j++){
    const f=j/4,x=lerp(A,left,f),y=lerp(T,top,f);
    c.moveTo(x,lerp(F,bottom,f));c.lineTo(x,y);c.lineTo(W-x,y);c.lineTo(W-x,lerp(F,bottom,f));
  }
  c.stroke();
  const size=.041*G;
  for(const x of [A-size,B]){
    c.fillStyle=gradient(c,x,0,x+size,0,['#9fbbcd','#f4feff','#fff','#f0f7ff','#86a2be']);
    c.fillRect(x,T-size,size,G+size+.005*G);
  }
  c.fillStyle=gradient(c,0,T-size,0,T,['#c5dfed','#fff','#fff','#ebf5ff','#7798b3']);
  c.fillRect(A-size,T-size,3*G+2*size,size);
}
function flashLights(c){
  if(less)return;
  c.save();c.globalCompositeOperation='lighter';
  for(let i=1;i<=33;i++){
    const t=(clock*.55+i*.637)%1;
    if(t>.08)continue;
    const x=W*(.5+.497*Math.sin(i*77.34)),y=(F-G*.37)*(.39+.6*((i*23)%33)/33);
    c.globalAlpha=Math.sin(t*PI/.08)*.84;
    const light=c.createRadialGradient(x,y,0,x,y,G*.048);
    light.addColorStop(0,'#fff');light.addColorStop(.23,'#acdfff93');light.addColorStop(1,'#90bdff00');
    disc(c,x,y,G*.048,light);
  }c.restore();
}
// Two independent channels keep the stadium loop running between shots.
let ac,bus,buffer,muted=false,ambience,stand,activeReaction;
const clips={}, preparations=['tribun','gol','tepki'].map(async id=>{
  try{
    const response=await fetch(id+'.mp3');
    if(!response.ok)throw Error('Ses yüklenemedi');
    return [id,await response.arrayBuffer()];
  }catch{return null}
});
function mixCrowd(volume,time=.22){
  if(!ambience)return;
  const now=ac.currentTime,g=ambience.gain;
  g.cancelScheduledValues(now);g.setTargetAtTime(volume,now,time);
}
function reaction(goal){
  if(!ac||muted)return;
  const clip=clips[goal?'gol':'tepki'];
  if(!clip){noise(870,goal?.52:.28,1.68);return}
  const source=ac.createBufferSource(),gain=ac.createGain();
  source.buffer=clip;source.playbackRate.value=(goal?1:.965)+Math.random()*.044;
  gain.gain.value=goal?.94:.65;source.connect(gain).connect(bus);
  if(activeReaction)activeReaction.gain.setTargetAtTime(0,ac.currentTime,.075);
  activeReaction=gain;source.start(ac.currentTime+.032);
}
function soundStart(){
  if(muted)return;
  try{
    if(ac){if(ac.state==='suspended')ac.resume().catch(()=>{});return}
    ac=new (window.AudioContext||window.webkitAudioContext)();
    ac.resume().catch(()=>{});
    const limiter=ac.createDynamicsCompressor();
    limiter.threshold.value=-9;limiter.knee.value=8;limiter.ratio.value=7;
    limiter.attack.value=.003;limiter.release.value=.19;limiter.connect(ac.destination);
    bus=ac.createGain();bus.gain.value=.74;bus.connect(limiter);
    ambience=ac.createGain();ambience.gain.value=0;ambience.connect(bus);
    buffer=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate);
    let a=buffer.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
    for(const file of preparations)file.then(async data=>{
      if(!data)return;
      const [id,bytes]=data;
      clips[id]=await ac.decodeAudioData(bytes);
      if(id!=='tribun')return;
      stand=ac.createBufferSource();stand.buffer=clips.tribun;stand.loop=true;
      stand.connect(ambience);stand.start();mixCrowd(.77,.13);
      $('sound').classList.toggle('on',!muted);
    }).catch(()=>{});
    noise(580,.029,0);noise(1430,.012,0);
  }catch{ac=null}
}
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#sound'))soundStart();
},{capture:true});
document.addEventListener('keydown',e=>{
  if(!e.target.closest('#sound')&&['Enter','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))soundStart();
});
function noise(freq,vol,duration){
  if(!ac||!buffer)return;
  let s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain(),now=ac.currentTime;
  s.buffer=buffer;s.loop=true;f.type='bandpass';f.frequency.value=freq;f.Q.value=.85;
  s.connect(f).connect(g).connect(bus);s.start();
  if(!duration){g.gain.value=vol;return}
  g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(vol,now+duration*.12);
  g.gain.exponentialRampToValueAtTime(.0001,now+duration);s.stop(now+duration);
}
function tone(a,b,v,d,delay=0){
  if(!ac)return;
  const osc=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+delay;
  osc.frequency.setValueAtTime(a,t);osc.frequency.exponentialRampToValueAtTime(b,t+d);
  g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);
  osc.connect(g).connect(bus);osc.start(t);osc.stop(t+d);
}

// Positions are in goal heights from the centre of the goal line.
function resting(){
  return {x:Math.sin(clock*1.95)*.205,y:.402+.006*Math.sin(clock*5.6),h:.795,index:0,side:1,angle:Math.sin(clock*1.95)*.024};
}
function pose(s,t,after){
  if(!s)return resting();
  const sign=s.dir, jump=s.high, k=s.origin, land=clamp(after/.56);
  if(!sign){
    const h=s.ty>.67?.8:.68,reach=s.ty>.67?.113:0;
    const u=smooth((t-.12)/.8);
    return {index:s.ty>.67||t<.27?0:1,side:1,h:lerp(.795,h,u),x:lerp(k,s.dx,u),
      y:lerp(.4,h/2+reach*(1-land*land),u),angle:0};
  }
  if(t<.34){
    const u=smooth(t/.34);
    return {index:t<.14?0:1,side:1,h:.79-.115*u,x:k+sign*.104*u,y:.402-.064*u,angle:sign*.22*u};
  }
  const u=clamp((t-.34)/.66);
  const h=jump?.732:.498;
  const endY=jump?clamp(s.dy-.285,.39,.68):clamp(s.dy+.056,.204,.534);
  const y=lerp(.36,endY,u)+.078*Math.sin(PI*u);
  const x=lerp(k+.10*sign,s.dx-sign*(jump?.289:.43),u)+sign*.08*land;
  const angle=sign*((jump?-.46:-.76)*(1-u)+(jump?.74:.21)*smooth(land));
  return {index:jump?2:3,h,side:-sign,x,y:lerp(y,jump?.157:.17,land**1.65),angle};
}
function drawMan(c,p){
  const img=sprites[p.index],h=p.h*G,w=h*img.width/img.height;
  const x=C+p.x*G,y=F-p.y*G;
  const lift=p.air?clamp((p.y-.31)*2):0;
  shadow(c,x,F+.012*G,G*(p.index<2?.33:p.index<4?.55:.32+lift*.1),.046*G,.63-lift*.42);
  if(p.index<2)for(const d of [-1,1])shadow(c,x+d*w*.395,F,G*.111,G*.02,.87);
  c.save();c.translate(x,y);c.rotate(p.angle);c.scale(p.side,1);
  c.drawImage(img,-w*(p.px??.5),-h*(p.py??.5),w,h);c.restore();
  $('tag').style.left=x+'px';$('tag').style.top=(y-h/2-Math.min(G*.05,13))+'px';
}
// Use the actual opaque area of the chosen frame for contact, including gloves.
function contact(p,x,y){
  const img=sprites[p.index],c=img.getContext('2d',{willReadFrequently:true});
  const dx=x-p.x,dy=p.y-y,cs=Math.cos(p.angle),sn=Math.sin(p.angle),z=img.height/p.h;
  const u=Math.round(img.width/2+(dx*cs+dy*sn)*p.side*z);
  const v=Math.round(img.height/2+(dy*cs-dx*sn)*z);
  const r=Math.round(.048*z);
  if(u<-r||v<-r||u>=img.width+r||v>=img.height+r)return false;
  const mask=c.getImageData(u-r,v-r,2*r+1,2*r+1).data;
  for(let i=-r;i<=r;i+=2)for(let j=-r;j<=r;j+=2)
    if(i*i+j*j<=r*r&&mask[4*((i+r)*(2*r+1)+j+r)+3]>115)return true;
  return false;
}
// All distances are in goal heights. A clean miss cannot be saved.
function classifyShot(s){
  const x=Math.abs(s.tx),y=s.ty,r=.044,post=.041;
  const beyond=Math.hypot(Math.max(0,x-1.5-post),Math.max(0,y-1-post));
  if(beyond>r)return 'AUT!';
  if(contact(pose(s,1,0),s.tx,y))return 'KURTARDI!';
  return x+r>=1.5||y+r>=1?'DİREK!':'GOL!';
}
function shoot(){
  if(phase!=='ready'||!aim||paused)return;
  soundStart();
  const q=power(),speed=Math.round(73+54*q);
  const scatter=.014+Math.max(0,q-.85)*1.05;
  const x=aim.x+scatter*(Math.random()*2-1),y=Math.max(.044,aim.y+scatter*(Math.random()*2-1));
  const origin=resting().x,delta=x-origin;
  const difficulty=presets[level];
  const read=Math.random()<Math.min(.97,difficulty.read-difficulty.penalty*q+results.length*.013);
  const dir=read?(Math.abs(delta)<.31?0:Math.sign(delta)):(Math.random()<.21?0:(delta>0?-1:1));
  const high=read?y>.49:Math.random()>.5;
  const reach=difficulty.range-q*.31;
  const dx=dir?origin+dir*clamp(Math.abs(delta)+(.5-Math.random())*difficulty.error,.58,reach):clamp(x,-.205,.205);
  const dy=read?y:.15+Math.random()*.73;
  shot={tx:x,ty:y,dx,dy,dir,high,speed,origin,duration: .8-q*.34,elapsed:0,spin:x*.065,scored:false};
  shot.outcome=classifyShot(shot);
  shot.fx=Math.sign(x||1)*(.45+Math.random()*.45);
  play();
}
function play(){
  options.forEach(b=>b.disabled=true);
  mixCrowd(.38,.08);
  phase='flight';aim=null;pointer=null;shot.elapsed=0;shot.scored=false;shot.cue=0;
  $('speed').textContent=shot.speed;
  $('result').textContent='';$('tag').hidden=$('meter').hidden=$('hint').hidden=true;
  $('replay').hidden=!replaying;
  tone(176,39,.86,.24);noise(880,.66,.14);noise(2300,.19,.065);
  particles.length=0;
  for(let i=0;i<26;i++)particles.push({dx:Math.random()-.5,dy:Math.random()*.35,light:Math.random()});
}
function score(s){
  s.scored=true;
  const goal=s.outcome==='GOL!';
  if(!replaying){
    results.push(s.outcome);
    if(goal)goals++;
    if(goals>record){record=goals;try{localStorage.setItem(presets[level].key,record)}catch{}}
    hud();
  }
  reaction(goal);
  mixCrowd(goal?.97:.53,.19);
  if(goal){
    noise(3300,.12,.33);
    [392,493.88,587.33,784].forEach((n,i)=>tone(n,n,.066,.39,.1+i*.085));
  }else if(s.outcome==='DİREK!'){
    tone(1120,980,.34,.69);tone(517,496,.35,.39);noise(1760,.29,.15);
  }else if(s.outcome==='KURTARDI!'){tone(119,48,.7,.19);noise(650,.82,.26);noise(440,.33,.83)}
  else noise(430,.4,1);
  const el=$('result');el.style.color=goal?lime:s.outcome==='AUT!'?'#ffcf58':'#fff';el.textContent=s.outcome;
  if(!less)el.animate([{opacity:0,scale:'.73'},{opacity:1,scale:'1.05',offset:.55},{scale:'1'}],{duration:260});
}
function ready(){
  options.forEach(b=>b.disabled=false);
  mixCrowd(.77);
  phase='ready';pointer=null;aim=null;shot=null;replaying=false;
  $('hint').hidden=$('tag').hidden=false;
  $('result').textContent='';$('replay').hidden=true;
  $('instruction').textContent=matchMedia('(pointer:coarse)').matches?'Kaleye dokun veya topu sürükle':'Kaleye tıkla veya topu sürükle';
  hud();
}
function finish(){
  phase='end';$('replay').hidden=true;$('result').textContent='';
  $('rules').hidden=true;$('finish').hidden=false;
  mixCrowd(.46);
  $('finalLevel').textContent=presets[level].label.toLocaleUpperCase('tr')+' SEVİYE';
  $('verdict').textContent=goals===5?'KUSURSUZ SERİ':goals>=3?'SERİYİ KAZANDIN':'SERİYİ TAŞKIN KAZANDI';
  $('finalScore').textContent=goals+' / 5 GOL';
  $('summary').innerHTML=dots.innerHTML;
  const saves=results.filter(a=>a==='KURTARDI!').length;
  const outs=results.filter(a=>a==='AUT!').length;
  const posts=results.filter(a=>a==='DİREK!').length;
  $('report').textContent=saves+' kurtarış · '+outs+' aut · '+posts+' direk';
  panel.showModal();
}
function ballPath(t,s){
  const k=1-(1-t)/(1+1.32*t),r=lerp(R,G*.044,k);
  return {x:C+G*(s.tx*k+s.spin*Math.sin(k*PI)),y:lerp(Y,F-s.ty*G,k)-G*.41*k*(1-k),r,
    floor:lerp(Y+R,F,k)};
}
function rebound(s,a){
  const x=C+s.tx*G,y=F-s.ty*G,dt=clamp(a,0,1.35),k=1-Math.exp(-10*dt);
  if(s.outcome==='GOL!'){
    const f=clamp(dt-.13,0,.9);
    const b=Math.min(.88,s.ty)*Math.max(0,1-3.3*f*f)+Math.max(0,1-Math.abs(f-.68)*8)*.11;
    return {x:lerp(x,C,k*.081),y:Math.min(F-G*.086,lerp(y,F-G*(.086+b),k)),r:G*.041,floor:F-G*.044};
  }
  if(s.outcome==='AUT!')return {x:x+(x-C)*dt*.94,y:y-G*(s.ty>1?.73*dt:.15*dt-.31*dt*dt),r:G*.044/(1+dt),floor:F-G*.12*dt};
  const post=s.outcome==='DİREK!',bounce=dt*.92;
  return {x:x+G*bounce*s.fx*(post?-1.8:2.7),y:Math.min(F+G*.38*dt,y+G*(-.44*dt+1.55*dt*dt)),r:G*(.044+.075*dt),floor:F+G*.52*dt};
}
function drawBall(c,b,t){
  const {x,y,r,floor}=b;
  if(!t){
    c.save();c.translate(x,floor);c.scale(1,.23);disc(c,0,0,R*1.25,'#f8fff6db');c.restore();
    shadow(c,x,floor,R*2.05,R*.42,.87);
  }
  shadow(c,x,floor,r*1.28,r*.26,clamp(.88-(floor-y-r)/G,.12,.89));
  c.save();c.translate(x,y);c.rotate(t*(shot?.tx||0)*1.4);
  c.drawImage(ball(-t*1.53),-r,-r,2*r,2*r);c.restore();
}
function guide(c){
  const q=power(),s={tx:aim.x,ty:aim.y,spin:aim.x*.065};
  const x=C+aim.x*G,y=F-aim.y*G;
  const color=q>.85||aim.y>=.956||Math.abs(aim.x)>=1.456?'#ff784d':lime;
  c.save();
  for(let i=1;i<=12;i++){
    const p=ballPath(i/15,s);c.globalAlpha=.28+i*.05;
    disc(c,p.x,p.y,Math.max(1.4,R*.069*(1-i/24)),'white');
  }
  c.globalAlpha=1;c.strokeStyle=color;c.lineWidth=2.5;c.shadowBlur=5;c.shadowColor='#021538';
  c.beginPath();c.arc(x,y,Math.max(11,G*.063),0,2*PI);c.stroke();disc(c,x,y,3,color);c.restore();
  if(pointer!==null){
    $('charge').style.clipPath='inset(0 '+(100-100*q)+'% 0 0)';
    $('speed').textContent=Math.round(73+q*54);
  }
}

function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min(.05,(now-prev)*.001);prev=now;
  if(paused||!loaded||phase==='end')return;
  clock+=dt;
  const c=ctx,s=shot;
  let t=0,a=0,impact=null;
  if(s){
    s.elapsed+=dt*(replaying?(s.elapsed<s.duration+.53?.48:.78):1);t=clamp(s.elapsed/s.duration);a=Math.max(0,s.elapsed-s.duration);
    if(t===1&&!s.scored)score(s);
    responseSound(s,a);
    if(a>reactionDuration(s)){
      if(results.length===5)finish();else ready();
      return;
    }
    if(a&&s.outcome==='GOL!'&&a<.85)impact={x:C+G*s.tx,y:F-G*s.ty,k:Math.sin(a*15)*Math.exp(-a*4)*2};
  }
  const p=responsePose(s,a,pose(s,t,a));
  c.save();
  if(s&&!less){
    const exit=1-smooth((a-reactionDuration(s)+.37)/.37);
    const focus=smooth((a-.35)/.53)*exit*(reactionDuration(s)>1.4?1:0);
    const zoom=1+(.084+(replaying?.075:0))*smooth(t)*exit+.12*focus;
    const shake=a&&s.outcome!=='AUT!'?Math.sin(a*92)*4*Math.exp(-a*14):0;
    const pivotX=C+G*p.x*focus,pivotY=F-G*(.5+.49*focus);
    c.translate(pivotX,pivotY+shake);c.scale(zoom,zoom);c.translate(-pivotX,-pivotY);
  }
  c.drawImage(scene,0,0,W,H);flashLights(c);goal(c,impact);
  const b=s?(a?rebound(s,a):ballPath(t,s)):{x:C,y:Y,r:R,floor:Y+R};
  const behind=a&&['GOL!','AUT!'].includes(s.outcome);
  if(behind){
    if(s.outcome==='AUT!')c.globalAlpha=1-smooth((a-.26)/.42);
    drawBall(c,b,t+a*.36);c.globalAlpha=1;
  }
  drawMan(c,p);
  celebration(c,p,a);
  if(!s&&aim)guide(c);
  if(s&&t<.65&&!less){
    c.globalAlpha=1-t/.65;
    for(let i of particles)disc(c,C+R*i.dx*11*t,Y+R+R*(4*t*t-i.dy*t*9),R*.04,i.light<.6?'#426114':'#aadb54');
    c.globalAlpha=1;
  }
  if(!behind&&a<1.27){
    c.globalAlpha=1-smooth((a-.9)/.37);
    drawBall(c,b,t+a*.39);
    c.globalAlpha=1;
  }
  c.restore();
}
function power(){return pointer===null?.25:clamp(.25+(clock-held)*.83)}
function target(e){
  const x=(e.clientX-C)/G,y=(F-e.clientY)/G;
  return {x:clamp(x,-2.45,2.45),y:clamp(y,.045,1.64)};
}
function cancel(){
  if(phase!=='ready')return;
  pointer=null;aim=null;$('meter').hidden=true;$('hint').hidden=false;
  $('speed').textContent=lastSpeed||'–';
}
let lastSpeed=null;
field.onpointerdown=e=>{
  if(phase!=='ready'||pointer!==null||paused||e.button!==0)return;
  const onBall=Math.hypot(e.clientX-C,e.clientY-Y)<R*1.75;
  if(!onBall&&e.clientY>F+G*.18)return;
  soundStart();field.setPointerCapture(e.pointerId);pointer=e.pointerId;
  lastSpeed=$('speed').textContent;
  held=clock;aim=onBall?{x:0,y:.49}:target(e);
  $('meter').hidden=false;$('hint').hidden=true;
};
field.onpointermove=e=>{
  if(phase!=='ready'||paused)return;
  if(pointer!==null){
    if(e.pointerId===pointer)aim=target(e);
    return;
  }
  if(e.pointerType==='mouse')aim=e.clientY<=F+.18*G?target(e):null;
};
field.onpointerup=e=>{
  if(e.pointerId!==pointer)return;
  if(e.clientY>F+.22*G){cancel();return}
  aim=target(e);shoot();
};
field.onpointercancel=cancel;
field.onpointerleave=()=>{if(pointer===null)aim=null};
field.oncontextmenu=e=>e.preventDefault();
window.addEventListener('blur',()=>{if(pointer!==null)cancel()});
window.addEventListener('keydown',e=>{
  if(panel.open||phase!=='ready'||e.metaKey||e.altKey||e.ctrlKey)return;
  if(e.key==='Escape'){cancel();return}
  if(e.key.startsWith('Arrow')){
    e.preventDefault();field.focus();aim??={x:0,y:.48};
    aim.x=clamp(aim.x+(e.key==='ArrowRight'?.075:e.key==='ArrowLeft'?-.075:0),-1.62,1.62);
    aim.y=clamp(aim.y+(e.key==='ArrowUp'?.06:e.key==='ArrowDown'?-.06:0),.05,1.15);
  }
  if(e.code==='Space'&&document.activeElement.tagName!=='BUTTON'){
    e.preventDefault();if(pointer!==null||e.repeat)return;
    soundStart();pointer='key';held=clock;aim??={x:0,y:.48};lastSpeed=$('speed').textContent;
    $('meter').hidden=false;$('hint').hidden=true;
  }
});
window.addEventListener('keyup',e=>{if(e.code==='Space'&&pointer==='key')shoot()});
$('help').onclick=()=>{
  if(pointer!==null)cancel();paused=true;
  $('rules').hidden=false;$('finish').hidden=true;panel.showModal();
};
function resume(){panel.close();paused=false;field.focus()}
$('resume').onclick=resume;
panel.oncancel=e=>{e.preventDefault();if(phase==='end')$('restart').click();else resume()};
$('restart').onclick=()=>{resume();resetSeries()};
$('watch').onclick=()=>{resume();replaying=true;play()};
$('sound').onclick=()=>{
  muted=!muted;if(!muted)soundStart();if(bus)bus.gain.setTargetAtTime(muted?0:.74,ac.currentTime,.018);
  $('sound').classList.toggle('on',!!stand&&!muted);
  $('wave').setAttribute('d',muted?'M16 9l6 6m-6 0 6-6':'M16 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14');
  $('sound').ariaLabel=$('sound').title=muted?'Sesi aç':'Sesi kapat';field.focus();
};
if(!document.fullscreenEnabled)$('full').hidden=true;
$('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{$('full').hidden=true}field.focus();
};
document.onfullscreenchange=()=>{$('full').ariaLabel=$('full').title=document.fullscreenElement?'Tam ekrandan çık':'Tam ekran'};
document.onvisibilitychange=()=>{if(ac)(document.hidden?ac.suspend():ac.resume()).catch(()=>{})};
window.addEventListener('resize',fit);
hud();fit();
bg.src='stadyum.webp';keeper.src='kaleci.webp';
actions.src='tepkiler.webp';
Promise.all([bg.decode(),keeper.decode(),actions.decode()]).then(()=>{
  sheet.concat(moves).forEach(([x,y,w,h],i)=>{
    const tile=sprites[i];tile.width=w;tile.height=h;
    const c=tile.getContext('2d',{willReadFrequently:true});
    c.drawImage(i<4?keeper:actions,x,y,w,h,0,0,w,h);
    if(i>=4){
      const frame=c.getImageData(0,0,w,h);
      for(let j=3;j<frame.data.length;j+=4)
        if(frame.data[j]<42)frame.data[j]=0;
      c.putImageData(frame,0,0);
    }
    if(i===2){c.clearRect(548,140,42,242);c.clearRect(150,0,440,5)}
    if(i===3)c.clearRect(0,314,56,31);
  });
  ball=football();loaded=true;fit();ready();requestAnimationFrame(frame);
}).catch(()=>{$('instruction').textContent='Saha yüklenemedi. Sayfayı yenileyin.'});
