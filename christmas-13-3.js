(function sheepSoundPlayer(){

let sleepTimer=null;
// Adaptation of the approved Christmas audio v5.1; the .mp3 tracks are unchanged.
const $=s=>document.querySelector(s),clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const defaults=[0,0,0,0,0,72,80],values=[...defaults];
const definitions=['Magic','Jingle','Snowfall','Echo','Space','Tempo','Volume'];
let playing=false,busy=false,effects=null,effectPending=false,preferDirect=false,attempt=0,tracks=[...document.querySelectorAll('audio[data-track]')],manual=false;
const knobs=[],LOOP=64,LOOP_SECONDS=64*60/72,DURATION=4*LOOP_SECONDS;
const originalSources=tracks.map(a=>a.getAttribute('src')), mediaURLs=originalSources.map(src=>{
 try{if(!src.startsWith('data:'))return src;const b=atob(src.split(',')[1]);const bytes=new Uint8Array(b.length);for(let n=0;n<b.length;n++)bytes[n]=b.charCodeAt(n);return URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}))}catch{return src}
});
tracks.forEach((a,i)=>{a.src=mediaURLs[i];a.loop=true;a.preload='auto';a.playsInline=true;a.load()});
const scene=$('.scene'), snow=$('.falling-snow'),garland=$('.garland-lights'),litScene=$('.christmas-lit-scene'),video=$('#christmasVideo');
function paintMeteorShower(ctx,w,h,stars,level){
 if(!ctx)return;
 ctx.clearRect(0,0,w,h);
 ctx.save();
 ctx.globalCompositeOperation='screen';
 const sat=v=>Math.max(0,Math.min(1,v));
 const smooth=v=>{v=sat(v);return v*v*(3-2*v)};
 for(const s of stars){
  const u=s.age/s.life;
  if(u<0||u>=1)continue;
  const x=(s.x+s.dx*s.age)*w,y=(s.y+s.dy*s.age)*h;
  // A soft sky-only fade keeps the moon, sheep, and title readable.
  const a=smooth(u/.15)*smooth((1-u)/.28)*smooth((x/w-.245)/.055)*smooth((.25-y/h)/.055);
  if(a<.003)continue;
  const velX=s.dx*w,velY=s.dy*h,mag=Math.hypot(velX,velY),ux=velX/mag,uy=velY/mag;
  const len=s.tail*w*(.55+.45*smooth(u/.25));
  const tx=x-ux*len,ty=y-uy*len,px=-uy,py=ux,r=s.size*w/900;
  const gold='rgba(255,215,146,';
  const g=ctx.createLinearGradient(tx,ty,x,y);
  g.addColorStop(0,gold+'0)');
  g.addColorStop(.31,gold+(a*.05)+')');
  g.addColorStop(.72,gold+(a*.27)+')');
  g.addColorStop(.96,'rgba(255,231,173,'+(a*.78)+')');
  g.addColorStop(1,'rgba(255,247,219,'+(a*.95)+')');
  // Wide, diffuse glow, then a tapered luminous comet trail.
  ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(x,y);
  ctx.strokeStyle=g;ctx.lineWidth=r*2.7;ctx.lineCap='round';ctx.shadowColor='rgba(255,201,112,'+(a*.45)+')';ctx.shadowBlur=r*5;ctx.stroke();
  ctx.shadowBlur=0;
  ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(x+px*r*.64,y+py*r*.64);ctx.lineTo(x-px*r*.64,y-py*r*.64);ctx.closePath();
  ctx.fillStyle=g;ctx.fill();
  // Small soft 4-point star at the head, not an oversized white dot.
  ctx.globalAlpha=a;ctx.shadowColor='#ffe0a6';ctx.shadowBlur=r*4.5;
  ctx.fillStyle='#fff2ce';ctx.beginPath();
  ctx.moveTo(x,y-r*2.1);ctx.lineTo(x+r*.51,y-r*.46);ctx.lineTo(x+r*1.65,y);
  ctx.lineTo(x+r*.51,y+r*.46);ctx.lineTo(x,y+r*2.1);ctx.lineTo(x-r*.51,y+r*.46);ctx.lineTo(x-r*1.65,y);ctx.lineTo(x-r*.51,y-r*.46);
  ctx.closePath();ctx.fill();ctx.shadowBlur=0;ctx.globalAlpha=1;
  ctx.fillStyle='rgba(255,255,242,'+(a*.8)+')';ctx.beginPath();ctx.arc(x,y,r*.52,0,Math.PI*2);ctx.fill();
 }
 ctx.restore();
}


