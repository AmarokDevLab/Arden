/* Cooperativo para dos (v2). El anfitrión simula todo; el invitado envía intenciones acotadas.
   Mejoras: mapa solo cuando cambia, compactación del estado, interpolación de enemigos,
   efectos y sonidos compartidos, revivir, pings, indicadores fuera de pantalla y calidad de red. */
window.coop = { active:false, host:false, channel:null, peer:null, partner:null, epoch:0, sequence:0, received:0, ready:new Set(), gate:false, lastMessage:0 };
const COOP_TIMEOUT_MS=25000,COOP_STATE_INTERVAL=.12,COOP_MAP_INTERVAL=1600,COOP_INPUT_REFRESH=.25;
const coopClientId=crypto.randomUUID();
let coopOtherLives=null,coopOtherFighter=null,coopLocalPaused=false,coopHostPaused=false,coopActingPartner=false;
let coopRoom='',coopHostId='',coopTimer=0,coopMoveTimer=0,coopHelloTimer=0,coopInputTimer=0,coopHeartbeatTimer=0,coopSubscribed=false;
let coopMapVersion=0,coopReceivedMap=-1,coopEnded=false,coopRemoteInput=null;
let coopSentMap=-1,coopMapAt=0,coopMapAsked=0,coopHeartbeatAt=0,coopJoinStart=0,coopPingAt=0,coopLastActionAt=0;
let coopPendingRoom='',coopLastQuality='',coopLastHearts='',coopTint=null;
const coopPings=[];

// ----- Interfaz -----
const coopDialog=document.createElement('dialog');
coopDialog.id='coopDialog';coopDialog.className='arden-dialog';
coopDialog.innerHTML='<h2>Cooperativo para dos</h2><p>Un jugador crea la sala y comparte el código o el enlace; el otro se une. La aventura empieza en el nivel 1 y dura esta sesión.</p><label>Código de sala <input id="coopCode" maxlength="24" autocomplete="off" spellcheck="false"></label><div class="coop-share"><button class="pixel-btn" id="coopCopy" type="button">COPIAR CÓDIGO</button><button class="pixel-btn" id="coopShare" type="button">COMPARTIR ENLACE</button></div><p id="coopStatus" role="status"></p><ul class="coop-tips"><li>Los dos pueden moverse, atacar, esquivar y usar escudos.</li><li><kbd>P</kbd> o el botón ◎ marca un punto para tu compañero.</li><li>Si uno cae, el otro puede revivirlo al completar una sala o al recoger una flor o un cofre.</li></ul><div class="dialog-actions"><button class="pixel-btn" id="coopCreate">CREAR SALA</button><button class="pixel-btn" id="coopJoin">UNIRME</button><button class="pixel-btn primary" id="coopStart" hidden>EMPEZAR JUNTOS</button><button class="pixel-btn" id="coopLeave">SALIR</button></div>';
document.body.append(coopDialog);
const coopGate=document.createElement('dialog');
coopGate.id='coopGate';coopGate.className='arden-dialog';
coopGate.innerHTML='<h2>¿Listos para enfrentar al jefe?</h2><p id="coopGateText">Los dos deben aceptar para viajar juntos a la arena.</p><div class="dialog-actions"><button id="coopGateNo" class="pixel-btn">SEGUIR EXPLORANDO</button><button id="coopGateYes" class="pixel-btn primary">ESTOY LISTO</button></div>';
document.body.append(coopGate);
// Indicador del compañero dentro del HUD principal: etiqueta, corazones y calidad de la conexión.
const coopHud=document.createElement('div'),coopTag=document.createElement('span'),coopHearts=document.createElement('span'),coopNet=document.createElement('span');
coopHud.id='coopHud';coopHud.hidden=true;coopTag.className='co-tag';coopHearts.className='co-hearts';coopNet.className='co-net';
coopHud.append(coopTag,coopHearts,coopNet);
$('mobileHud').append(coopHud);
const coopPingBtn=document.createElement('button');
coopPingBtn.id='coopPing';coopPingBtn.type='button';coopPingBtn.className='pixel-btn';coopPingBtn.textContent='◎ PING';
coopPingBtn.setAttribute('aria-label','Marcar un punto para tu compañero');
$('game-wrap').append(coopPingBtn);
const coopStyle=document.createElement('style');
coopStyle.textContent='#coopHud{display:flex;align-items:center;gap:8px;font:700 12px/1 system-ui,sans-serif;color:#d7f4ff;border-top:1px solid #4d8c9a;padding-top:7px}#coopHud[hidden]{display:none}#coopHud .co-tag{background:#1b5d73;border:1px solid #97eaff;border-radius:5px;padding:3px 6px;color:#e4fbff}#coopHud .co-hearts{color:#ff8aa1;letter-spacing:1px;font-size:15px}#coopHud.ko .co-hearts{color:#8a97a0}#coopHud .co-net{margin-left:auto;font-size:10px;letter-spacing:.4px}#coopHud .co-net[data-q=ok]{color:#8dffa8}#coopHud .co-net[data-q=warn]{color:#ffe27a}#coopHud .co-net[data-q=bad]{color:#ff7a8c;animation:heartLow .7s infinite}#coopPing{display:none;position:absolute;left:max(18px,env(safe-area-inset-left));top:136px;z-index:7;min-height:40px;padding:8px 12px;font-size:11px;touch-action:manipulation}body.coop-on #coopPing{display:block}#game-wrap.map-open #coopPing{display:none!important}@media(hover:none) and (pointer:coarse){#coopPing{top:104px}}#coopCode{width:100%;box-sizing:border-box;background:#061e21;border:1px solid #81b58c;padding:10px;color:#ffe3a1;font:18px monospace}.coop-share{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.coop-share .pixel-btn{font-size:10px}.coop-tips{margin:8px 0 0;padding-left:20px;font-size:14px;line-height:1.55;color:#cfe8d7}.coop-tips kbd{border:1px solid #77a589;border-bottom-width:2px;border-radius:4px;background:#21453b;padding:0 5px;color:#fff3c1}#coopStatus{min-height:24px;color:#ffe19b}';
document.head.append(coopStyle);
const soloNote=note,soloSfx=sfx,soloAddFloater=addFloater,soloAddBurst=addBurst;

