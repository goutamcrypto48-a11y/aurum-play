import test from 'node:test';
import assert from 'node:assert/strict';
import { raceStep, fleet } from '../account-staging/arcade/table.mjs';
import { scoreCarrom } from '../account-staging/arcade/sports.mjs';
test('Ludo launch, capture, stars, blockades and exact lane finish', () => {
  const start = [[], [-1, 0, 4, 22], [-1, 28, 34, 51]];
  assert.equal(raceStep(start, 1, 0, 4), undefined);
  assert.equal(raceStep(start, 1, 0, 6).next[1][0], 0);
  const hit = raceStep(start, 1, 1, 2);
  assert.equal(hit.captured, true);
  assert.equal(hit.next[2][1], -1);
  assert.equal(raceStep(start, 1, 2, 4).captured, false);
  assert.equal(start[2][1], 28);
  assert.equal(raceStep([[], [0], [28, 28]], 1, 0, 4), undefined);
  assert.equal(raceStep([[], [0], [34, 34]], 1, 0, 6).next[1][0], 6);
  assert.equal(raceStep([[], [51, 56, 56, 56], [25]], 1, 0, 6), undefined);
  assert.equal(raceStep([[], [51, 56, 56, 56], [25]], 1, 0, 5).won, true);
});
test('both fleet layouts contain the required number of distinct straight cells', () => {
  for (const [size, lengths] of [
    [10, [5, 4, 3, 3, 2]],
    [8, [4, 3, 3, 2, 2]],
  ]) {
    for (let j = 0; j < 80; j++) {
      const board = fleet(size, lengths);
      assert.deepEqual(
        board.map((x) => x.length),
        lengths,
      );
      assert.equal(
        new Set(board.flat()).size,
        lengths.reduce((a, b) => a + b),
      );
      for (const ship of board) {
        const step = ship[1] - ship[0];
        assert.ok([1, size].includes(step));
        if (step === 1)
          assert.equal(
            Math.floor(ship[0] / size),
            Math.floor(ship.at(-1) / size),
          );
        assert.ok(
          ship.every(
            (x, i) => x === ship[0] + i * step && x >= 0 && x < size * size,
          ),
        );
      }
    }
  }
});
test('Carrom solo queen cover, failed cover, penalty and no repeated bonus', () => {
  assert.equal(scoreCarrom('on board', 0, true, false).queen, 'cover');
  assert.deepEqual(scoreCarrom('cover', 1, false, false), {
    points: 4,
    queen: 'covered',
    replace: false,
  });
  assert.equal(scoreCarrom('on board', 1, true, false).points, 4);
  assert.equal(scoreCarrom('covered', 1, false, false).points, 1);
  assert.equal(scoreCarrom('cover', 0, false, false).replace, true);
  assert.equal(scoreCarrom('on board', 1, true, true).replace, true);
  assert.equal(scoreCarrom('on board', 0, false, true).points, -1);
});
