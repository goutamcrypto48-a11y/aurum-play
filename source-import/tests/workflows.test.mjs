import test from 'node:test';
import assert from 'node:assert/strict';
import { workflowDisplayName, workflowReturnRoute, workflowRoomRecords, workflowCreateRoom, workflowFindRoom } from '../dist/workflows.js';
import { createInitialState, sanitizeState } from '../dist/store.js';

const workflowTestGames = [{ id: 'wingo', durations: [30, 60, 180, 300] }, { id: 'k3', durations: [60, 180, 300, 600] }];
const workflowTestIds = workflowTestGames.map(item => item.id);
const workflowTestClock = '2026-12-10T10:00:00.000Z';
const workflowTestBytes = () => new Uint8Array([0, 1, 2, 3, 4, 5]);

test('preview identity rejects blank/oversized names and normalizes display whitespace', () => {
  assert.throws(() => workflowDisplayName(' \n '), /between 2 and 32/);
  assert.throws(() => workflowDisplayName('A'.repeat(33)), /between 2 and 32/);
  assert.equal(workflowDisplayName('  Tushar   Haldkar  '), 'Tushar Haldkar');
  assert.equal(workflowDisplayName('TU\u0000SHAR'), 'TUSHAR');
});

test('auth return routes cannot redirect outside the app or inject unsupported game durations', () => {
  assert.deepEqual(workflowReturnRoute({ next: 'https://example.test' }, workflowTestGames), { name: 'home', params: {} });
  assert.deepEqual(workflowReturnRoute({ next: 'game', id: 'missing', duration: 60 }, workflowTestGames), { name: 'home', params: {} });
  assert.deepEqual(workflowReturnRoute({ next: 'game', id: 'k3', duration: '999999', url: 'https://example.test' }, workflowTestGames), { name: 'game', params: { id: 'k3', duration: 60 } });
  assert.deepEqual(workflowReturnRoute({ next: 'game', id: 'wingo', duration: '180' }, workflowTestGames), { name: 'game', params: { id: 'wingo', duration: 180 } });
});

test('room continuation preserves only a known action and valid code', () => {
  assert.deepEqual(workflowReturnRoute({ next: 'match-rooms', action: 'join', code: ' abcdef ', password: 'not retained' }, workflowTestGames), { name: 'match-rooms', params: { action: 'join', code: 'ABCDEF' } });
  assert.deepEqual(workflowReturnRoute({ next: 'match-rooms', action: 'execute', code: '<script>' }, workflowTestGames), { name: 'match-rooms', params: {} });
  assert.deepEqual(workflowReturnRoute({ next: 'wallet', code: 'ABCDEF' }, workflowTestGames), { name: 'wallet', params: {} });
});

test('room creation stores a local room only and does not mutate existing state or credit balances', () => {
  const existing = [];
  const room = workflowCreateRoom(existing, { name: '  Evening   club ', gameId: 'wingo' }, workflowTestIds, { now: workflowTestClock, randomBytes: workflowTestBytes });
  assert.equal(room.name, 'Evening club');
  assert.equal(room.code, 'ABCDEF');
  assert.equal(room.status, 'active');
  assert.equal(room.createdAt, workflowTestClock);
  assert.deepEqual(existing, []);
  assert.deepEqual(Object.keys(room).sort(), ['code', 'createdAt', 'gameId', 'id', 'name', 'status', 'updatedAt']);
  assert.throws(() => workflowCreateRoom([], { name: 'Valid room', gameId: 'unavailable' }, workflowTestIds), /available games/);
  assert.throws(() => workflowCreateRoom([], { name: ' ', gameId: 'wingo' }, workflowTestIds), /room name/);
});

