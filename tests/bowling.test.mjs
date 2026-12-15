import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreBowling as score } from '../account-staging/arcade/sports.mjs';
for (const [label, pins, total] of [
  ['perfect', Array(12).fill(10), 300],
  ['all spares', Array(21).fill(5), 150],
  ['all open', Array(20).fill(4), 80],
  ['all gutters', Array(20).fill(0), 0],
  ['mixed', [10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1], 167],
  ['tenth strike then spare', [...Array(18).fill(0), 10, 7, 3], 20],
  ['tenth spare then strike', [...Array(18).fill(0), 7, 3, 10], 20],
]) {
  test('ten-pin bowling · ' + label, () => {
    for (let i = 0; i < pins.length; i++) {
      const game = score(pins.slice(0, i));
      assert.equal(game.done, false);
      assert.ok(game.pins >= pins[i]);
    }
    const end = score(pins);
    assert.equal(end.score, total);
    assert.equal(end.done, true);
    assert.equal(end.frames.length, 10);
  });
}
test('strike and spare are pending until enough rolls are recorded', () => {
  assert.equal(score([10, 1]).score, 0);
  assert.equal(score([10, 1, 3]).score, 18);
  assert.equal(score([2, 8]).frames[0].score, null);
  assert.equal(score([2, 8, 1]).score, 11);
  for (const rolls of [
    [2, 9],
    [11],
    [-1],
    [3.5],
    Array(13).fill(10),
    [...Array(18).fill(0), 10, 6, 5],
  ])
    assert.throws(() => score(rolls));
});