// ----- Combatientes -----
function localFighter(){
 return {player,lives,armor,guardTime,weaponCharges,shield,invulnerable,attackCooldown,dodgeCooldown,hazardCooldown,combatCombo,comboWindow};
}
function installFighter(f){
 ({player,lives,armor,guardTime,weaponCharges,shield,invulnerable,attackCooldown,dodgeCooldown,hazardCooldown,combatCombo,comboWindow}=f);
}
function withPartner(action){
 if(!coop.partner)return;
 const own=localFighter();
 const previousOther=coopOtherLives,previousFighter=coopOtherFighter,previousActing=coopActingPartner;
 coopOtherLives=own.lives;coopOtherFighter=own;coopActingPartner=true;
 installFighter(coop.partner);
 try{return action()}finally{coop.partner=localFighter();installFighter(own);coopOtherLives=previousOther;coopOtherFighter=previousFighter;coopActingPartner=previousActing}
}
function freshPartner(){
 return {...localFighter(),player:{...player},lives:3,armor:0,guardTime:0,invulnerable:2};
}
function coopSend(type,data={}){
 if(!coopSubscribed)return;
 coop.channel.send({type:'broadcast',event:'arden',payload:{type,data,client:coopClientId,epoch:coop.epoch}}).catch(()=>{});
}
function coopStatus(text){$('coopStatus').textContent=text}

