const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');

const html = fs.readFileSync('arden_el_caballero_pwa.html', 'utf8');
let main = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]).join('\n');
main = main.slice(0, main.indexOf("$('upgradeDialog').addEventListener('cancel'"));
const clients = [];
const deliveries = [];
let clock = 0;

function createClient() {
  const timers = [];
  const elements = new Map();
  const listeners = new Map();
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, {
    get: (_, name) => String(name).startsWith('create') && String(name).endsWith('Gradient') ? () => gradient : () => {}
  });
  let sandbox;

  class Element {
    constructor(id) {
      this.id = id;
      this.style = { setProperty(name, value) { this[name] = value; } };
      this.dataset = {};
      this.value = '';
      this.open = false;
      this.disabled = false;
      this.children = [];
      this.handlers = new Map();
      const classes = new Set();
      this.classList = {
        add: (...names) => names.forEach(name => classes.add(name)),
        remove: (...names) => names.forEach(name => classes.delete(name)),
        contains: name => classes.has(name),
        toggle: (name, force) => {
          const add = force ?? !classes.has(name);
          add ? classes.add(name) : classes.delete(name);
          return add;
        }
      };
    }
    getContext() { return context; }
    setAttribute() {}
    addEventListener(type, handler) { this.handlers.set(type, handler); }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    getBoundingClientRect() { return { width: 1200, height: 700, left: 0, right: 90 }; }
    querySelectorAll() { return []; }
    focus() { sandbox.document.activeElement = this; }
    blur() { sandbox.document.activeElement = sandbox.document.body; }
    closest(selector) { return selector.includes('input') && this.id === 'coopCode' ? this : null; }
    showModal() { this.open = true; }
    close() { this.open = false; }
  }
  function element(id) {
    if (!elements.has(id)) elements.set(id, new Element(id));
    return elements.get(id);
  }
  const body = element('body');
  sandbox = {
    console, Math, Date, Map, Set, Uint8Array, Int16Array,
    crypto: webcrypto, performance: { now: () => clock },
    Element, HTMLElement: Element,
    requestAnimationFrame() {}, setTimeout: () => 0, setInterval: callback => {timers.push(callback);return timers.length}, clearInterval() {},
    matchMedia: () => ({ matches: false }),
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    document: {
      body, head: element('head'), activeElement: body,
      getElementById: element,
      querySelector(selector) {
        if (selector === 'dialog[open]') return [...elements.values(), ...body.children].find(item => item.open) ?? null;
        return element('query');
      },
      createElement: tag => new Element(tag),
      addEventListener() {}
    },
    navigator: {}, screen: {}, devicePixelRatio: 1
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(main, sandbox);
  vm.runInContext(fs.readFileSync('coop.js', 'utf8'), sandbox);
  const client = { sandbox, channels: [], listeners, element, timers };
  clients.push(client);
  sandbox.testDB = {
    channel(name) {
      const handlers = {};
      const channel = {
        name, handlers,
        on(type, filter, handler) { handlers[type] = handler; return channel; },
        subscribe(handler) { handler('SUBSCRIBED'); return channel; },
        track: async () => {},
        presenceState: () => ({}),
        send: async message => {
          for (const other of clients) {
            for (const target of other.channels) {
              if (target !== channel && target.name === name) {
                const payload = JSON.parse(JSON.stringify(message.payload));
                deliveries.push(() => target.handlers.broadcast?.({ payload }));
              }
            }
          }
          return 'ok';
        }
      };
      client.channels.push(channel);
      return channel;
    },
    removeChannel: async channel => { client.channels = client.channels.filter(item => item !== channel); }
  };
  run(client, "db=testDB;account={id:crypto.randomUUID()};accountProgress={current_level:4};$('authGate').classList.add('hidden');beep=()=>{};startScore=()=>{};resize();generate();showWelcome();");
  return client;
}

function run(client, code) { return vm.runInContext(code, client.sandbox); }
function flush() { while (deliveries.length) deliveries.shift()(); }
function key(client, name, down = true) {
  for (const handler of client.listeners.get(down ? 'keydown' : 'keyup') ?? []) {
    handler({ key: name, repeat: false, preventDefault() {} });
  }
}
function frames(host, guest, seconds) {
  for (let frame = 0; frame < seconds * 60; frame++) {
    clock += 1000 / 60;
    run(guest, 'loop(' + clock + ')');
    flush();
    run(host, 'loop(' + clock + ')');
    flush();
  }
}