const meteorCanvas=$('.christmas-magic');
let meteorCtx=null;try{meteorCtx=meteorCanvas.getContext('2d',{alpha:true})}catch{}
const reduceMotion=typeof window.matchMedia==='function'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let meteorRAF=0,meteorPrevious=0,meteorLevel=0,meteorNext=0,meteorSeed=9187;
let meteors=[];
const meteorRand=()=>{meteorSeed=(1664525*meteorSeed+1013904223)>>>0;return meteorSeed/4294967296};
function meteorInterval(level){return (4.1-3.66*Math.pow(level,.62))*(.84+meteorRand()*.36)}
function spawnMeteor(fraction=0){
 const left=meteorRand()<.34;
 const life=1.35+meteorRand()*.60;
 meteors.push({
  x:left?.385+meteorRand()*.075:.81+meteorRand()*.17,
  y:left?.02+meteorRand()*.07:.035+meteorRand()*.08,
  dx:-(left?.060+meteorRand()*.035:.088+meteorRand()*.052),
  dy:.052+meteorRand()*.034,
  age:life*fraction,life,
  tail:.065+meteorRand()*.042,size:1.55+meteorRand()*.63
 });
}
function drawMeteors(){if(meteorCtx)paintMeteorShower(meteorCtx,meteorCanvas.width,meteorCanvas.height,meteors,meteorLevel)}
function meteorFrame(now){
 meteorRAF=0;
 if(!playing||document.hidden||!meteorLevel||reduceMotion)return;
 const dt=meteorPrevious?Math.min(.075,(now-meteorPrevious)/1000):0;
 meteorPrevious=now;
 for(const s of meteors)s.age+=dt;
 meteors=meteors.filter(s=>s.age<s.life);
 meteorNext-=dt;
 if(meteorNext<=0){if(meteors.length<5)spawnMeteor();meteorNext=meteorInterval(meteorLevel)}
 drawMeteors();
 meteorRAF=requestAnimationFrame(meteorFrame);
}
function syncMeteorShower(){
 const level=values[0]/100,previous=meteorLevel;
 meteorLevel=level;
 meteorCanvas.style.opacity=level===0?0:.32+.63*Math.pow(level,.67);
 if(level===0){
  if(meteorRAF)cancelAnimationFrame(meteorRAF);
  meteorRAF=0;meteorPrevious=0;meteorNext=0;meteors=[];drawMeteors();return;
 }
 if(previous===0){spawnMeteor(.35);meteorNext=meteorInterval(level)}
 if(level>previous)meteorNext=Math.min(meteorNext,meteorInterval(level));
 // On pause or reduced-motion, show a small static preview; Play resumes
 // the meteor flight. Density follows Magic, not Snowfall.
 if(!playing||document.hidden||reduceMotion){
  if(meteorRAF)cancelAnimationFrame(meteorRAF);meteorRAF=0;meteorPrevious=0;
  const target=1+Math.floor(level*3);
  while(meteors.length<target)spawnMeteor(.20+meteorRand()*.44);
  if(meteors.length>target)meteors=meteors.slice(0,target);
  drawMeteors();
 }else if(meteorCtx&&!meteorRAF){
  drawMeteors();meteorPrevious=0;meteorRAF=requestAnimationFrame(meteorFrame);
 }
}

