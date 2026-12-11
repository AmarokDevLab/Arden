// Mide cuántos bytes y mensajes por segundo envía el anfitrión del cooperativo.
// Uso: node tests/coop-bandwidth.cjs
const { createClient, run, frames, flush, key } = require('./coop-simulation.cjs');

(async () => {
  const host = createClient(), guest = createClient();
  await run(host, 'connectCoop(true)');
  run(guest, "$('coopCode').value='" + run(host, 'coopRoom') + "'");
  await run(guest, 'connectCoop(false)');
  await Promise.resolve();
  flush();
  run(host, 'startCoop()');
  flush();
  frames(host, guest, 1);
  // Escenario típico: el invitado camina y el anfitrión pelea con varios efectos.
  run(host, "for(let x=1;x<30;x++)maze[1][x]=0");
  const sent = [];
  const channel = host.channels[0], original = channel.send;
  channel.send = async message => {
    const d = message.payload;
    sent.push({ type: d.type, bytes: JSON.stringify(d).length, hasMap: !!d.data?.map });
    return original(message);
  };
  const SECONDS = 10;
  key(guest, 'ArrowRight');
  for (let s = 0; s < SECONDS; s++) {
    run(host, "addBurst(2,1,'#ffffff',8,40);addFloater('-1',50,50,'#fff',11);sfx('hit');addBurst(3,1,'#ffffff',8,40)");
    frames(host, guest, 1);
  }
  key(guest, 'ArrowRight', false);
  const by = {};
  for (const m of sent) { by[m.type] ??= { n: 0, bytes: 0 }; by[m.type].n++; by[m.type].bytes += m.bytes; }
  const total = sent.reduce((a, m) => a + m.bytes, 0);
  const states = sent.filter(m => m.type === 'state');
  console.log('Mapa: ' + run(host, 'width') + 'x' + run(host, 'height'));
  console.log('Total anfitrión: ' + Math.round(total / SECONDS) + ' B/s · ' + Math.round(sent.length / SECONDS) + ' mensajes/s');
  console.log('Estado: ' + Math.round(states.reduce((a, m) => a + m.bytes, 0) / states.length) + ' B por paquete · con mapa: ' + states.filter(m => m.hasMap).length + ' de ' + states.length);
  for (const [type, v] of Object.entries(by)) console.log('  ' + type.padEnd(10) + v.n / SECONDS + ' msg/s · ' + Math.round(v.bytes / SECONDS) + ' B/s');
})().catch(error => { console.error(error); process.exitCode = 1; });
