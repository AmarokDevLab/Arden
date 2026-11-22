/* Cooperative stage one. The host owns the simulation; guests send bounded input intents. */
window.coop = { active:false, host:false, channel:null, peer:null, partner:null, epoch:0, sequence:0, received:0, ready:new Set(), gate:false, lastMessage:0 };
const coopClientId=crypto.randomUUID();
let coopOtherLives=null,coopOtherFighter=null,coopLocalPaused=false,coopHostPaused=false;
let coopRoom='',coopHostId='',coopTimer=0,coopMoveTimer=0,coopInputTimer=0,coopSubscribed=false;
let coopMapVersion=0,coopReceivedMap=-1,coopEnded=false,coopRemoteInput=null;
const coopDialog=document.createElement('dialog');
coopDialog.id='coopDialog';coopDialog.className='arden-dialog';
coopDialog.innerHTML='<h2>Cooperativo para dos</h2><p>Comparte el código con tu compañero. La aventura comienza en el nivel 1 y dura esta sesión.</p><label>Código de sala <input id="coopCode" maxlength="24" autocomplete="off" spellcheck="false"></label><button class="pixel-btn" id="coopCopy" type="button">COPIAR CÓDIGO</button><p id="coopStatus" role="status"></p><div class="dialog-actions"><button class="pixel-btn" id="coopCreate">CREAR SALA</button><button class="pixel-btn" id="coopJoin">UNIRME</button><button class="pixel-btn primary" id="coopStart" hidden>EMPEZAR JUNTOS</button><button class="pixel-btn" id="coopLeave">SALIR</button></div>';
document.body.append(coopDialog);
const coopGate=document.createElement('dialog');
coopGate.id='coopGate';coopGate.className='arden-dialog';
coopGate.innerHTML='<h2>¿Listos para enfrentar al jefe?</h2><p id="coopGateText">Los dos deben aceptar para viajar juntos a la arena.</p><div class="dialog-actions"><button id="coopGateNo" class="pixel-btn">SEGUIR EXPLORANDO</button><button id="coopGateYes" class="pixel-btn primary">ESTOY LISTO</button></div>';
document.body.append(coopGate);
const coopBadge=document.createElement('div');coopBadge.id='coopBadge';coopBadge.hidden=true;
document.getElementById('game-wrap').append(coopBadge);
const coopStyle=document.createElement('style');
coopStyle.textContent='#coopBadge{position:absolute;bottom:8px;left:50%;transform:translateX(-50%);z-index:7;background:#092925e8;color:#dbefd0;padding:5px 10px;border-radius:6px;font:12px system-ui;pointer-events:none}#coopBadge[hidden]{display:none}#coopCode{width:100%;box-sizing:border-box;background:#061e21;border:1px solid #81b58c;padding:10px;color:#ffe3a1;font:18px monospace}';
document.head.append(coopStyle);
function localFighter(){
 return {player,lives,armor,guardTime,weaponCharges,shield,invulnerable,attackCooldown,dodgeCooldown,hazardCooldown,combatCombo,comboWindow};
}
function installFighter(f){
 ({player,lives,armor,guardTime,weaponCharges,shield,invulnerable,attackCooldown,dodgeCooldown,hazardCooldown,combatCombo,comboWindow}=f);
}
function withPartner(action){
 if(!coop.partner)return;
 const own=localFighter();
 const previousOther=coopOtherLives,previousFighter=coopOtherFighter;coopOtherLives=own.lives;coopOtherFighter=own;
 installFighter(coop.partner);
 try{return action()}finally{coop.partner=localFighter();installFighter(own);coopOtherLives=previousOther;coopOtherFighter=previousFighter}
}
function freshPartner(){
 return {...localFighter(),player:{...player},lives:3,armor:0,guardTime:0,invulnerable:2};
}
function coopSend(type,data={}){
 if(!coopSubscribed)return;
 coop.channel.send({type:'broadcast',event:'arden',payload:{type,data,client:coopClientId,epoch:coop.epoch}}).catch(()=>{});
}
async function leaveCoop(message=''){
 const channel=coop.channel;
 if(channel)coopSend('leave');
 Object.assign(coop,{active:false,host:false,channel:null,peer:null,partner:null,gate:false});
 coopSubscribed=false;coopRemoteInput=null;coopEnded=false;coopLocalPaused=false;coopHostPaused=false;coopRoom='';coopHostId='';
 coopGate.close();coopDialog.close();coopBadge.hidden=true;$('continueGame').disabled=false;$('practiceStart').disabled=false;
 if(channel)await db.removeChannel(channel);
 $('coopStatus').textContent=message;
}
async function connectCoop(host){
 if(!db||!account)return;
 if(coop.channel)await leaveCoop();
 const code=host?Array.from(crypto.getRandomValues(new Uint8Array(9)),n=>n.toString(16).padStart(2,'0')).join(''):$('coopCode').value.trim().toLowerCase();
 if(!/^[a-f0-9]{18}$/.test(code)){$('coopStatus').textContent='Escribe el código de 18 caracteres.';return}
 coopRoom=code;coop.host=host;coopHostId=host?coopClientId:'';
 coop.epoch=Date.now();coop.sequence=0;coop.received=0;coop.lastMessage=performance.now();coopReceivedMap=-1;
 $('coopCode').value=code;$('coopStatus').textContent='Conectando…';$('coopStart').hidden=true;
 // This unlisted topic uses an unguessable room code. It contains no account information.
 const channel=db.channel('arden-coop-'+code,{config:{broadcast:{self:false},presence:{key:coopClientId}}});
 coop.channel=channel;
 $('continueGame').disabled=true;$('practiceStart').disabled=true;
 channel.on('broadcast',{event:'arden'},({payload})=>receiveCoop(payload));
 channel.on('presence',{event:'sync'},()=>{
  if(coop.channel!==channel)return;
  const present=Object.keys(channel.presenceState());
  // Presence may temporarily omit a peer while tracking catches up.
  // Only explicit departure or the Broadcast heartbeat timeout ends a live match.
  if(!coop.active&&coop.peer&&present.includes(coop.peer)){
   $('coopStatus').textContent=coop.host?'Compañero conectado. Ya pueden empezar.':'Conectado. Esperando que el anfitrión empiece.';
  }
 });
 channel.subscribe(async status=>{
  if(coop.channel!==channel)return;
  if(status==='SUBSCRIBED'){
   coopSubscribed=true;await channel.track({client:coopClientId});
   $('coopStatus').textContent=host?'Comparte el código. Esperando compañero…':'Buscando anfitrión…';
   if(!host)coopSend('hello');
  }else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){
   $('coopStatus').textContent='Se perdió la conexión. Sal de la sala e inténtalo de nuevo.';
   if(coop.active)endCoop('Conexión interrumpida.');
  }
 });
}
function receiveCoop(message){
 if(!message||typeof message.client!=='string'||!message.data)return;
 const {type,data,client}=message;
 if(coop.host&&type==='hello'&&!coop.active){
  if(coop.peer&&coop.peer!==client){coopSend('full',{to:client});return}
  coop.peer=client;coop.lastMessage=performance.now();coopSend('welcome',{to:client,host:coopClientId});
  $('coopStart').hidden=false;$('coopStatus').textContent='Compañero conectado. Ya pueden empezar.';return;
 }
 if(!coop.host&&type==='welcome'&&data.to===coopClientId){
  if(coopHostId&&coopHostId!==client)return;
  coopHostId=client;coop.peer=client;coop.lastMessage=performance.now();$('coopStatus').textContent='Conectado. Esperando que el anfitrión empiece.';return;
 }
 if(type==='full'&&data.to===coopClientId){$('coopStatus').textContent='La sala está llena.';return}
 if(client!==coop.peer)return;
 coop.lastMessage=performance.now();
 if(type==='leave'){if(coop.active)endCoop('Tu compañero salió de la sala.');else{$('coopStatus').textContent='Tu compañero salió.';coop.peer=null;$('coopStart').hidden=true}return}
 if(coop.host){
  if(type==='input'&&coop.active&&!paused&&!coop.gate){
   if(['up','down','left','right',null].includes(data.direction))coopRemoteInput=data.direction;
  }
  if(type==='action'&&coop.active&&!paused&&!coop.gate&&['attack','dodge','shield'].includes(data.action)){
   withPartner(()=>{if(lives>0)coopActions[data.action]()});
  }
  if(type==='ready'&&coop.gate){coop.ready.add(client);tryCoopGate()}
  if(type==='cancelGate'&&coop.gate)cancelCoopGate();
 }else{
  if(type==='state'){applyCoopState(data);coopSend('heartbeat')}
  if(type==='end'){won=!!data.won;endCoop(data.message,false)}
 }
}
function packCoopState(includeMap){
 const chamberIndex=c=>c?chambers.indexOf(c):-1;
 const cleanEnemy=e=>{const {chamber,summonedBy,...rest}=e;return {...rest,chamberIndex:chamberIndex(chamber)}};
 return {version:coopMapVersion,sequence:++coop.sequence,level,seed,labyrinthType,width,height,exit,start,
  keys,totalKeys,relics,totalRelics,elapsed,won,gameOver,paused,gate:coop.gate,
  map:includeMap?{maze,seen:seen.map(row=>Array.from(row)),trapCells:[...trapCells]}:null,
  items:[...items],chambers:chambers.map(c=>({...c,area:[...c.area]})),
  active:chamberIndex(activeChamber),enemies:enemies.map(cleanEnemy),bossIndex:enemies.indexOf(boss),bossName,bossWarning,bossDefeated,bossStarted,bossArenaMode,
  projectiles:projectiles.map(p=>{const {chamber,...rest}=p;return {...rest,chamberIndex:chamberIndex(chamber)}}),
  chestsOpened,clearedChambers,monstersSlain,own:localFighter(),guest:coop.partner};
}
function applyCoopState(s){
 if(coopEnded||!s||!Number.isInteger(s.sequence)||s.sequence<=coop.received||!s.guest)return;
 if(!s.map&&coopReceivedMap!==s.version)return;
 const joining=!coop.active;
 coop.received=s.sequence;
 if(s.map){maze=s.map.maze;seen=s.map.seen.map(row=>Uint8Array.from(row));trapCells=new Set(s.map.trapCells);coopReceivedMap=s.version}
 ({level,seed,labyrinthType,width,height,exit,start,keys,totalKeys,relics,totalRelics,elapsed,won,gameOver,bossName,bossWarning,bossDefeated,bossStarted,bossArenaMode,chestsOpened,clearedChambers,monstersSlain}=s);
 items=new Map(s.items);chambers=s.chambers.map(c=>({...c,area:new Set(c.area)}));
 activeChamber=chambers[s.active]??null;
 enemies=s.enemies.map(e=>({...e,chamber:chambers[e.chamberIndex]??null}));
 boss=enemies[s.bossIndex]??null;
 projectiles=s.projectiles.map(p=>({...p,chamber:chambers[p.chamberIndex]??null}));
 const old=player;
 installFighter(s.guest);
 if(Math.abs(old.x-player.x)+Math.abs(old.y-player.y)<4){player.drawX=old.drawX;player.drawY=old.drawY}
 coop.partner=s.own;coop.active=true;started=true;practiceMode=false;
 if(joining){coopLocalPaused=false;coopEnded=false;coopDialog.close();enterCoopView();startScore()}
 coopHostPaused=!!s.paused;paused=coopLocalPaused||coopHostPaused||!!s.gate;
 if(s.gate&&!coop.gate){coop.gate=true;$('coopGateText').textContent='Los dos deben aceptar para viajar juntos a la arena.';coopGate.showModal()}
 if(!s.gate&&coop.gate){coop.gate=false;coopGate.close();coopLocalPaused=false;paused=coopHostPaused}
 updateUI();updateMapControls();
}
function startCoop(){
 if(!coop.host||!coop.peer)return;
 practiceMode=false;level=1;generate();coop.partner=freshPartner();coop.active=true;coopEnded=false;coopMapVersion++;
 coop.lastMessage=performance.now();coopTimer=0;coopInputTimer=0;coopMoveTimer=0;coopRemoteInput=null;
 started=true;coopLocalPaused=false;coopHostPaused=false;paused=false;coopDialog.close();enterCoopView();
 startScore();coopSend('state',packCoopState(true));
}
function endCoop(message,send=true){
 if(coopEnded)return;
 coopEnded=true;paused=true;
 if(send&&coop.host)coopSend('end',{message,won});
 coopGate.close();coopDialog.close();$('overlay').classList.add('pause-open');$('overlay').classList.remove('hidden');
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
 coopMapVersion++;coopSend('state',packCoopState(true));
}
function drawCoopPartner(camX,camY,t){
 if(!coop.active||!coop.partner)return;
 const p=coop.partner.player;
 const x=p.drawX*tile-camX,y=p.drawY*tile-camY;
 paintCharacter(ctx,'kero',x,y,1,p.face??1,Math.floor(t*4)%2);
 ctx.fillStyle='#97eaff';ctx.font='bold 10px monospace';ctx.fillText('P2',x+3,y-7);
}
window.drawCoopPartner=drawCoopPartner;
function coopDirection(){
 return touchDirection||Object.keys(input).find(direction=>input[direction])||null;
}
function coopFrame(dt){
 if(!coop.channel)return;
 if(!coop.host&&!coop.active){coopInputTimer+=dt;if(coopInputTimer>1){coopInputTimer=0;coopSend('hello')}}
 if(!coop.active||coopEnded)return;
 // Heartbeats are independent of player input and continue while paused.
 if(coopInputTimer>=1){coopInputTimer=0;coopSend('heartbeat')}
 coopBadge.hidden=false;coopBadge.textContent='COOP · '+(coop.host?'ANFITRIÓN':'INVITADO')+' · Compañero ♥ '+coop.partner?.lives+(paused?' · PAUSA':'');
 if(performance.now()-coop.lastMessage>60000){endCoop('La conexión con tu compañero dejó de responder.');return}
 coopInputTimer+=dt;coopTimer+=dt;
 if(!coop.host){
  if(paused)releaseDpad();
  const ease=Math.min(1,dt*12);player.drawX+=(player.x-player.drawX)*ease;player.drawY+=(player.y-player.drawY)*ease;
  if(coopInputTimer>.1){coopInputTimer=0;coopSend('input',{direction:paused||document.querySelector('dialog[open]')?null:coopDirection()})}
  return;
 }
 if(!paused&&!showMap&&!coop.gate&&coop.partner){
  withPartner(()=>{
   for(const field of ['invulnerable','attackCooldown','dodgeCooldown','hazardCooldown','guardTime']) {
    // These timers belong to the remote fighter, not the host.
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
 if(coopTimer>.2){coopTimer=0;coopSend('state',packCoopState(true))}
}
window.coopFrame=coopFrame;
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
 if(guardTime>0){guardTime=0;invulnerable=1;updateUI();return}
 lives=Math.max(0,lives-1);invulnerable=2;beep(145,.2);
 if(!lives&&((coopOtherLives??coop.partner?.lives??0)<=0))endCoop('Ambos aventureros cayeron. Pueden crear otra sala desde el menú.');
 updateUI();
};
const soloStep=step;
step=function(dx,dy){if(coop.active&&(coop.gate||lives<=0))return;return soloStep(dx,dy)};
const soloShowWelcome=showWelcome;
showWelcome=function(){if(coop.channel)leaveCoop();return soloShowWelcome()};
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
$('coopMenu').onclick=()=>{if(!account)return;$('coopStatus').textContent='Crea una sala o escribe el código de tu compañero.';coopDialog.showModal()};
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
 const own=localFighter(),previousOther=coopOtherLives,previousFighter=coopOtherFighter;
 coopOtherLives=own.lives;coopOtherFighter=own;installFighter(coop.partner);
 return ()=>{coop.partner=localFighter();installFighter(own);coopOtherLives=previousOther;coopOtherFighter=previousFighter};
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
 if(!coop.active)return player.x=chamber.x;player.y=chamber.y;player.drawX=chamber.x;player.drawY=chamber.y;
 soloActivateChamber(chamber);
 if(!coop.host||!chamber||chamber.active||chamber.done||activeChamber)return;
 // Gather both players before sealing a shared challenge.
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
 document.body.classList.add('playing');
 for(const direction of Object.keys(input))input[direction]=false;
 releaseDpad();
 if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
 canvas.tabIndex=0;canvas.focus({preventScroll:true});
}
$('coopCopy').onclick=async()=>{
 const code=$('coopCode').value.trim();
 if(!code){$('coopStatus').textContent='Crea una sala para obtener un código.';return}
 try{
  await navigator.clipboard.writeText(code);
  $('coopStatus').textContent='Código copiado. Envíalo a tu compañero.';
 }catch{
  const field=$('coopCode');field.focus();field.select();
  $('coopStatus').textContent='Mantén pulsado el código seleccionado y elige Copiar.';
 }
};

const soloCloseAccount=closeAccount;
closeAccount=function(){
 soloCloseAccount();
 if(coop.active)paused=coopLocalPaused||(!coop.host&&coopHostPaused)||coop.gate||coopEnded;
};
$('accountClose').onclick=closeAccount;

// Keep the host simulation alive when the browser suspends its animation frames.
function coopBackgroundTick(){
 if(!coop.active||coopEnded||!coop.host)return;
 const now=performance.now();
 if(now-last<180)return;
 // Advance in bounded steps instead of slowing movement to the background frame rate.
 if(now-last>1000)last=now-1000;
 let remaining=20;
 while(now-last>1&&remaining-->0)loop(Math.min(now,last+50),false);
}
setInterval(coopBackgroundTick,80);
function coopInputChanged(){
 if(!coop.active||coop.host||coopEnded)return;
 coopSend('input',{direction:paused||document.querySelector('dialog[open]')?null:coopDirection()});
}
window.coopInputChanged=coopInputChanged;
window.addEventListener('keydown',event=>{
 if(directionKeys[event.key])coopInputChanged();
});
window.addEventListener('keyup',event=>{
 if(directionKeys[event.key])coopInputChanged();
});
