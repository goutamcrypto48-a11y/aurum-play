import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { catalog } from '../account-staging/catalog.mjs';
import { routes } from '../account-staging/routes.mjs';
import { Chess } from '../account-staging/arcade/chess.mjs';
import { flips, jumps, line } from '../account-staging/arcade/table.mjs';
import { marks, triples, adjacent } from '../account-staging/arcade/logic.mjs';
test('72 distinct game routes and cover images, player only', async () => {
  const player = routes(false),
    staff = routes(true);
  assert.equal(catalog.length, 72);
  assert.equal(new Set(catalog.map((x) => x.id)).size, 72);
  const seen = new Set();
  for (const [i, x] of catalog.entries()) {
    assert.equal(x.number, i + 1);
    const path = '/art/' + x.cover + (x.vector?'.svg':'.webp');
    assert.equal(staff.has(path), false);
    let img = await readFile(player.get(path)[0]);
    if(x.vector){
      assert.match(img.toString(),/^<svg .*width="640" height="400"/);
      assert.doesNotMatch(img.toString(),/<script|href=|onload=/i);
    }else assert.equal(img.toString('ascii', 8, 12), 'WEBP');
    seen.add(img.toString('base64'));
  }
  assert.equal(seen.size, 72);
});
test('chess refuses illegal move and recognizes checkmate', () => {
  const game = new Chess();
  assert.throws(() => game.move('e5'));
  for (const m of ['f3', 'e5', 'g4', 'Qh4#']) game.move(m);
  assert.ok(game.isCheckmate());
});
test('checkers forces captures and supports subsequent jumps', () => {
  const b = Array(64).fill(0);
  b[42] = 1;
  b[44] = 1;
  b[33] = 2;
  b[17] = 2;
  assert.deepEqual(jumps(b, 1), [[42, 24, 33]]);
  b[24] = 1;
  b[33] = b[42] = 0;
  assert.deepEqual(jumps(b, 1, 24), [[24, 10, 17]]);
});
test('reversi requires a bounding piece and never wraps between rows', () => {
  let b = Array(64).fill(0);
  b[27] = b[36] = 1;
  b[28] = b[35] = 2;
  assert.deepEqual(flips(b, 20, 1), [28]);
  assert.deepEqual(flips(b, 0, 1), []);
  assert.equal(line(7, 1, 0), -1);
});
test('match-three clears intersections once and never joins edges', () => {
  assert.deepEqual(triples([0, 0, 2, 2, 2, 0, 0, 0, 0], 3), []);
  assert.equal(triples([1, 2, 3, 2, 2, 2, 3, 2, 1], 3).length, 5);
  assert.equal(adjacent(7, 8, 8), false);
});
test('word guess uses each hidden letter only once', () => {
  assert.deepEqual(marks('TRAIN', 'TREAT'), [
    'hint',
    'hint',
    'fixed',
    'on',
    'fixed',
  ]);
});