// ----- Conexión -----
async function leaveCoop(message=''){
 const channel=coop.channel;
 if(channel)coopSend('leave');
 Object.assign(coop,{active:false,host:false,channel:null,peer:null,partner:null,gate:false});
 coopSubscribed=false;coopRemoteInput=null;coopEnded=false;coopFxQueue.length=0;coopColdSig='';coopSeenSent=null;coopLocalPaused=false;coopHostPaused=false;coopRoom='';coopHostId='';
 coopPings.length=0;coopLastQuality='';coopLastHearts='';coopHud.hidden=true;document.body.classList.remove('coop-on');
 coopGate.close();coopDialog.close();$('continueGame').disabled=false;$('practiceStart').disabled=false;
 if(channel)await db.removeChannel(channel);
 coopStatus(message);
}
async function connectCoop(host){
 if(!db||!account)return;
 if(coop.channel)await leaveCoop();
 const code=host?Array.from(crypto.getRandomValues(new Uint8Array(9)),n=>n.toString(16).padStart(2,'0')).join(''):$('coopCode').value.trim().toLowerCase();
 if(!/^[a-f0-9]{18}$/.test(code)){coopStatus('Escribe el código de 18 caracteres.');return}
 coopRoom=code;coop.host=host;coopHostId=host?coopClientId:'';
 coop.epoch=Date.now();coop.sequence=0;coop.received=0;coop.lastMessage=performance.now();coopReceivedMap=-1;coopSentMap=-1;coopJoinStart=performance.now();
 $('coopCode').value=code;coopStatus('Conectando…');$('coopStart').hidden=true;
 // Este canal sin listar usa un código aleatorio e imposible de adivinar. No contiene datos de la cuenta.
 const channel=db.channel('arden-coop-'+code,{config:{broadcast:{self:false},presence:{key:coopClientId}}});
 coop.channel=channel;
 $('continueGame').disabled=true;$('practiceStart').disabled=true;
 channel.on('broadcast',{event:'arden'},({payload})=>receiveCoop(payload));
 channel.on('presence',{event:'sync'},()=>{
  if(coop.channel!==channel)return;
  const present=Object.keys(channel.presenceState());
  // Presence puede omitir un instante a un compañero mientras se sincroniza.
  // Solo una salida explícita o el tiempo de espera del latido terminan una partida en curso.
  if(!coop.active&&coop.peer&&present.includes(coop.peer)){
   coopStatus(coop.host?'Compañero conectado. Ya pueden empezar.':'Conectado. Esperando que el anfitrión empiece.');
  }
 });
 channel.subscribe(async status=>{
  if(coop.channel!==channel)return;
  if(status==='SUBSCRIBED'){
   coopSubscribed=true;await channel.track({client:coopClientId});
   if(!coop.active)coopStatus(host?'Comparte el código o el enlace. Esperando compañero…':'Buscando anfitrión…');
   if(!host)coopSend('hello');
  }else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){
   // Supabase vuelve a conectar solo: no se cierra una partida por un corte breve.
   coopSubscribed=false;
   if(coop.active)soloNote('⚠ CONEXIÓN INESTABLE · RECONECTANDO…');
   else coopStatus('Se perdió la conexión. Sal de la sala e inténtalo de nuevo.');
  }
 });
}
function coopSafeColor(value){return typeof value==='string'&&/^#[0-9a-f]{3,8}$/i.test(value)?value:'#fff6c4'}
function receiveFx(data){
 if(data.k==='m'&&Array.isArray(data.list)){for(const item of data.list.slice(0,40))if(item&&item.k!=='m')receiveFx(item);return}
 if(data.k==='n'&&typeof data.m==='string')soloNote(data.m.slice(0,140));
 else if(data.k==='s'&&typeof data.n==='string'&&SFX[data.n])soloSfx(data.n,typeof data.a==='string'?data.a.slice(0,8):undefined);
 else if(data.k==='f'&&typeof data.t==='string')soloAddFloater(data.t.slice(0,24),Number(data.x)||0,Number(data.y)||0,coopSafeColor(data.c),Math.min(18,Number(data.z)||11));
 else if(data.k==='b')soloAddBurst(Number(data.x)||0,Number(data.y)||0,coopSafeColor(data.c),Math.min(30,Number(data.n)||8),Math.min(100,Number(data.s)||46));
}
function receiveCoop(message){
 if(!message||typeof message.client!=='string'||typeof message.type!=='string'||!message.data)return;
 const {type,data,client}=message;
 if(coop.host&&type==='hello'&&!coop.active){
  if(coop.peer&&coop.peer!==client){coopSend('full',{to:client});return}
  coop.peer=client;coop.lastMessage=performance.now();coopSend('welcome',{to:client,host:coopClientId});
  $('coopStart').hidden=false;coopStatus('Compañero conectado. Ya pueden empezar.');return;
 }
 if(!coop.host&&type==='welcome'&&data.to===coopClientId){
  if(coopHostId&&coopHostId!==client)return;
  coopHostId=client;coop.peer=client;coop.lastMessage=performance.now();coopStatus('Conectado. Esperando que el anfitrión empiece.');return;
 }
 if(type==='full'&&data.to===coopClientId){coopStatus('La sala está llena.');return}
 if(client!==coop.peer)return;
 coop.lastMessage=performance.now();
 if(type==='leave'){if(coop.active)endCoop('Tu compañero salió de la sala.');else{coopStatus('Tu compañero salió.');coop.peer=null;$('coopStart').hidden=true}return}
 if(type==='ping'){receivePing(data);return}
 if(coop.host){
  const now=performance.now();
  if(type==='input'&&coop.active&&!paused&&!coop.gate){
   if(['up','down','left','right',null].includes(data.direction))coopRemoteInput=data.direction;
  }
  if(type==='action'&&coop.active&&!paused&&!coop.gate&&['attack','dodge','shield'].includes(data.action)&&now-coopLastActionAt>=40){
   coopLastActionAt=now;
   withPartner(()=>{if(lives>0)coopActions[data.action]()});
  }
  if(type==='ready'&&coop.gate){coop.ready.add(client);tryCoopGate()}
  if(type==='cancelGate'&&coop.gate)cancelCoopGate();
  if(type==='needMap')coopSentMap=-1;
 }else{
  if(type==='state'){
   applyCoopState(data);
   // Latido guiado por eventos: sigue funcionando si la pestaña del invitado está en segundo plano.
   if(performance.now()-coopHeartbeatAt>800){coopHeartbeatAt=performance.now();coopSend('heartbeat')}
  }
  if(type==='fx')receiveFx(data);
  if(type==='end'){won=!!data.won;endCoop(data.message,false)}
 }
}

// ----- Estado compartido -----
// Los bits del mapa y de la niebla viajan empaquetados: 6 casillas por carácter (sin btoa/atob).
function packBits(rows,w,h){
 let out='',acc=0,bits=0;
 for(let y=0;y<h;y++){const row=rows[y];for(let x=0;x<w;x++){
  if(row[x])acc|=1<<bits;
  if(++bits===6){out+=String.fromCharCode(63+acc);acc=0;bits=0}
 }}
 return bits?out+String.fromCharCode(63+acc):out;
}
function unpackBits(text,w,h,makeRow){
 const rows=[];let n=0;
 for(let y=0;y<h;y++){const row=makeRow();for(let x=0;x<w;x++,n++)row[x]=((text.charCodeAt((n/6)|0)-63)>>(n%6))&1;rows.push(row)}
 return rows;
}
// El área de una sala siempre es el cuadrado 5×5 alrededor de su centro: no hace falta enviarla.
const coopChamberArea=c=>{const set=new Set();for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set.add(id(c.x+dx,c.y+dy));return set};
const coopChambersData=()=>chambers.map(c=>{const {area,...rest}=c;return rest});
const coopRound=v=>typeof v==='number'&&!Number.isInteger(v)?Math.round(v*100)/100:v;
const coopSlim=o=>o&&typeof o==='object'&&!Array.isArray(o)?Object.fromEntries(Object.entries(o).map(([k,v])=>[k,coopSlim(v)])):coopRound(o);
// Estado "caliente" (cada paquete) y estado "frío" (objetos y salas: solo si cambian).
function packCoopState(includeMap,includeCold=includeMap){
 const chamberIndex=c=>c?chambers.indexOf(c):-1;
 // Se omiten los campos vacíos (0, false, null) y se redondean decimales: el invitado usa los valores por defecto.
 const cleanEnemy=e=>{
  const {chamber,summonedBy,drawX,drawY,...rest}=e,out={};
  for(const [k,v] of Object.entries(rest))if(v||k==='dir'||k==='x'||k==='y'||k==='hp'||k==='maxHp'||k==='type')out[k]=coopRound(v);
  out.chamberIndex=chamberIndex(chamber);return out;
 };
 const state={version:coopMapVersion,sequence:++coop.sequence,level,seed,labyrinthType,width,height,exit,start,
  keys,totalKeys,relics,totalRelics,elapsed:Math.round(elapsed*100)/100,won,gameOver,paused,gate:coop.gate,
  map:includeMap?{w:width,h:height,maze:packBits(maze,width,height),seen:packBits(seen,width,height),trap:[...trapCells]}:null,
  active:chamberIndex(activeChamber),enemies:enemies.map(cleanEnemy),bossIndex:enemies.indexOf(boss),bossName,bossWarning,bossDefeated,bossStarted,bossArenaMode,
  projectiles:projectiles.map(p=>{const {chamber,drawX,drawY,...rest}=p;return {...rest,chamberIndex:chamberIndex(chamber)}}),
  blasts:blasts.map(b=>({x:b.x,y:b.y,t:Math.round(b.t*100)/100,total:b.total})),
  chestsOpened,clearedChambers,monstersSlain,own:coopSlim(localFighter()),guest:coopSlim(coop.partner)};
 if(includeCold){state.items=[...items];state.chambers=coopChambersData()}
 return state;
}
let coopColdSig='',coopColdAt=0,coopSeenSent=null,coopSeenAt=0;
// Casillas descubiertas desde el último paquete (la niebla solo crece).
function coopSeenDelta(){
 const n=width*height;
 if(!coopSeenSent||coopSeenSent.length!==n)coopSeenSent=new Uint8Array(n);
 const add=[];
 for(let y=0;y<height;y++){const row=seen[y];for(let x=0;x<width;x++){const i=y*width+x;if(row[x]&&!coopSeenSent[i]){coopSeenSent[i]=1;add.push(i)}}}
 return add;
}
const coopFxQueue=[];let coopFxTimer=0;
function sendCoopState(forceMap=false){
 const now=performance.now();
 // El mapa solo viaja cuando cambia (un muro nuevo). La niebla y los objetos, solo si cambian.
 const withMap=forceMap||coopSentMap!==coopMapVersion;
 let state;
 if(withMap){
  coopSentMap=coopMapVersion;coopMapAt=now;
  state=packCoopState(true);
  coopColdSig=JSON.stringify([state.items,state.chambers]);coopColdAt=now;coopSeenSent=null;coopSeenDelta();coopSeenAt=now;
 }else{
  state=packCoopState(false,false);
  const cold=[[...items],coopChambersData()],sig=JSON.stringify(cold);
  // También se reenvía cada 4 s para recuperarse de un paquete perdido.
  if(sig!==coopColdSig||now-coopColdAt>4000){coopColdSig=sig;coopColdAt=now;state.items=cold[0];state.chambers=cold[1]}
  const add=coopSeenDelta();
  if(add.length&&add.length<=400)state.seenAdd=add;
  // La niebla completa se reenvía si hubo un salto grande y cada 6 s por si se perdió un paquete.
  if((add.length>400)||now-coopSeenAt>6000){coopSeenAt=now;state.seen=packBits(seen,width,height);delete state.seenAdd}
 }
 coopSend('state',state);
}
// Efectos (sonidos, partículas, números) se agrupan en un solo mensaje cada pocos milisegundos.
function coopQueueFx(item){coopFxQueue.push(item);if(coopFxQueue.length>=30)coopFlushFx()}
function coopFlushFx(){
 if(!coopFxQueue.length)return;
 coopSend('fx',{k:'m',list:coopFxQueue.splice(0,40)});
}
function keepSmooth(previous,index,next){
 const old=previous[index];
 const same=old&&old.type===next.type&&Math.abs(old.x-next.x)+Math.abs(old.y-next.y)<4;
 return {...next,drawX:same?old.drawX:next.x,drawY:same?old.drawY:next.y};
}
function applyCoopState(s){
 if(coopEnded||!s||!Number.isInteger(s.sequence)||s.sequence<=coop.received||!s.guest)return;
 if(!s.map&&coopReceivedMap!==s.version){
  if(performance.now()-coopMapAsked>1000){coopMapAsked=performance.now();coopSend('needMap')}
  return;
 }
 try{
  const joining=!coop.active;
  coop.received=s.sequence;
  if(s.map){
   if(Array.isArray(s.map.maze)){
    // Formato antiguo (filas de texto), por si el anfitrión usa una versión anterior.
    maze=s.map.maze.map(row=>Array.from(row,Number));
    seen=s.map.seen.map(row=>Uint8Array.from(row,Number));
    trapCells=new Set(s.map.trapCells);
   }else{
    const w=s.map.w,h=s.map.h;
    maze=unpackBits(s.map.maze,w,h,()=>Array(w).fill(0));
    if(typeof s.map.seen==='string')seen=unpackBits(s.map.seen,w,h,()=>new Uint8Array(w));
    trapCells=new Set(s.map.trap);
   }
   coopReceivedMap=s.version;
  }
  ({level,seed,labyrinthType,width,height,exit,start,keys,totalKeys,relics,totalRelics,elapsed,won,gameOver,bossName,bossWarning,bossDefeated,bossStarted,bossArenaMode,chestsOpened,clearedChambers,monstersSlain}=s);
  // La niebla solo crece: se une con la que ya conoce el invitado.
  if(typeof s.seen==='string'&&seen.length===height){
   const rows=unpackBits(s.seen,width,height,()=>new Uint8Array(width));
   for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(rows[y][x])seen[y][x]=1;
  }
  if(Array.isArray(s.seenAdd)&&seen.length===height){
   for(const i of s.seenAdd.slice(0,2000)){if(Number.isInteger(i)&&i>=0&&i<width*height){const x=i%width;seen[(i-x)/width][x]=1}}
  }
  if(Array.isArray(s.items))items=new Map(s.items);
  if(Array.isArray(s.chambers))chambers=s.chambers.map(c=>({...c,area:c.area?new Set(c.area):coopChamberArea(c)}));
  blasts=Array.isArray(s.blasts)?s.blasts.slice(0,12).map(b=>({x:Number(b.x)||0,y:Number(b.y)||0,t:Number(b.t)||0,total:Number(b.total)||.9})):[];
  activeChamber=chambers[s.active]??null;
  const previousEnemies=enemies,previousProjectiles=projectiles;
  enemies=s.enemies.map((e,i)=>({...keepSmooth(previousEnemies,i,e),chamber:chambers[e.chamberIndex]??null}));
  boss=enemies[s.bossIndex]??null;
  projectiles=s.projectiles.map((p,i)=>({...keepSmooth(previousProjectiles,i,p),chamber:chambers[p.chamberIndex]??null}));
  const old=player,livesBefore=lives;
  installFighter(s.guest);
  if(Math.abs(old.x-player.x)+Math.abs(old.y-player.y)<4){player.drawX=old.drawX;player.drawY=old.drawY}
  if(!joining&&lives<livesBefore){damageFlash=.75;shake(5,.22);soloSfx('hurt')}
  reveal();
  coop.partner=s.own;coop.active=true;started=true;practiceMode=false;
  if(joining){coopLocalPaused=false;coopEnded=false;coopDialog.close();enterCoopView();startScore()}
  coopHostPaused=!!s.paused;paused=coopLocalPaused||coopHostPaused||!!s.gate;
  if(s.gate&&!coop.gate){coop.gate=true;$('coopGateText').textContent='Los dos deben aceptar para viajar juntos a la arena.';coopGate.showModal()}
  if(!s.gate&&coop.gate){coop.gate=false;coopGate.close();coopLocalPaused=false;paused=coopHostPaused}
  updateUI();updateMapControls();
 }catch(error){console.warn('Estado cooperativo ignorado',error)}
}
function startCoop(){
 if(!coop.host||!coop.peer)return;
 practiceMode=false;level=1;generate();coop.partner=freshPartner();coop.active=true;coopEnded=false;coopMapVersion++;
 coop.lastMessage=performance.now();coopTimer=0;coopInputTimer=0;coopMoveTimer=0;coopHeartbeatTimer=0;coopRemoteInput=null;
 started=true;coopLocalPaused=false;coopHostPaused=false;paused=false;coopDialog.close();enterCoopView();
 startScore();sendCoopState(true);
}
function endCoop(message,send=true){
 if(coopEnded)return;
 coopEnded=true;paused=true;
 if(send&&coop.host)coopSend('end',{message,won});
 coopGate.close();coopDialog.close();document.body.classList.remove('coop-on');coopHud.hidden=true;
 $('overlay').classList.add('pause-open');$('overlay').classList.remove('hidden');
 $('modalTitle').textContent='COOPERATIVO';$('modalSub').textContent=won?'¡VICTORIA EN EQUIPO!':'SESIÓN TERMINADA';
 $('modalText').textContent=message;$('modalStart').textContent='VOLVER AL MENÚ';$('modalStart').disabled=false;
}
function cancelCoopGate(){
 coop.gate=false;coop.ready.clear();coopGate.close();paused=false;
}
function tryCoopGate(){
 if(!coop.ready.has(coopClientId)||!coop.ready.has(coop.peer))return;
 cancelCoopGate();
 makeBossArena();
 coop.partner.player={...player};coop.partner.invulnerable=2;
 coopMapVersion++;sendCoopState(true);
}

// ----- Revivir, pings y marcas -----
function coopRevive(reason){
 if(!coop.active||!coop.host)return;
 // Dentro de una acción del compañero, los datos "locales" son los suyos y el anfitrión está guardado aparte.
 const other=coopActingPartner?coopOtherFighter:coop.partner;
 let revived=false;
 if(lives<=0){lives=1;invulnerable=2.5;revived=true;addFloater('¡REVIVIDO!',player.x*tile+12,player.y*tile,'#8dffa8',13)}
 if(other&&other.lives<=0){other.lives=1;other.invulnerable=2.5;revived=true;addFloater('¡REVIVIDO!',other.player.x*tile+12,other.player.y*tile,'#8dffa8',13)}
 if(revived){sfx('revive');note('♥ '+reason);updateUI()}
}
function addCoopPing(x,y,mine){
 coopPings.push({x,y,life:4,total:4,mine});
 if(coopPings.length>6)coopPings.shift();
 soloSfx('ping');
}
function coopPing(){
 if(!coop.active||coopEnded||paused||document.querySelector('dialog[open]'))return;
 const now=performance.now();
 if(now-coopPingAt<1200)return;
 coopPingAt=now;
 addCoopPing(player.x,player.y,true);
 coopSend('ping',{x:player.x,y:player.y});
}
function receivePing(data){
 const x=Number(data.x),y=Number(data.y);
 if(!coop.active||!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=width||y>=height)return;
 addCoopPing(x,y,false);
}
window.coopPing=coopPing;

// ----- Dibujo -----
function coopSprite(){
 if(coopTint)return coopTint;
 const base=characterCache.kero;
 if(!base)return null;
 const tinted=document.createElement('canvas');tinted.width=32;tinted.height=32;
 const g=tinted.getContext('2d');g.drawImage(base,0,0);
 g.globalCompositeOperation='source-atop';g.fillStyle='rgba(60,190,255,.42)';g.fillRect(0,0,32,32);
 coopTint=tinted;return tinted;
}
function drawCoopTag(cx,cy,text,color){
 const w=text.length*7+10,x=Math.round(cx-w/2),y=Math.round(cy-9);
 ctx.save();ctx.fillStyle='#04161ad9';ctx.fillRect(x,y,w,13);
 ctx.strokeStyle=color;ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,w-1,12);
 ctx.fillStyle=color;ctx.font='bold 10px monospace';ctx.textAlign='center';ctx.fillText(text,Math.round(cx),Math.round(cy+1));
 ctx.restore();
}
function drawCoopEdge(wx,wy,label,color){
 const cx=vw/2,cy=vh/2,dx=wx-cx,dy=wy-cy,angle=Math.atan2(dy,dx),margin=38;
 const k=Math.min((cx-margin)/Math.max(1e-6,Math.abs(dx)),(cy-margin)/Math.max(1e-6,Math.abs(dy)),1);
 const ex=cx+dx*k,ey=cy+dy*k;
 ctx.save();ctx.translate(ex,ey);ctx.rotate(angle);
 ctx.fillStyle=color;ctx.strokeStyle='#04161a';ctx.lineWidth=3;
 ctx.beginPath();ctx.moveTo(13,0);ctx.lineTo(-8,-9);ctx.lineTo(-4,0);ctx.lineTo(-8,9);ctx.closePath();ctx.stroke();ctx.fill();
 ctx.restore();
 drawCoopTag(ex-Math.cos(angle)*26,ey-Math.sin(angle)*26,label,color);
}
function drawCoopPartner(camX,camY,t){
 if(!coop.active||!coop.partner)return;
 const p=coop.partner.player,dead=coop.partner.lives<=0,label=coop.host?'P2':'P1';
 const x=p.drawX*tile-camX,y=p.drawY*tile-camY;
 const visible=x>-30&&y>-30&&x<vw+6&&y<vh+6;
 if(visible){
  if(!(coop.partner.invulnerable>0&&Math.floor(t*12)%2===0)){
   ctx.save();ctx.globalAlpha=dead?.38:1;
   pixel(x+5,y+21,14,2,'#050e1d');
   const sprite=coopSprite(),face=p.face??1;
   if(sprite){
    ctx.imageSmoothingEnabled=false;
    if(face===3){ctx.translate(Math.round(x+24),Math.round(y));ctx.scale(-1,1);ctx.drawImage(sprite,0,0,32,32,0,0,24,24)}
    else ctx.drawImage(sprite,0,0,32,32,Math.round(x),Math.round(y),24,24);
   }else paintCharacter(ctx,'kero',x,y,1,face,Math.floor(t*4)%2);
   ctx.restore();
  }
  if(coop.partner.guardTime>0){ctx.strokeStyle='#97eaff';ctx.lineWidth=2;ctx.strokeRect(Math.round(x)-2,Math.round(y)-2,28,28)}
  drawCoopTag(x+12,y-8,dead?'KO':label,dead?'#ff7a8c':'#97eaff');
 }else drawCoopEdge(x+12,y+12,dead?'KO':label,dead?'#ff7a8c':'#97eaff');
 for(const ping of coopPings){
  const sx=ping.x*tile-camX+12,sy=ping.y*tile-camY+12,age=1-ping.life/ping.total;
  const color=ping.mine?'#b8ffb0':'#ffe27a';
  if(sx<-20||sy<-20||sx>vw+20||sy>vh+20){drawCoopEdge(sx,sy,'!',color);continue}
  ctx.save();ctx.globalAlpha=Math.max(0,Math.min(1,ping.life/1.2));ctx.strokeStyle=color;ctx.lineWidth=3;
  for(let ring=0;ring<2;ring++){
   const radius=6+((age*3+ring*.5)%1)*26;
   ctx.beginPath();ctx.arc(sx,sy,radius,0,Math.PI*2);ctx.stroke();
  }
  ctx.fillStyle=color;ctx.fillRect(Math.round(sx)-2,Math.round(sy)-14-Math.round(Math.abs(Math.sin(t*6))*4),4,8);ctx.fillRect(Math.round(sx)-2,Math.round(sy)-4,4,4);
  ctx.restore();
 }
}
window.drawCoopPartner=drawCoopPartner;
const soloDrawPlayer=drawPlayer;
drawPlayer=function(sx,sy,t){
 if(!coop.active)return soloDrawPlayer(sx,sy,t);
 if(lives<=0){
  const keep=invulnerable;
  ctx.save();ctx.globalAlpha=.38;invulnerable=0;soloDrawPlayer(sx,sy,t);invulnerable=keep;ctx.restore();
  drawCoopTag(sx+12,sy-8,'KO','#ff7a8c');return;
 }
 soloDrawPlayer(sx,sy,t);
 drawCoopTag(sx+12,sy-8,'TÚ','#b8ffb0');
};