const particles=[];
let seed=2243;const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
for(let i=0;i<144;i++){
 const p=document.createElement('span'),large=i>5&&i%11===0;
 p.className='snow-particle'+(large?' flake':'');if(large)p.textContent='❄';
 const dur=5.8+rand()*10.5; p.style.setProperty('--x',rand()*100+'%');p.style.setProperty('--size',(large?.8+rand()*.85:.12+rand()*.27)+'cqw');p.style.setProperty('--duration',dur+'s');p.style.setProperty('--delay',-rand()*dur+'s');p.style.setProperty('--drift',(rand()*2-1)*7+'cqw');snow.append(p);particles.push(p)
}
const bulbs=[[92, 645], [132, 662], [201, 683], [296, 674], [396, 695], [518, 679], [620, 716], [778, 715], [880, 735], [989, 715], [1104, 714], [1216, 715], [1310, 680], [1431, 687], [1514, 661], [1633, 672], [1710, 650], [1778, 656], [1815, 640], [800, 421], [830, 431], [861, 453], [879, 443], [984, 467], [1019, 479], [1047, 468], [1074, 454]];
bulbs.forEach(([x,y],i)=>{const p=document.createElement('i');p.className='garland-glow'+(i>=19?' little':'');p.style.left=x/1920*100+'%';p.style.top=y/1080*100+'%';p.style.setProperty('--twinkle',2.2+rand()*2.2+'s');p.style.setProperty('--phase',-rand()*4+'s');garland.append(p)});

// Native 60 fps scene: original video speed at 72 BPM.
const SCENE_SPEED_AT_72=1;
video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;
try{
 const originalVideo=video.getAttribute('src');
 if(originalVideo?.startsWith('data:video/')){
  const raw=atob(originalVideo.split(',')[1]),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  video.src=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));
 }
}catch{}
const SHEEP_CROSSINGS=[1.216667,2.4,3.816667,5.333333,6.3,7.25,8.383333,9.7];
let sheepCount=0,sheepPrevious=0,videoFrameHandle=null;
let lastShownSheep=-1;
function showSheepCount(){if(sheepCount!==lastShownSheep){$('#sheepCount').textContent=String(sheepCount).padStart(3,'0');lastShownSheep=sheepCount;sleepTimer?.sync()}}
function countSheep(now=video.currentTime){
 if(!playing||video.seeking||!Number.isFinite(now))return;
 const prev=sheepPrevious;
 if(now<prev-.25){
  sheepCount+=SHEEP_CROSSINGS.filter(t=>t>prev||t<=now).length;
 }else if(now>=prev){
  sheepCount+=SHEEP_CROSSINGS.filter(t=>t>prev&&t<=now).length;
 }
 sheepPrevious=now;showSheepCount();
}
function scheduleVideoCounter(){
 if(videoFrameHandle!==null||!playing||document.hidden||typeof video.requestVideoFrameCallback!=='function')return;
 videoFrameHandle=video.requestVideoFrameCallback((_,frame)=>{videoFrameHandle=null;countSheep(frame.mediaTime);scheduleVideoCounter()});
}
video.addEventListener('timeupdate',()=>{if(typeof video.requestVideoFrameCallback!=='function')countSheep()});
function playScene(){
 video.playbackRate=SCENE_SPEED_AT_72*values[5]/72;
 try{const p=video.play();if(p&&p.catch)p.catch(()=>{});}catch{}
}
function pauseScene(){
 countSheep();video.pause();
 if(videoFrameHandle!==null&&typeof video.cancelVideoFrameCallback==='function')video.cancelVideoFrameCallback(videoFrameHandle);
 videoFrameHandle=null;
}
function resetScene(){
 sheepCount=0;sheepPrevious=0;try{video.currentTime=0}catch{}showSheepCount();
}

