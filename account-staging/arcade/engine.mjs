// No network, account credentials, balance changes or persistent score authority in the arcade.
export const range = (n) => Array.from({ length: n }, (_, i) => i);
export const rand = (n) => Math.floor(Math.random() * n);
export function shuffle(a) {
  for (let i = a.length - 1; i; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// Load only the selected game's dependencies. The browser shares module
// requests between the initial press and mount, including a cold Chess start.
export function gamePack(n,premiere=false) {
  if (!Number.isInteger(n) || n <= 15 || n > 72) return Promise.resolve(null);
  if(premiere)return import('./premieres.mjs');
  if (n > 60) return import('./club.mjs');
  if (n === 16)
    return Promise.all([import('./table.mjs'), import('./chess.mjs')]).then(([table]) => table);
  if (n === 19 || n >= 53)
    return Promise.all([import('./sports.mjs'), import('./motion.mjs')]).then(([sports]) => sports);
  if (n <= 25) return import('./table.mjs');
  if (n <= 35 || n === 43 || n === 52) return import('./logic.mjs');
  return import('./motion.mjs');
}
export function mount(g, ctx) {
  const { stage, controls, stats, msg, beep, help, tag } = ctx,
    life = new AbortController(),
    { signal } = life;
  stage.replaceChildren();
  controls.replaceChildren();
  stage.classList.add('extended');
  msg('Loading…');
  stats();
  tag.textContent = 'FREE ARCADE';
  const el = (type, parent, text = '', cl = '') => {
    let e = document.createElement(type);
    e.className = cl;
    e.textContent = text;
    parent.append(e);
    return e;
  };
  const on = (target, event, fn) =>
    target.addEventListener(event, fn, { signal });
  let done = false;
  function end(text) {
    if (done || signal.aborted) return;
    done = true;
    ctx.logRound?.(text);
    msg(text);
    const result=el('div',stage,text,'result');
    result.setAttribute('role','status');
    globalThis.aurumFX?.enter(result);
    controls.replaceChildren();
    const b = el('button', controls, 'Play again', 'primary');
    b.onclick = () => document.getElementById('restart').click();
  }
  function button(title, fn, cl = '') {
    let b = el('button', controls, title, cl);
    b.onclick = () => {
      if (!done && !signal.aborted) {
        if(!b.dataset.transport)beep();
        fn(b);
      }
    };
    return b;
  }
  function grid(w, items, tap, styles = () => '', parent = stage) {
    parent.replaceChildren();
    let board = el('div', parent, '', 'matrix cols' + w);
    items.forEach((v, i) => {
      let b = el('button', board, v, styles(i, v));
      b.setAttribute(
        'aria-label',
        'Row ' +
          (1 + Math.floor(i / w)) +
          ', column ' +
          ((i % w) + 1) +
          ' ' +
          (v || 'empty'),
      );
      b.onclick = () => {
        if (!done && !signal.aborted) {
          beep('tile');
          tap(i);
        }
      };
    });
    return board;
  }
  function intro(t, h) {
    tag.textContent = t;
    help.textContent = h;
    msg(h);
  }
  const n = g.number;
  gamePack(n,g.premiere)
    .then((m) => {
      if (!signal.aborted)
        return m.play(n, {
          ...ctx,
          on,
          signal,
          el,
          button,
          end,
          grid,
          intro,
          stopped: () => signal.aborted || done,
        });
    })
    .catch(() => {
      if (!signal.aborted) {
        // Browsers can cache a failed module import until the next navigation.
        // The URL fragment restores this game without contacting the account app.
        stage.replaceChildren();
        controls.replaceChildren();
        msg('Game unavailable. Reconnect to reload this game.');
        const reload = button('Reload game', () => location.reload(), 'primary');
        const connection = () => { reload.disabled = !navigator.onLine; };
        on(window, 'online', connection);
        on(window, 'offline', connection);
        connection();
      }
    });
  return () => life.abort();
}