// ----- Bucle -----
function coopDirection(){
 return touchDirection||Object.keys(input).find(direction=>input[direction])||null;
}
function sendCoopInput(){
 coopSend('input',{direction:paused||document.querySelector('dialog[open]')?null:coopDirection()});
}
function coopHeartsText(count){const n=Math.max(0,Math.min(3,count|0));return '♥'.repeat(n)+'♡'.repeat(3-n)}
function updateCoopHud(){
 if(!coop.active||coopEnded){coopHud.hidden=true;return}
 coopHud.hidden=false;
 const age=performance.now()-coop.lastMessage;
 const quality=age<1500?'ok':age<5000?'warn':'bad';
 if(quality!==coopLastQuality){
  coopLastQuality=quality;coopNet.dataset.q=quality;
  coopNet.textContent=quality==='ok'?'● EN LÍNEA':quality==='warn'?'● RED LENTA':'● RECONECTANDO…';
 }
 const partnerLives=coop.partner?.lives??0;
 const hearts=coopHeartsText(partnerLives)+(coopLocalPaused||coopHostPaused?' ⏸':'');
 if(hearts!==coopLastHearts){
  coopLastHearts=hearts;coopHearts.textContent=hearts;coopTag.textContent=coop.host?'P2':'P1';
  coopHud.classList.toggle('ko',partnerLives<=0);
 }
}
function coopFrame(dt){
 if(!coop.channel)return;
 if(!coop.host&&!coop.active){
  coopHelloTimer+=dt;
  if(coopHelloTimer>1){coopHelloTimer=0;coopSend('hello')}
  if(!coop.peer&&performance.now()-coopJoinStart>9000)coopStatus('No encontramos al anfitrión. Revisa el código y que la sala siga abierta.');
 }
 if(!coop.active||coopEnded)return;
 for(const ping of coopPings)ping.life-=dt;
 for(let i=coopPings.length-1;i>=0;i--)if(coopPings[i].life<=0)coopPings.splice(i,1);
 // Los latidos son independientes de las acciones y continúan en pausa.
 coopHeartbeatTimer+=dt;
 if(coopHeartbeatTimer>=1){coopHeartbeatTimer=0;coopSend('heartbeat')}
 updateCoopHud();
 if(performance.now()-coop.lastMessage>COOP_TIMEOUT_MS){endCoop('La conexión con tu compañero dejó de responder.');return}
 coopInputTimer+=dt;coopTimer+=dt;
 if(!coop.host){
  if(paused)releaseDpad();
  const ease=Math.min(1,dt*12);player.drawX+=(player.x-player.drawX)*ease;player.drawY+=(player.y-player.drawY)*ease;
  // Enemigos, disparos y compañero se interpolan entre paquetes para que el movimiento sea fluido.
  const smooth=Math.min(1,dt*14);
  for(const e of enemies){e.drawX+=(e.x-e.drawX)*smooth;e.drawY+=(e.y-e.drawY)*smooth}
  for(const projectile of projectiles){projectile.drawX+=(projectile.x-projectile.drawX)*smooth;projectile.drawY+=(projectile.y-projectile.drawY)*smooth}
  if(coop.partner?.player){const other=coop.partner.player;other.drawX+=(other.x-other.drawX)*smooth;other.drawY+=(other.y-other.drawY)*smooth}
  // Se reenvía la dirección cada pocos instantes para que una pérdida de paquete nunca deje a P2 corriendo.
  // Con una tecla pulsada se refresca rápido; en reposo basta una vez por segundo.
  if(coopInputTimer>(coopDirection()?COOP_INPUT_REFRESH:1)){coopInputTimer=0;sendCoopInput()}
  return;
 }
 if(!paused&&!showMap&&!coop.gate&&coop.partner){
  withPartner(()=>{
   for(const field of ['invulnerable','attackCooldown','dodgeCooldown','hazardCooldown','guardTime']) {
    // Estos contadores pertenecen al combatiente remoto, no al anfitrión.
    const fighter=localFighter();fighter[field]=Math.max(0,fighter[field]-dt);installFighter(fighter);
   }
   if(lives>0){
    checkStandingTrap();checkCollision();
    for(let i=projectiles.length-1;i>=0;i--){
     if(projectiles[i].x===player.x&&projectiles[i].y===player.y){
      takeDamage('⚠ ¡TE ALCANZÓ UN DISPARO!');projectiles.splice(i,1);
     }
    }
   }
   const ease=Math.min(1,dt*12);player.drawX+=(player.x-player.drawX)*ease;player.drawY+=(player.y-player.drawY)*ease;
  });
  coopMoveTimer-=dt;
  if(coopMoveTimer<=0&&coopRemoteInput&&performance.now()-coop.lastMessage<500){
   coopMoveTimer=.185;withPartner(()=>{if(lives>0){const [dx,dy]=DIRS[['up','right','down','left'].indexOf(coopRemoteInput)];step(dx,dy)}});
  }
 }
 if(coop.gate){paused=true}
 coopFxTimer+=dt;
 if(coopFxTimer>=.06){coopFxTimer=0;coopFlushFx()}
 // Con la red lenta se envía con menos frecuencia para no saturar el canal.
 if(coopTimer>=(coopLastQuality==='ok'||!coopLastQuality?COOP_STATE_INTERVAL:.2)){coopTimer=0;sendCoopState()}
}
window.coopFrame=coopFrame;