const playSVG='<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M16 8 Q13 6 13 10 V38 Q13 42 17 40 L39 27 Q43 24 39 21 Z"/></svg>';
const pauseSVG='<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="9" y="5" width="11" height="38" rx="5.5"/><rect x="28" y="5" width="11" height="38" rx="5.5"/></svg>';
function status(s,error=false){$('#status').textContent=s;$('#status').style.color=error?'#ffd0c7':'';$('#status').setAttribute('role','status')}
function syncSceneActivity(){
 const visiblePlaying=playing&&!document.hidden;
 scene.classList.toggle('active',visiblePlaying);syncMeteorShower();
 if(visiblePlaying){if(video.paused)playScene();scheduleVideoCounter()}else pauseScene();sleepTimer?.sync();
}
function updateTransport(){const p=$('#play');p.innerHTML=playing?pauseSVG:playSVG;p.setAttribute('aria-label',playing?'Pause':'Play');syncSceneActivity()}
document.addEventListener('visibilitychange',syncSceneActivity);
function visuals(i=-1){
 if(i===-1||i===0)syncMeteorShower();
 if(i===-1||i===2){
  const level=values[2]/100,amount=2+level*(particles.length-2);for(let j=0;j<particles.length;j++){const opacity=clamp(amount-j,0,1)*(.30+(j%5)*.135);particles[j].style.opacity=opacity;particles[j].classList.toggle('snow-visible',opacity>0)}
 }
 if(i===-1||i===1){const jingleLevel=values[1]/100;litScene.style.opacity=Math.pow(jingleLevel,.80);garland.style.opacity=jingleLevel*.90;garland.classList.toggle('is-lit',jingleLevel>0)}
}
function setVol(smoothing=.045){
 for(let i=0;i<4;i++){const v=(i===0?1:Math.pow(values[i-1]/100,1.2))*values[6]/100*(sleepTimer?.fade??1);
  if(effects){tracks[i].volume=1;effects.gains[i].gain.setTargetAtTime(v,effects.ctx.currentTime,smoothing)}
  else tracks[i].volume=v;
 }
}
function setTempo(){video.playbackRate=SCENE_SPEED_AT_72*values[5]/72;for(const a of tracks){a.preservesPitch=true;if('webkitPreservesPitch'in a)a.webkitPreservesPitch=true;if('mozPreservesPitch'in a)a.mozPreservesPitch=true;a.playbackRate=values[5]/72}}
function applyEffects(){if(!effects)return;const {ctx,echoIn,spaceIn,delay}=effects,t=ctx.currentTime;echoIn.gain.setTargetAtTime(values[3]/100*.42,t,.06);spaceIn.gain.setTargetAtTime(values[4]/100*.68,t,.07);delay.delayTime.setTargetAtTime(60/values[5]*.75,t,.09)}
function draw(i){const {k,el}=knobs[i],min=i===5?40:0,f=(values[i]-min)/(100-min);
 k.style.setProperty('--arc',270*f+'deg');k.style.setProperty('--fill',100*f);k.style.setProperty('--visible',f>0?1:0);k.style.setProperty('--halo',.18+.20*f);el.querySelector('.face').style.setProperty('--angle',-135+270*f+'deg');
 k.setAttribute('aria-valuenow',values[i]);k.setAttribute('aria-valuetext',values[i]+(i===5?' BPM':'%'));el.querySelector('.value').textContent=values[i]+(i===5?' BPM':'%');el.querySelector('input').value=values[i];
}
function change(i,v){
 values[i]=clamp(v,i===5?40:0,100);draw(i);if(i<3)visuals(i);
 if(i===5){sleepTimer?.sync();setTempo();applyEffects()}else if(i===3||i===4){if(playing&&!effects&&(values[3]||values[4])){preferDirect=false;enableEffects(true)}applyEffects()}else setVol()
}
const flakeSVG='<svg viewBox="0 0 32 28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(16 14)"><path id="small-snow-arm" d="M0 0V-12M-4 -9 0 -5 4 -9"/><use href="#small-snow-arm" transform="rotate(60)"/><use href="#small-snow-arm" transform="rotate(120)"/><use href="#small-snow-arm" transform="rotate(180)"/><use href="#small-snow-arm" transform="rotate(240)"/><use href="#small-snow-arm" transform="rotate(300)"/></g></svg>';
const bellSVG='<svg viewBox="0 0 32 28" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22h20c-4-3-4-6.7-4-10a6 6 0 0 0-12 0c0 3.3 0 7-4 10Z"/><path d="M13 25.2c.8 2.2 5.2 2.2 6 0M16 3V1.6"/></svg>';
definitions.forEach((name,i)=>{
 const min=i===5?40:0,el=document.createElement('div');el.className='control';
 const icon=i===1?'<span class="control-icon" aria-hidden="true">'+bellSVG+'</span>':i===2?'<span class="control-icon" aria-hidden="true">'+flakeSVG+'</span>':'<img class="control-icon" src="icons/'+(i===0?2:i)+'.png" alt="" aria-hidden="true">';
 el.innerHTML='<div class="knob"><div class="face"></div><svg class="dial-ring" viewBox="0 0 100 100" aria-hidden="true"><path class="dial-track" d="M18.18 81.82 A45 45 0 1 1 81.82 81.82" pathLength="100"/><path class="dial-halo" d="M18.18 81.82 A45 45 0 1 1 81.82 81.82" pathLength="100"/><path class="dial-lit" d="M18.18 81.82 A45 45 0 1 1 81.82 81.82" pathLength="100"/></svg></div>'+icon+'<div class="name">'+name+'</div><div class="value"></div><input aria-label="'+name+'" type="range" min="'+min+'" max="100" value="'+values[i]+'">';
 $('#controls').append(el);
 const k=el.querySelector('.knob');knobs.push({k,el});let drag=null;
 const apply=v=>{v=Math.round(clamp(v,min,100));if(v!==values[i])change(i,v)};
 el.querySelector('input').oninput=e=>apply(+e.target.value);
 k.addEventListener('pointerdown',e=>{if(drag||!e.isPrimary||e.button!==0)return;e.preventDefault();k.setPointerCapture(e.pointerId);k.classList.add('dragging');drag={id:e.pointerId,y:e.clientY,value:values[i]}});
 k.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const dy=drag.y-e.clientY;drag.y=e.clientY;drag.value=clamp(drag.value+dy*(100-min)/Math.max(90,k.clientHeight*.9),min,100);apply(drag.value)});
 const finish=e=>{if(!drag||e.pointerId!==drag.id)return;drag=null;k.classList.remove('dragging');if(k.hasPointerCapture(e.pointerId))k.releasePointerCapture(e.pointerId)};
 k.addEventListener('pointerup',finish);k.addEventListener('pointercancel',finish);k.addEventListener('lostpointercapture',finish);
 window.addEventListener('blur',()=>{if(drag){const id=drag.id;drag=null;k.classList.remove('dragging');if(k.hasPointerCapture(id))k.releasePointerCapture(id)}});
 k.addEventListener('wheel',e=>{e.preventDefault();if(e.deltaY)apply(values[i]+(e.deltaY<0?2:-2))},{passive:false});
 k.tabIndex=0;k.setAttribute('role','slider');k.setAttribute('aria-label',name);k.setAttribute('aria-valuemin',min);k.setAttribute('aria-valuemax',100);if(i===4)k.title='Space — реверберация';if(i===3)k.title='Echo — повторение звука';
 k.addEventListener('keydown',e=>{const steps={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1};if(e.key in steps){e.preventDefault();apply(values[i]+steps[e.key])}else if(e.key==='Home'||e.key==='End'){e.preventDefault();apply(e.key==='Home'?min:100)}});
 k.addEventListener('dblclick',()=>apply(defaults[i]));draw(i);
});
function current(){return Number.isFinite(tracks[0].currentTime)?tracks[0].currentTime:0}
function seek(a,t){try{if(a.readyState>0)a.currentTime=Math.max(0,Math.min(t,(a.duration||DURATION)-.02))}catch{}}
function bindTrackEvents(){
 tracks.forEach((a,i)=>a.addEventListener('error',()=>{
  if(a.getAttribute('src')!==originalSources[i]){mediaURLs[i]=originalSources[i];a.src=originalSources[i];a.load()}
 }));
 tracks[0].addEventListener('pause',()=>{if(playing&&!busy&&!tracks[0].seeking)pauseAll()});
 tracks[0].addEventListener('error',()=>{if(tracks[0].error)status('Не удалось открыть встроенный MP3. Открой скачанный HTML в браузере.',true)});
 tracks[0].addEventListener('playing',()=>{if(!busy&&!playing){manual=true;status('Играет основная мелодия.')}});
}
bindTrackEvents();setVol();setTempo();
async function startAll(){
 const id=++attempt;busy=true;manual=false;$('#play').disabled=true;
 if(!effects&&!preferDirect)enableEffects(true);
 if(effects&&effects.ctx.state!=='running')effects.ctx.resume().catch(()=>{});
 setVol();setTempo();const t=current();
 for(const a of tracks.slice(1))seek(a,t);
 // All four play calls are made here, synchronously within the click gesture.
 playScene();const requests=tracks.map(a=>{try{return Promise.resolve(a.play())}catch(e){return Promise.reject(e)}});
 const outcomes=Promise.allSettled(requests);
 try{
  await Promise.race([requests[0],new Promise((_,reject)=>setTimeout(()=>reject(new Error('браузер не ответил на запуск')),6500))]);
  if(id!==attempt)return;
  playing=true;updateTransport();status('Колыбельная играет · добавляй слои.');
  outcomes.then(results=>{if(id!==attempt||!playing)return;if(results.slice(1).some(r=>r.status==='rejected'))status('Основная мелодия играет, но одна из партий не запустилась. Нажми паузу и Play ещё раз.',true);else syncTracks(true)});
 }catch(e){if(id===attempt){tracks.forEach(a=>a.pause());playing=false;updateTransport();status('Звук не запустился: '+(e.message||e)+'. Открой скачанный HTML в браузере.',true)}}
 finally{if(id===attempt){busy=false;$('#play').disabled=false}}
}
function pauseAll(){pauseScene();++attempt;busy=false;playing=false;manual=false;tracks.forEach(a=>a.pause());$('#play').disabled=false;updateTransport();status('Пауза · позиция сохранена.')}
$('#play').addEventListener('click',()=>{if(busy)return;if(playing)pauseAll();else startAll()});
$('#reset').addEventListener('click',()=>{resetScene();for(const a of tracks)seek(a,0);defaults.forEach((v,i)=>change(i,v));sleepTimer?.reset();status(playing?'Мелодия с начала.':'Christmas · нажми Play')});
function restoreDirect(){
 const t=current(),was=playing;
 pauseAll();const old=effects;effects=null;effectPending=false;preferDirect=true;
 if(old)try{old.ctx.close()}catch{}
 tracks=tracks.map((a,i)=>{const copy=a.cloneNode(false);copy.src=mediaURLs[i];copy.preload='auto';copy.loop=true;copy.addEventListener('loadedmetadata',()=>seek(copy,t),{once:true});a.replaceWith(copy);return copy});
 bindTrackEvents();values[3]=0;values[4]=0;draw(3);draw(4);setVol();setTempo();
 status(was?'Прямой режим. Нажми Play, чтобы продолжить.':'Прямой режим · без Echo и Space.');
}
window.addEventListener('pagehide',()=>{pauseScene();tracks.forEach(a=>a.pause())});
async function enableEffects(force=false){
 if(effects||effectPending||(!force&&!values[3]&&!values[4]))return;effectPending=true;
 let ctx,connected=false;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('Web Audio недоступен');
  ctx=new Audio();await Promise.race([ctx.resume(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Web Audio не запустился')),5000))]);
  if(ctx.state!=='running')throw Error('Web Audio не запустился');
  if(!force&&!values[3]&&!values[4]){ctx.close();return}
  const gain=v=>{const g=ctx.createGain();g.gain.value=v;return g};
  const mix=gain(1),dry=gain(1),lim=ctx.createDynamicsCompressor();lim.threshold.value=-5;lim.ratio.value=5;lim.knee.value=9;mix.connect(dry);dry.connect(lim);lim.connect(ctx.destination);
  const echoIn=gain(0),delay=ctx.createDelay(2),fb=gain(.29),lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2700;delay.delayTime.value=60/values[5]*.75;
  mix.connect(echoIn);echoIn.connect(delay);delay.connect(lp);lp.connect(fb);fb.connect(delay);lp.connect(lim);
  // The convolver's impulse response MUST use the actual audio-context
  // sample rate. A fixed 22050 Hz impulse can throw NotSupportedError on
  // 44100/48000 Hz systems and used to disable both effects.
  const spaceIn=gain(0);mix.connect(spaceIn);
  let reverbType='convolution';
  try{
   const rev=ctx.createConvolver(),lp2=ctx.createBiquadFilter();
   lp2.type='lowpass';lp2.frequency.value=4100;
   let seed=515;const noise=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296*2-1};
   const sr=ctx.sampleRate,len=Math.round(sr*3.2),buf=ctx.createBuffer(2,len,sr);
   // Smooth, dark stereo room response with a gradual attack and decay.
   for(let ch=0;ch<2;ch++){
    const d=buf.getChannelData(ch);let q=0;
    for(let i=0;i<len;i++){q=.58*q+.42*noise();d[i]=q*(1-i/len)**3.1*Math.min(1,i/(sr*.024))}
   }
   rev.buffer=buf;spaceIn.connect(rev);rev.connect(lp2);lp2.connect(lim);
  }catch(reverbError){
   // A sample-rate-independent, damped, stable feedback-delay room.
   // The Echo graph is already connected and is never disabled by this fallback.
   console.warn('Convolution reverb fallback:',reverbError);
   reverbType='feedback-room';
   for(const [seconds,feedback,cutoff,pan] of [[.071,.55,3800,-.55],[.113,.62,3400,.48],[.157,.67,3000,-.30],[.199,.70,2700,.32]]){
    const d=ctx.createDelay(1),damp=ctx.createBiquadFilter(),f=gain(feedback),wet=gain(.23);
    d.delayTime.value=seconds;damp.type='lowpass';damp.frequency.value=cutoff;
    spaceIn.connect(d);d.connect(damp);damp.connect(f);f.connect(d);damp.connect(wet);
    if(typeof ctx.createStereoPanner==='function'){const p=ctx.createStereoPanner();p.pan.value=pan;wet.connect(p);p.connect(lim)}else wet.connect(lim);
   }
  }
  const gains=[];
  for(let i=0;i<tracks.length;i++){const a=tracks[i],g=gain(a.volume);const src=ctx.createMediaElementSource(a);connected=true;src.connect(g);g.connect(mix);gains.push(g)}
  effects={ctx,gains,echoIn,spaceIn,delay,reverbType};setVol();applyEffects();
 }catch(e){
  console.error('Echo/Space initialization:',e);
  if(ctx)try{ctx.close()}catch{}
  const reason=e?.message||String(e);
  if(connected){restoreDirect();status('Не удалось подключить эффекты: '+reason+'. Прямой режим восстановлен — нажми Play.',true)}
  else{if(values[3]||values[4]){values[3]=0;values[4]=0;draw(3);draw(4);status('Не удалось подключить Echo/Space: '+reason+'. Основная музыка работает.',true)}}
 }finally{effectPending=false}
}
// Piano is the clock master. Align after startup; correct small drift gently
// rather than repeatedly seeking. Media elements keep pitch during rate nudges.
function syncTracks(initial=false){
 if(!playing||tracks[0].paused||tracks[0].seeking)return;
 const t=current(),base=values[5]/72;
 for(const a of tracks.slice(1)){
  if(a.readyState<2||a.paused||a.seeking)continue;
  if(t<.07||t>DURATION-.16){a.playbackRate=base;continue}
  let err=a.currentTime-t;
  if(err>DURATION/2)err-=DURATION;else if(err< -DURATION/2)err+=DURATION;
  if((initial&&Math.abs(err)>.045)||Math.abs(err)>.12){a.playbackRate=base;seek(a,t)}
  else if(Math.abs(err)>.025)a.playbackRate=base*(1-clamp(err*.24,-.024,.024));
  else if(Math.abs(a.playbackRate-base)>.001)a.playbackRate=base;
 }
}
setInterval(()=>syncTracks(false),250);

visuals();updateTransport();

// The display is editable. The running count is kept separately from the input draft.
function createSleepTimer({rateAt72,getCount,getBpm,isPlaying,onFade,onFinish}){
 const field=document.querySelector('#sleepCount'),pill=document.querySelector('#sleepTimerPill');
 let target=0,remaining=0,done=false,fade=1,timeout=0,finishToken=0,editing=false,dirty=false;
 let lastCount=getCount(),lastTime=performance.now(),lastBpm=getBpm(),wasPlaying=isPlaying(),wasHidden=document.hidden;
 const currentRate=()=>rateAt72*getBpm()/72;
 function resize(){field.style.width=Math.max(3,Math.min(5,field.value.length))+'ch';}
 function display(){
  pill.setAttribute('data-active',String(target>0&&!done));
  if(!editing){const text=String(Math.ceil(Math.max(0,remaining))).padStart(3,'0');if(field.value!==text)field.value=text;resize();}
 }
 function setFade(v){v=Math.max(0,Math.min(1,v));if(Math.abs(v-fade)>.0001){fade=v;onFade(v)}}
 function armHidden(){clearTimeout(timeout);timeout=0;if(!target||done||!isPlaying()||!document.hidden)return;const seconds=remaining/currentRate();timeout=setTimeout(sync,Math.max(30,Math.min(2147483000,seconds>3?(seconds-3)*1000:Math.min(250,seconds*1000))));}
 function sync(){
  const now=performance.now(),n=getCount(),playingNow=isPlaying(),hiddenNow=document.hidden;
  if(target>0&&!done&&wasPlaying){if(wasHidden)remaining-=Math.max(0,now-lastTime)/1000*rateAt72*lastBpm/72;else remaining-=Math.max(0,n-lastCount);}
  // An expired timer stays at zero. A new play session has no timer until one is entered.
  if(done&&playingNow&&!wasPlaying){done=false;target=0;remaining=0;finishToken++;}
  lastCount=n;lastTime=now;lastBpm=getBpm();wasPlaying=playingNow;wasHidden=hiddenNow;
  if(target>0&&!done&&remaining<=0){remaining=0;done=true;setFade(0);const token=++finishToken;Promise.resolve().then(()=>{if(done&&target>0&&token===finishToken&&isPlaying())onFinish()});}
  else if(target>0&&!done)setFade(remaining/(3*currentRate()));else if(!target)setFade(1);
  display();armHidden();
 }
 function choose(n){
  sync();finishToken++;
  target=Number.isFinite(n)?Math.min(99999,Math.max(0,Math.floor(n))):0;
  done=false;remaining=target;lastCount=getCount();lastTime=performance.now();lastBpm=getBpm();wasPlaying=isPlaying();wasHidden=document.hidden;setFade(1);display();armHidden();
 }
 function reset(){choose(done?0:target)}
 field.addEventListener('focus',()=>{editing=true;dirty=false;field.select()});
 field.addEventListener('input',()=>{dirty=true;const clean=field.value.replace(/[^0-9]/g,'').slice(0,5);if(field.value!==clean)field.value=clean;resize()});
 field.addEventListener('blur',()=>{const typed=field.value;editing=false;if(dirty){dirty=false;choose(Number(typed)||0)}else display()});
 field.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();if(e.key==='Escape')dirty=false;field.blur()}});
 display();
 return {sync,choose,reset,get fade(){return fade},get remaining(){return remaining},get target(){return target},get done(){return done}};
}

sleepTimer=createSleepTimer({rateAt72:SHEEP_CROSSINGS.length/10*SCENE_SPEED_AT_72,getCount:()=>sheepCount,getBpm:()=>values[5],isPlaying:()=>playing,onFade:()=>setVol(.20),onFinish:()=>{if(playing)pauseAll();status('Sleep timer · sweet dreams')}});

})();
