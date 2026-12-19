// Original generated raster artwork. Loaded on demand by the selected arena.
// The atlas is presentation only: all hit regions and scoring remain in the games.
const files = {
  action: '/art/canvas-action.webp',
  sports: '/art/canvas-sports.webp',
  worlds: '/art/canvas-worlds.webp',
};
const sprites = {
  ship: ['action', 0], crystal: ['action', 1], turret: ['action', 2], enemy: ['action', 3],
  runner: ['action', 4], crate: ['action', 5], apple: ['action', 6], orange: ['action', 7],
  bomb: ['action', 8], snakeHead: ['action', 9], snakeBody: ['action', 10], brick: ['action', 11],
  carGold: ['action', 12], carRed: ['action', 13], kart: ['action', 14], tree: ['action', 15],
  basketball: ['sports', 0], football: ['sports', 1], cricket: ['sports', 2], golf: ['sports', 3],
  bowling: ['sports', 4], pin: ['sports', 5], malletGold: ['sports', 6], malletRed: ['sports', 7],
  puck: ['sports', 8], pingpong: ['sports', 9], bat: ['sports', 10], keeper: ['sports', 11],
  discLight: ['sports', 12], discDark: ['sports', 13], queen: ['sports', 14], striker: ['sports', 15],
};
// Measured alpha bounds inside 320px atlas cells; removes transparent gutters
// without resizing the physics objects or including neighbouring sprites.
const bounds = {
  action: [[16,11,292,285],[22,15,273,278],[31,21,261,274],[25,54,271,221],
    [46,8,232,296],[35,27,250,265],[31,7,258,288],[30,13,275,283],
    [40,7,251,290],[18,68,292,170],[13,86,292,144],[15,85,288,145],
    [69,8,183,300],[64,7,193,301],[39,12,242,293],[13,9,294,291]],
  sports: [[17,17,286,289],[18,18,285,287],[21,18,280,288],[18,19,283,287],
    [14,15,293,294],[101,8,118,304],[15,20,285,287],[12,17,291,293],
    [15,20,288,294],[16,20,286,290],[130,9,59,306],[4,10,311,296],
    [13,15,293,299],[13,16,293,298],[12,15,292,299],[9,15,298,300]],
};
const worlds = {
  19: 8, 36: 0, 37: 4, 38: 4, 39: 1, 40: 0, 41: 3, 42: 3,
  44: 3, 45: 2, 46: 1, 47: 1, 48: 4, 49: 5, 50: 5, 51: 5,
  53: 4, 54: 6, 55: 7, 56: 7, 57: 4, 58: 6, 59: 5, 60: 0,
};
const loaded = new Map();
function acquire(name, changed, signal) {
  if (typeof Image !== 'function' || signal?.aborted) return;
  let entry = loaded.get(name);
  if (!entry) {
    const image = new Image();
    entry = { image, ready: false, listeners: new Set() };
    loaded.set(name, entry);
    image.decoding = 'async';
    image.onload = () => {
      entry.ready = image.naturalWidth > 0;
      for (const listener of entry.listeners) listener();
      entry.listeners.clear();
    };
    image.onerror = () => { entry.listeners.clear(); loaded.delete(name); };
    image.src = files[name];
  }
  if (entry.ready) return;
  const notify = () => { if (!signal?.aborted) changed(); };
  entry.listeners.add(notify);
  signal?.addEventListener?.('abort', () => entry.listeners.delete(notify), { once: true });
}
function source(name) {
  const entry = loaded.get(name);
  return entry?.ready ? entry.image : null;
}
export function canvasArt(context, number) {
  const enabled = Object.hasOwn(worlds, number);
  const atlas = number === 19 || number === 48 || number >= 53 ? 'sports' : 'action';
  return {
    load(changed, signal) {
      if (!enabled) return;
      acquire(atlas, changed, signal);
      if (number === 37 || number === 38) acquire('sports', changed, signal);
      acquire('worlds', changed, signal);
    },
    // Bounds are the existing visual object bounds, not new collision extents.
    sprite(name, x, y, width, height = width, rotation = 0) {
      const spec = sprites[name];
      if (!enabled || !spec) return false;
      const image = source(spec[0]);
      if (!image) return false;
      const size = image.naturalWidth / 4;
      const scale = size / 320;
      const [left, top, sw, sh] = bounds[spec[0]][spec[1]];
      const sx = (spec[1] % 4) * size + (left - 1) * scale;
      const sy = Math.floor(spec[1] / 4) * size + (top - 1) * scale;
      context.save();
      context.translate(x + width / 2, y + height / 2);
      if (rotation) context.rotate(rotation);
      context.drawImage(image, sx, sy, (sw + 2) * scale, (sh + 2) * scale,
        -width / 2, -height / 2, width, height);
      context.restore();
      return true;
    },
    surface(index, x = 0, y = 0, width = 360, height = 360, target = context) {
      const image = enabled && source('worlds');
      if (!image) return false;
      const size = image.naturalWidth / 3;
      // Inset by one source pixel to prevent a neighbouring cell bleeding at the edge.
      target.drawImage(image, (index % 3) * size + 1, Math.floor(index / 3) * size + 1,
        size - 2, size - 2, x, y, width, height);
      return true;
    },
    background(target) {
      return enabled && this.surface(worlds[number], 0, 0, 360, 360, target);
    },
  };
}