// ----- Acciones y envoltorios del juego individual -----
const coopActions={attack,dodge,shield:activateShield};
attack=function(){if(coop.active&&lives<=0)return;if(coop.active&&!coop.host){coopSend('action',{action:'attack'});return}coopActions.attack()};
dodge=function(){if(coop.active&&lives<=0)return;if(coop.active&&!coop.host){coopSend('action',{action:'dodge'});return}coopActions.dodge()};
activateShield=function(){if(coop.active&&lives<=0)return;if(coop.active&&!coop.host){coopSend('action',{action:'shield'});return}coopActions.shield()};
const soloBeginBoss=beginBoss;
beginBoss=function(){
 if(!coop.active)return soloBeginBoss();
 if(!coop.host||coop.gate||bossStarted)return;
 coop.gate=true;coop.ready.clear();coopRemoteInput=null;releaseDpad();$('coopGateText').textContent='Los dos deben aceptar para viajar juntos a la arena.';coopGate.showModal();
};
const soloVictory=victory;
victory=function(){if(!coop.active)return soloVictory();won=true;endCoop('Derrotaron al jefe juntos. Esta partida cooperativa termina aquí.')};
const soloDamage=takeDamage;
takeDamage=function(message){
 if(!coop.active)return soloDamage(message);
 if(invulnerable>0||paused||lives<=0)return;
 const wx=player.x*tile+12,wy=player.y*tile;
 if(guardTime>0){
  guardTime=0;invulnerable=1;sfx('guard');addBurst(player.x,player.y,'#ffe27a',10,50);addFloater('BLOQUEADO',wx,wy,'#ffe9a0',11);updateUI();return;
 }
 lives=Math.max(0,lives-1);invulnerable=2;
 addBurst(player.x,player.y,'#ff5a6e',12,52);addFloater(lives?'-1 ♥':'¡CAYÓ!',wx,wy,'#ff8d9b',12);
 // El invitado oye y ve su propio daño al bajar sus vidas; el anfitrión solo reacciona al suyo.
 if(!coopActingPartner){soloSfx('hurt');damageFlash=.75;shake(5,.22)}
 if(!lives){
  if((coopOtherLives??coop.partner?.lives??0)<=0)endCoop('Ambos aventureros cayeron. Pueden crear otra sala desde el menú.');
  else note('⚠ '+(coopActingPartner?'P2':'P1')+' HA CAÍDO · COMPLETA UNA SALA O RECOGE UNA FLOR PARA REVIVIRLO');
 }
 updateUI();
};
const soloStep=step;
step=function(dx,dy){if(coop.active&&(coop.gate||lives<=0))return;return soloStep(dx,dy)};
const soloCompleteChamber=completeChamber;
completeChamber=function(c){
 if(!coop.active||!coop.host)return soloCompleteChamber(c);
 const wasDone=!!(c&&c.done);
 soloCompleteChamber(c);
 // Abrir un muro cambia el mapa: se fuerza el envío completo en el siguiente paquete.
 if(c&&c.done&&!wasDone){coopMapVersion++;coopRevive('SALA SUPERADA · TU COMPAÑERO VUELVE A LA PARTIDA')}
};
const soloPickupFx=pickupFx;
pickupFx=function(x,y,kind){
 soloPickupFx(x,y,kind);
 if(coop.active&&coop.host&&(kind==='heal'||kind==='chest'))coopRevive('TU COMPAÑERO VUELVE A LA PARTIDA');
};
// El anfitrión comparte avisos, sonidos y partículas para que el invitado vea y oiga la misma aventura.
const coopSharedSfx=new Set(['slash','hit','guard','shield','dodge','key','relic','heal','chest','chamber','warn','bossIntro','bossDown','victory','revive','boom','loot','shieldEnd','dodgeReady']);
note=function(message){soloNote(message);if(coop.active&&coop.host)coopSend('fx',{k:'n',m:String(message).slice(0,140)})};
sfx=function(name,arg){soloSfx(name,arg);if(coop.active&&coop.host&&coopSharedSfx.has(name))coopQueueFx({k:'s',n:name,a:typeof arg==='string'?arg:undefined})};
addFloater=function(text,x,y,color,size){soloAddFloater(text,x,y,color,size);if(coop.active&&coop.host)coopQueueFx({k:'f',t:String(text),x:Math.round(x),y:Math.round(y),c:color,z:size})};
addBurst=function(x,y,color,count,speed){soloAddBurst(x,y,color,count,speed);if(coop.active&&coop.host)coopQueueFx({k:'b',x,y,c:color,n:count,s:speed})};
const soloShowWelcome=showWelcome;
showWelcome=function(){
 if(coop.channel)leaveCoop();
 const result=soloShowWelcome();
 // Un enlace de invitación abre el diálogo con el código ya escrito cuando la cuenta está lista.
 if(coopPendingRoom&&typeof account!=='undefined'&&account){const room=coopPendingRoom;coopPendingRoom='';openCoopDialog(room)}
 return result;
};
const soloTogglePause=togglePause;
togglePause=function(){
 if(!coop.active)return soloTogglePause();
 if(coop.gate||coopEnded||document.querySelector('dialog[open]'))return;
 coopLocalPaused=!coopLocalPaused;paused=coopLocalPaused||(!coop.host&&coopHostPaused);releaseDpad();
 if(coopLocalPaused){
  setOverlayRoster(false);showMap=false;updateMapControls();
  $('overlay').classList.remove('menu-open','hidden');$('overlay').classList.add('pause-open');
  $('modalTitle').textContent='PAUSA';$('modalSub').textContent=coop.host?'PARTIDA PAUSADA':'PAUSA LOCAL';
  $('modalText').textContent=coop.host?'Pulsa Continuar para que ambos sigan jugando.':'Tu compañero puede seguir jugando mientras estás en pausa.';
  $('modalStart').textContent='▶ CONTINUAR';$('modalStart').disabled=false;
 }else{$('overlay').classList.remove('pause-open');$('overlay').classList.add('hidden')}
};

