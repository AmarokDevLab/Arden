const assert=require('node:assert/strict');
const {createClient,run}=require('./coop-simulation.cjs');
const client=createClient();
const kinds=['guard','dart','relay','puzzle','waves','blocks','lure','treasure','secret'];
for(const level of [1,2,3]) for(const kind of kinds){
 run(client,"level="+level+";generate();started=true;paused=false;invulnerable=1000");
 run(client,"testRoom=chambers[0];testRoom.kind='"+kind+"';enemies=[];player.x=testRoom.x-1;player.y=testRoom.y;step(1,0)");
 assert.equal(run(client,"testRoom.active||testRoom.done"),true,kind+' must activate through normal movement');
 if(kind==='puzzle'||kind==='relay'){
  run(client,"testRoom.puzzlePreview=0;for(const index of [...testRoom.switchOrder]){const [x,y]=testRoom.switches[index];player.x=x-1;player.y=y;step(1,0)}");
  assert(run(client,'testRoom.done'),kind+' must complete');
 }else if(kind==='dart'){
  run(client,'updateRoomChallenge(8)');assert(run(client,'testRoom.done'));
 }else if(kind==='blocks'){
  // Los bloques se generan en línea recta con su placa: se empuja cada uno hasta ella.
  run(client,"for(let i=0;i<testRoom.blocks.length;i++){const b=testRoom.blocks[i],g=testRoom.goals[i],dx=Math.sign(g.x-b.x),dy=Math.sign(g.y-b.y),k=Math.abs(g.x-b.x)+Math.abs(g.y-b.y);player.x=b.x-dx;player.y=b.y-dy;for(let s=0;s<k;s++)step(dx,dy)}");
  assert(run(client,'testRoom.done'),'block puzzle must be solvable');
 }else if(kind==='lure'){
  run(client,'enemy=enemies.find(e=>e.chamber===testRoom);enemy.x=testRoom.goal.x;enemy.y=testRoom.goal.y;updateRoomChallenge(.4)');
  assert(run(client,'testRoom.done'));
 }else if(kind==='guard'||kind==='waves'){
  run(client,'enemies=[];checkChamberClear()');
  if(kind==='waves')run(client,'enemies=[];checkChamberClear()');
  assert(run(client,'testRoom.done'));
 }
 console.log('PASS: level',level,'room',kind);
}
