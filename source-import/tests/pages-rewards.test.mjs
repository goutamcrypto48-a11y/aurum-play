import test from 'node:test';
import assert from 'node:assert/strict';
import { attendanceStep, completedGames, mountPage } from '../dist/pages.js';

function round(id, game, status, stake = 100) {
  return { id, game, status, title: game, stake, reward: status === 'won' ? 200 : 0, at: new Date().toISOString() };
}

function mount(name, history) {
  let state = { balance: 10000, history, bonus: 0, bonusLedger: [], preferences: {}, profile: { name: 'Player', id: 'AP1' }, favorites: [], rewardTasks: [] };
  let modal;
  const container = { innerHTML: '', handlers: {}, addEventListener(name, fn) { this.handlers[name] = fn; }, querySelector() { return null; }, querySelectorAll() { return []; } };
  const cleanup = mountPage(container, { name }, {
    getState: () => state,
    updateState: updater => (state = updater(state)),
    navigate() {}, toast() {}, openModal(value) { modal = value; },
    esc: value => String(value ?? ''), icon: () => '<svg></svg>', format: value => Number(value).toFixed(2)
  });
  return {
    container, cleanup, state: () => state, modal: () => modal,
    click(dataset) { container.handlers.click({ target: { closest: () => ({ dataset, disabled: false }) } }); }
  };
}

test('only won/lost game settlements count as completed rounds', () => {
  const history = [round('won', 'wingo', 'won'), round('lost', 'k3', 'lost'), round('cancel', 'fived', 'cancelled'), round('refund', 'trx', 'refunded'), round('pending', 'motorace', 'pending'), round('unknown', 'wingo', 'completed'), round('wallet', 'wallet', 'won'), round('reward', 'reward', 'lost')];
  assert.deepEqual(completedGames({ history }).map(item => item.id), ['won', 'lost']);
});

test('refunded/cancelled stakes do not produce rebate; settled stakes do once', () => {
  const app = mount('rebate', [round('won', 'wingo', 'won', 200), round('lost', 'k3', 'lost', 300), round('cancel', 'fived', 'cancelled', 10000), round('refund', 'trx', 'refunded', 10000)]);
  app.click({ action: 'collect-rebate' });
  assert.equal(app.state().balance, 10005);
  assert.equal(app.state().practiceRebate.claimed, 5);
  app.click({ action: 'collect-rebate' });
  assert.equal(app.state().balance, 10005);
  app.cleanup();
});

test('cancelled game families cannot unlock the daily challenge', () => {
  const app = mount('activity', [round('won', 'wingo', 'won'), round('cancel', 'fived', 'cancelled'), round('refund', 'trx', 'refunded')]);
  app.click({ event: 'explore' });
  assert.equal(app.modal().actions[0].label, 'Explore games');
  assert.match(app.modal().html, /1 \/ 3/);
  app.cleanup();
});

test('three settled game families unlock the challenge', () => {
  const app = mount('activity', [round('won', 'wingo', 'won'), round('lost', 'k3', 'lost'), round('another', 'fived', 'lost')]);
  app.click({ event: 'explore' });
  assert.equal(app.modal().actions[0].label, 'Collect 150 credits');
  app.modal().actions[0].onClick(() => {});
  assert.equal(app.state().balance, 10150);
  app.cleanup();
});

test('cancelled rounds cannot advance VIP milestones', () => {
  const app = mount('vip', Array.from({ length: 10 }, (_, n) => round(`cancel-${n}`, 'wingo', 'cancelled')));
  assert.match(app.container.innerHTML, /<h2>VIP 0<\/h2>/);
  app.cleanup();
  const settled = mount('vip', Array.from({ length: 10 }, (_, n) => round(`settled-${n}`, 'wingo', n % 2 ? 'won' : 'lost')));
  assert.match(settled.container.innerHTML, /<h2>VIP 1<\/h2>/);
  settled.cleanup();
});

test('attendance keeps total streak while rewards wrap on days 7, 8, 9', () => {
  const seventh = attendanceStep({ days: 6, lastClaim: '2026-12-06' }, '2026-12-07');
  assert.equal(seventh.reward, 250);
  assert.deepEqual(seventh.afterClaim, { days: 7, lastClaim: '2026-12-07' });
  const eighth = attendanceStep(seventh.afterClaim, '2026-12-08');
  assert.equal(eighth.reward, 25);
  assert.deepEqual(eighth.afterClaim, { days: 8, lastClaim: '2026-12-08' });
  const ninth = attendanceStep(eighth.afterClaim, '2026-12-09');
  assert.equal(ninth.reward, 35);
  assert.deepEqual(ninth.afterClaim, { days: 9, lastClaim: '2026-12-09' });
  const tenth = attendanceStep(ninth.afterClaim, '2026-12-10');
  assert.equal(tenth.reward, 50);
});

test('attendance is already claimed on same day and resets after a missed day', () => {
  assert.equal(attendanceStep({ days: 9, lastClaim: '2026-12-09' }, '2026-12-09').already, true);
  const reset = attendanceStep({ days: 9, lastClaim: '2026-12-09' }, '2026-12-11');
  assert.equal(reset.streak, 0);
  assert.equal(reset.reward, 25);
  assert.equal(reset.afterClaim.days, 1);
});