// ----- Diálogos y controles -----
function openCoopDialog(room=''){
 coopStatus(room?'Te invitaron a una sala. Pulsa UNIRME para entrar.':'Crea una sala o escribe el código de tu compañero.');
 if(room)$('coopCode').value=room;
 coopDialog.showModal();
 if(room)$('coopJoin').focus();
}
$('coopMenu').onclick=()=>{if(!account)return;openCoopDialog('')};
$('coopCreate').onclick=()=>connectCoop(true);
$('coopJoin').onclick=()=>connectCoop(false);
$('coopStart').onclick=startCoop;
$('coopLeave').onclick=()=>{leaveCoop();soloShowWelcome()};
coopDialog.addEventListener('cancel',event=>{event.preventDefault();$('coopLeave').click()});
coopGate.addEventListener('cancel',event=>event.preventDefault());
$('coopGateYes').onclick=()=>{
 if(coop.host){coop.ready.add(coopClientId);tryCoopGate()}else coopSend('ready');
 $('coopGateText').textContent='Listo. Esperando al compañero…';
};
$('coopGateNo').onclick=()=>{if(coop.host)cancelCoopGate();else coopSend('cancelGate')};
const soloModalStart=$('modalStart').onclick;
$('modalStart').onclick=()=>{
 if(!coop.active){soloModalStart();return}
 if(coopEnded){showWelcome();return}
 coopLocalPaused=false;paused=!coop.host&&coopHostPaused;
 $('pauseControls').open=false;enterCoopView();
};
const soloLogout=logout;
logout=async function(){if(coop.channel)await leaveCoop();await soloLogout()};
$('logoutBtn').onclick=logout;