test('repeated room codes retry instead of silently replacing an existing room', () => {
  const first = workflowCreateRoom([], { name: 'First', gameId: 'wingo' }, workflowTestIds, { now: workflowTestClock, randomBytes: workflowTestBytes });
  let calls = 0;
  const second = workflowCreateRoom([first], { name: 'Second', gameId: 'k3' }, workflowTestIds, { now: workflowTestClock, randomBytes: () => { calls += 1; return calls === 1 ? workflowTestBytes() : new Uint8Array([6, 7, 8, 9, 10, 11]); } });
  assert.notEqual(second.code, first.code);
  assert.equal(calls, 2);
  assert.throws(() => workflowCreateRoom([first], { name: 'Third', gameId: 'k3' }, workflowTestIds, { now: workflowTestClock, randomBytes: workflowTestBytes }), /could not be created/);
});

test('room lookup opens only active records held in this browser, allowing human code formatting', () => {
  const room = workflowCreateRoom([], { name: 'Evening club', gameId: 'wingo' }, workflowTestIds, { now: workflowTestClock, randomBytes: workflowTestBytes });
  assert.equal(workflowFindRoom([room], 'abc-def', workflowTestIds)?.id, room.id);
  assert.equal(workflowFindRoom([room], 'ZZZZZZ', workflowTestIds), null);
  assert.equal(workflowFindRoom([{ ...room, status: 'closed' }], 'ABCDEF', workflowTestIds), null);
  assert.equal(workflowFindRoom([room], 'ABCDEF<script>', workflowTestIds), null);
});

test('corrupt, duplicate and unsupported rooms are discarded without carrying unrelated fields', () => {
  const room = workflowCreateRoom([], { name: 'Evening club', gameId: 'wingo' }, workflowTestIds, { now: workflowTestClock, randomBytes: workflowTestBytes });
  const safe = workflowRoomRecords([null, { ...room, createdAt: 'not-a-date' }, { ...room, gameId: 'missing' }, { ...room, password: 'do not retain', balance: 999 }, room], workflowTestIds);
  assert.equal(safe.length, 1);
  assert.deepEqual(safe[0], room);
  assert.equal('password' in safe[0], false);
  assert.equal('balance' in safe[0], false);
});

test('creating at the room cap trims closed history, retains every active room and rejects a 21st active room', () => {
  let rooms = [];
  for (let i = 0; i < 20; i += 1) {
    const room = workflowCreateRoom(rooms, { name: 'Room ' + (i + 1), gameId: 'wingo' }, workflowTestIds, {
      now: new Date(Date.parse(workflowTestClock) + i * 1000).toISOString(),
      randomBytes: () => new Uint8Array([i, 1, 2, 3, 4, 5])
    });
    rooms = workflowRoomRecords([room, ...rooms], workflowTestIds);
  }
  const oldestActiveId = rooms.at(-1).id;
  const newestId = rooms[0].id;
  rooms = rooms.map(room => room.id === newestId ? { ...room, status: 'closed' } : room);
  const existingActiveIds = rooms.filter(room => room.status === 'active').map(room => room.id);
  assert.equal(rooms.length, 20);
  assert.equal(existingActiveIds.length, 19);
  assert.equal(rooms[0].status, 'closed');

  const newRoom = workflowCreateRoom(rooms, { name: 'Replacement room', gameId: 'k3' }, workflowTestIds, {
    now: '2026-12-10T11:00:00.000Z',
    randomBytes: () => new Uint8Array([25, 1, 2, 3, 4, 5])
  });
  const updatedRooms = workflowRoomRecords([newRoom, ...rooms], workflowTestIds);
  const persisted = sanitizeState({ ...createInitialState(), rooms: updatedRooms });
  assert.equal(persisted.rooms.length, 20);
  assert.equal(persisted.rooms.filter(room => room.status === 'active').length, 20);
  assert.equal(persisted.rooms[0].id, newRoom.id);
  assert.equal(persisted.rooms.some(room => room.id === oldestActiveId), true);
  for (const id of existingActiveIds) assert.equal(persisted.rooms.some(room => room.id === id), true);
  assert.equal(persisted.rooms.some(room => room.id === newestId), false);
  assert.equal(rooms[0].status, 'closed', 'normalization must not mutate the source array');
  assert.throws(() => workflowCreateRoom(persisted.rooms, { name: 'Over the cap', gameId: 'k3' }, workflowTestIds), /20 active rooms/);
});
