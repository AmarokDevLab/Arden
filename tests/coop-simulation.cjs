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
  const context = new Proxy({}, { get: () => () => {} });
  let sandbox;

  class Element {
    constructor(id) {
      this.id = id;
      this.style = {};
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
  // A live room tolerates a full minute without a peer heartbeat.
  run(host, 'paused=true;coop.lastMessage=performance.now()');
  clock += 59999;
  run(host, 'coopFrame(0)');
  assert.equal(run(host, 'coopEnded'), false, 'Must wait the full 60 seconds');
  clock += 2;
  run(host, 'coopFrame(0)');
  assert.equal(run(host, 'coopEnded'), true, 'Must terminate after 60 seconds without a response');
  console.log('PASS: lobby wait, delayed acknowledgement, transient Presence, P2 movement, pause/resume and background host.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

module.exports = { createClient, run };