if (require.main === module) (async () => {
  const host = createClient();
  const guest = createClient();
  await run(host, 'connectCoop(true)');
  run(guest, "$('coopCode').value='" + run(host, 'coopRoom') + "'");
  await run(guest, 'connectCoop(false)');
  await Promise.resolve();
  flush();
  // Real users may spend a long time sharing the code before pressing Start.
  clock += 60000;
  run(host, 'startCoop()');
  // The first animation frame can run before the first remote acknowledgement.
  clock += 16;
  host.channels[0].handlers.presence();
  assert.equal(run(host,'coopEnded'),false,'An early empty Presence sync must not terminate a connected match');
  run(host,'loop('+clock+')');
  assert.equal(run(host,'coopEnded'),false,'Waiting in the lobby must not trigger an immediate disconnect');
  flush();
  assert.equal(run(guest, 'paused'), false);
  // Open a known corridor so movement, rather than a random wall, is tested.
  run(host, "enemies=[];for(let x=1;x<12;x++)maze[1][x]=0;coopSend('state',packCoopState(true))");
  flush();
  key(guest, 'ArrowRight');
  frames(host, guest, 1);
  assert.ok(run(host, 'coop.partner.player.x') > 1, 'Host must apply guest keyboard movement');
  assert.ok(run(guest, 'player.x') > 1, 'Guest must receive its authoritative movement');
  console.log('P2 movement', run(guest, 'JSON.stringify(player)'));
  key(guest, 'ArrowRight', false);
  frames(host, guest, .3);
  const stopped = run(guest, 'player.x');
  frames(host, guest, .5);
  assert.equal(run(guest, 'player.x'), stopped, 'Releasing the key must stop movement');
  run(host, 'togglePause()');
  frames(host, guest, .3);
  assert.equal(run(guest, 'paused'), true);
  run(host, "$('modalStart').onclick()");
  frames(host, guest, .3);
  assert.equal(run(guest, 'paused'), false);
  // Occluded/background host: Chromium may suspend requestAnimationFrame.
  run(host, 'document.hidden=true');
  const beforeBackground=run(guest,'player.x');
  key(guest,'ArrowRight');
  for(let frame=0;frame<90;frame++){
    clock+=1000/60;
    run(guest,'loop('+clock+')');
    flush();
    for(const timer of host.timers)timer();
    flush();
  }
  assert.ok(run(guest,'player.x')>beforeBackground,'Guest must still move when host rendering is suspended');
  key(guest,'ArrowRight',false);
  run(host,"paused=false;testCoopRoom=chambers.find(room=>room.kind==='guard');withPartner(()=>activateChamber(testCoopRoom))");
  assert.equal(run(host,'testCoopRoom.active'),true,'Cooperative room must activate');
  assert.equal(run(host,'player.x'),run(host,'coop.partner.player.x'),'Both players gather before a room seals');
  // v2: compact state, map only on change, fx, pings, revive and quality HUD.
  run(host, 'paused=false;coopFrame(0)');
  const sent = [];
  const channel = host.channels[0];
  const originalSend = channel.send;
  channel.send = async message => { sent.push(message.payload); return originalSend(message); };
  frames(host, guest, 2);
  const states = sent.filter(payload => payload.type === 'state');
  assert.ok(states.length >= 12, 'Host must stream state about 8 times per second, got ' + states.length);
  const withMap = states.filter(payload => payload.data.map);
  assert.ok(withMap.length <= Math.ceil(states.length / 8) + 1, 'The map must not travel with every state (' + withMap.length + '/' + states.length + ')');
  const mapSize = JSON.stringify(run(host, 'packCoopState(true)')).length;
  const lightSize = JSON.stringify(run(host, 'packCoopState(false)')).length;
  assert.ok(lightSize < mapSize / 3, 'Light state (' + lightSize + ') must be far smaller than a map state (' + mapSize + ')');
  // Wall changes must bump the map version so the guest refreshes the layout.
  const versionBefore = run(host, 'coopMapVersion');
  run(host, "testRoomB=chambers.find(room=>!room.done&&room!==testCoopRoom);withPartner(()=>completeChamber(testRoomB))");
  assert.ok(run(host, 'coopMapVersion') > versionBefore, 'Completing a room must schedule a map refresh');
  // v3: aunque el estado viaja por partes (mapa, objetos/salas y niebla solo si cambian),
  // el invitado debe terminar viendo exactamente el mismo mundo que el anfitrión.
  frames(host, guest, 1);
  const snap = "JSON.stringify({maze,items:[...items],chambers:chambers.map(c=>[c.kind,c.done,c.active,c.x,c.y,[...c.area].sort((a,b)=>a-b).join(','),c.blocks,c.goals]),enemies:enemies.map(e=>[e.type,e.x,e.y,e.hp,e.elite||null]),trap:[...trapCells]})";
  assert.equal(run(guest, snap), run(host, snap), 'Guest world (map, items, rooms, enemies) must match the host');
  const seenHost = run(host, "seen.map(r=>Array.from(r).join('')).join('')");
  const seenGuest = run(guest, "seen.map(r=>Array.from(r).join('')).join('')");
  for (let i = 0; i < seenHost.length; i++) if (seenHost[i] === '1') assert.equal(seenGuest[i], '1', 'Guest must know every cell the host revealed');
  // Una sala nueva con bloques y un objeto recogido también llegan al invitado.
  run(host, "items.set(id(2,1),'flower');chambers[0].blocks=[{x:3,y:3}];chambers[0].goals=[{x:4,y:3}]");
  frames(host, guest, 1);
  assert.equal(run(guest, "items.get(id(2,1))"), 'flower', 'Item changes must reach the guest');
  assert.equal(run(guest, "JSON.stringify(chambers[0].blocks)"), '[{"x":3,"y":3}]', 'Room changes must reach the guest');
  // La niebla descubierta por el anfitrión llega como lista de casillas nuevas.
  run(host, "seen[40][40]=1;seen[40][41]=1");
  frames(host, guest, 1);
  assert.equal(run(guest, "seen[40][40]+seen[40][41]"), 2, 'Newly revealed cells must reach the guest');
  // Shared effects: notes from the host appear on the guest.
  run(host, "note('✦ PRUEBA DE AVISO')");
  flush();
  assert.equal(run(guest, "$('toast').textContent"), '✦ PRUEBA DE AVISO', 'Guest must see host notices');
  // Pings travel both ways.
  run(guest, 'coopPingAt=0;coopPing()');
  flush();
  assert.equal(run(host, 'coopPings.length'), 1, 'Host must receive the guest ping');
  clock += 1300;
  run(host, 'coopPingAt=0;coopPing()');
  flush();
  assert.equal(run(guest, 'coopPings.filter(ping=>!ping.mine).length'), 1, 'Guest must receive the host ping');
  // A fallen partner is revived by clearing a room or picking up a flower.
  run(host, 'coop.partner.lives=0;coopRevive("prueba")');
  assert.equal(run(host, 'coop.partner.lives'), 1, 'Partner must be revived');
  run(host, 'coop.partner.lives=0;pickupFx(1,1,"heal")');
  assert.equal(run(host, 'coop.partner.lives'), 1, 'Picking up a flower must revive the partner');
  // Revive must also work while the partner is the acting fighter.
  run(host, 'lives=0;withPartner(()=>coopRevive("prueba"))');
  assert.equal(run(host, 'lives'), 1, 'The host must be revived when the partner acts');
  // A guest that stops seeing the host sees degraded quality before the match ends.
  run(host, 'paused=true;coop.lastMessage=performance.now()');
  clock += 6000;
  run(host, 'coopFrame(0)');
  assert.equal(run(host, "coopNet.dataset.q"), 'bad', 'Quality HUD must flag a silent peer');
  assert.equal(run(host, 'coopEnded'), false, 'A silent peer is tolerated until the timeout');
  // A live room tolerates a silent peer until COOP_TIMEOUT_MS.
  const timeout = run(host, 'COOP_TIMEOUT_MS');
  run(host, 'coop.lastMessage=performance.now()');
  clock += timeout - 1;
  run(host, 'coopFrame(0)');
  assert.equal(run(host, 'coopEnded'), false, 'Must wait the full timeout');
  clock += 2;
  run(host, 'coopFrame(0)');
  assert.equal(run(host, 'coopEnded'), true, 'Must terminate after the timeout without a response');
  console.log('PASS: lobby wait, delayed acknowledgement, transient Presence, P2 movement, pause/resume, background host, light state, shared fx, pings, revive and timeout.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

module.exports = { createClient, run, frames, flush, key };