function coopTargetEnemy(enemy){
 if(!coop.active||!coop.host||!coop.partner||coop.partner.lives<=0)return ()=>{};
 const distance=p=>Math.abs(enemy.x-p.x)+Math.abs(enemy.y-p.y);
 if(lives>0&&distance(player)<=distance(coop.partner.player))return ()=>{};
 const own=localFighter(),previousOther=coopOtherLives,previousFighter=coopOtherFighter,previousActing=coopActingPartner;
 coopOtherLives=own.lives;coopOtherFighter=own;coopActingPartner=true;installFighter(coop.partner);
 return ()=>{coop.partner=localFighter();installFighter(own);coopOtherLives=previousOther;coopOtherFighter=previousFighter;coopActingPartner=previousActing};
}
window.coopTargetEnemy=coopTargetEnemy;
const soloBossPattern=updateBossPattern;
updateBossPattern=function(dt){
 if(!coop.active||!coop.host||!boss)return soloBossPattern(dt);
 const restore=coopTargetEnemy(boss);
 try{soloBossPattern(dt)}finally{restore()}
};

const soloActivateChamber=activateChamber;
activateChamber=function(chamber){
 if(!coop.active)return soloActivateChamber(chamber);
 if(!coop.host||!chamber||chamber.active||chamber.done||activeChamber)return;
 // Reúne a los dos jugadores antes de sellar un desafío compartido.
 if(coop.partner){
  const other=coopOtherFighter??coop.partner;
  other.player={...other.player,x:chamber.x,y:chamber.y,drawX:chamber.x,drawY:chamber.y};
 }
 player.x=chamber.x;player.y=chamber.y;player.drawX=chamber.x;player.drawY=chamber.y;
 soloActivateChamber(chamber);
};

function enterCoopView(){
 hideStartMenu();$('overlay').classList.remove('pause-open');$('overlay').classList.add('hidden');
 $('modalStart').disabled=false;$('modalStart').textContent='▶ CONTINUAR';
 document.body.classList.add('playing','coop-on');
 for(const direction of Object.keys(input))input[direction]=false;
 releaseDpad();
 if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
 canvas.tabIndex=0;canvas.focus({preventScroll:true});
}
$('coopCopy').onclick=async()=>{
 const code=$('coopCode').value.trim();
 if(!code){coopStatus('Crea una sala para obtener un código.');return}
 try{
  await navigator.clipboard.writeText(code);
  coopStatus('Código copiado. Envíalo a tu compañero.');
 }catch{
  const field=$('coopCode');field.focus();field.select();
  coopStatus('Mantén pulsado el código seleccionado y elige Copiar.');
 }
};
function coopInviteLink(){
 const code=$('coopCode').value.trim().toLowerCase();
 if(!/^[a-f0-9]{18}$/.test(code))return '';
 try{return location.origin+location.pathname+'?sala='+code}catch{return ''}
}
$('coopShare').onclick=async()=>{
 const link=coopInviteLink();
 if(!link){coopStatus('Crea una sala para obtener un enlace.');return}
 try{
  if(navigator.share){await navigator.share({title:'Arden: El Laberinto Arcano',text:'Únete a mi sala cooperativa de Arden.',url:link});return}
 }catch(error){if(error&&error.name==='AbortError')return}
 try{await navigator.clipboard.writeText(link);coopStatus('Enlace copiado. Envíalo a tu compañero.')}
 catch{coopStatus('Copia este enlace: '+link)}
};
coopPingBtn.addEventListener('pointerdown',event=>{event.preventDefault();coopPing()});
window.addEventListener('keydown',event=>{
 if(typeof event.key==='string'&&event.key.toLowerCase()==='p'&&!event.repeat&&coop.active)coopPing();
});

const soloCloseAccount=closeAccount;
closeAccount=function(){
 soloCloseAccount();
 if(coop.active)paused=coopLocalPaused||(!coop.host&&coopHostPaused)||coop.gate||coopEnded;
};
$('accountClose').onclick=closeAccount;

// Mantiene viva la simulación del anfitrión cuando el navegador suspende sus fotogramas.
function coopBackgroundTick(){
 if(!coop.active||coopEnded||!coop.host)return;
 const now=performance.now();
 if(now-last<180)return;
 // Avanza en pasos acotados en lugar de ralentizar el movimiento al ritmo del segundo plano.
 if(now-last>1000)last=now-1000;
 let remaining=20;
 while(now-last>1&&remaining-->0)loop(Math.min(now,last+50),false);
}
setInterval(coopBackgroundTick,80);
function coopInputChanged(){
 if(!coop.active||coop.host||coopEnded)return;
 sendCoopInput();
}
window.coopInputChanged=coopInputChanged;
window.addEventListener('keydown',event=>{
 if(directionKeys[event.key])coopInputChanged();
});
window.addEventListener('keyup',event=>{
 if(directionKeys[event.key])coopInputChanged();
});

// Enlace de invitación: ?sala=<código de 18 caracteres>.
try{
 const params=new URLSearchParams(location.search);
 const room=(params.get('sala')||'').toLowerCase();
 if(/^[a-f0-9]{18}$/.test(room)){
  coopPendingRoom=room;
  if(history.replaceState){params.delete('sala');const rest=params.toString();history.replaceState(null,'',location.pathname+(rest?'?'+rest:'')+location.hash)}
 }
}catch{}
