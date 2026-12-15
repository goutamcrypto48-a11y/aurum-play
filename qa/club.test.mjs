import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setup, identities } from './db.mjs';
import paths from './club-paths.json' with { type: 'json' };
let db, as, hub;
const call = async (
  name,
  act = 'read',
  p = {},
  k = crypto.randomUUID(),
  claims = {},
) =>
  (
    await as(
      name,
      'select public.practice_club($1,$2,$3) value',
      [act, k, JSON.stringify(p)],
      claims,
    )
  )[0].value;
const level = (r, game = 'slide', lev = 1) =>
  r.levels.find((x) => x.game === game && x.level === lev);
const first = { game: 'slide', level: 1, revision: 0, steps: [6] };
before(async () => {
  ({ db, as, hub } = await setup());
  for (const n of ['alice', 'bob'])
    await hub(n, 'accept', { version: 'practice-v1' });
});
after(async () => db?.close());
test('isolated club read and accepted identities only, no client scores or reward hooks', async () => {
  await assert.rejects(call('eve'));
  await assert.rejects(call('finance'));
  await assert.rejects(
    call('alice', 'read', {}, null, { session_id: crypto.randomUUID() }),
  );
  await assert.rejects(
    as('alice', 'select * from aurum.club_saves'),
    /permission denied/,
  );
  await assert.rejects(
    as('alice', 'select * from aurum.club_levels'),
    /permission denied/,
  );
  const a = await call('alice');
  assert.equal(a.levels.length, 12);
  for (const x of a.levels) {
    assert.equal(x.best, null);
    assert.equal(x.moves, 0);
    assert.equal(x.goal, undefined);
  }
  for (const p of [
    { owner_id: identities.bob.id },
    { coins: 500 },
    { best: 0 },
    { won: true },
    { level: '1' },
    { revision: -1 },
    { steps: [] },
    { steps: ['6'] },
    { steps: [900] },
    { steps: [null] },
    { steps: [8] },
    { steps: [6, 7, 8, 7] },
    { steps: [6.5] },
    { steps: Array(161).fill(0) },
  ]) {
    await assert.rejects(call('alice', 'save', { ...first, ...p }));
  }
  assert.equal(level(await call('alice')).revision, 0);
});
test('all twelve puzzles can be solved from legal moves and do not touch an account ledger', async () => {
  const before = await hub('alice');
  for (const [game, l, steps] of paths) {
    const p = { game, level: l, revision: 0, steps };
    const k = crypto.randomUUID();
    const solved = level(await call('alice', 'save', p, k), game, l);
    assert.equal(solved.complete, true, game + l);
    assert.equal(solved.best, steps.length);
    assert.equal(solved.rank, 1);
    assert.equal(solved.revision, 1);
    assert.deepEqual(level(await call('alice', 'save', p, k), game, l), solved);
    await assert.rejects(
      call('alice', 'save', { ...p, revision: 1 }),
      /Restart/,
    );
  }
  const after = await hub('alice');
  assert.deepEqual(after.ledger, before.ledger);
  for (const f of ['coins', 'compound', 'promo', 'practice', 'sandbox'])
    assert.equal(before.player[f], after.player[f]);
  assert.equal(level(await call('bob')).moves, 0);
});
test('revision conflicts, restart, replay, ranking and independent resumes', async () => {
  const k = crypto.randomUUID();
  await call('bob', 'save', first, k);
  assert.equal(level(await call('bob')).moves, 1);
  await assert.rejects(call('bob', 'save', first), /Reload latest/);
  await assert.rejects(
    call('bob', 'save', { ...first, steps: [4] }, k),
    /Operation conflict/,
  );
  const slow = { ...first, revision: 1, steps: [7, 6, 7, 8] };
  assert.equal(level(await call('bob', 'save', slow)).rank, 2);
  const reset = level(
    await call('bob', 'reset', { ...first, revision: 2, steps: [] }),
  );
  assert.equal(reset.moves, 0);
  assert.equal(reset.best, 5);
  assert.equal(reset.complete, false);
  assert.equal(level(await call('alice')).best, 3);
});
test('moderator MFA review, two independent reports, maintenance, closure and break', async () => {
  await assert.rejects(call('alice', 'review'));
  await assert.rejects(call('support', 'review'));
  await assert.rejects(
    call('moderator', 'review', {}, crypto.randomUUID(), { aal: 'aal1' }),
  );
  await hub('eve', 'accept', { version: 'practice-v1' });
  const report = async (name) =>
    db.query(
      "insert into aurum.tickets(owner_id,subject_id,message) values($1,$2,'isolated report')",
      [identities[name].id, identities.bob.id],
    );
  await report('alice');
  await report('alice');
  assert.equal((await call('moderator', 'review')).flags.length, 0);
  await report('eve');
  const r = await call('super', 'review');
  assert.equal(r.summary.length, 8);
  assert.equal(r.flags[0].reporters, 2);
  assert.equal(r.flags[0].reports, 3);
  const toggle = (enabled) =>
    as('super', "select public.practice_center('toggle',$1,$2)", [
      crypto.randomUUID(),
      JSON.stringify({ game: 'club_slide', enabled, reason: 'fixture only' }),
    ]);
  await toggle(false);
  await assert.rejects(call('eve', 'save', first), /Game paused/);
  await toggle(true);
  await db.exec('update aurum.rules set maintenance=true');
  await assert.rejects(call('eve', 'save', first), /Play paused/);
  await db.exec('update aurum.rules set maintenance=false');
  await hub('eve', 'exclude');
  await assert.rejects(call('eve', 'save', first), /Play paused/);
  await db.query(
    'update aurum.players set suspended=true,closed_at=now() where id=$1',
    [identities.eve.id],
  );
  await assert.rejects(call('eve'));
});
test('rollback-only hosted puzzle fixture', async () =>
  await db.exec(
    await readFile(
      new URL('../supabase/tests/cloud_puzzles.sql', import.meta.url),
      'utf8',
    ),
  ));

import extra from './trail-paths.json' with { type:'json' };
test('all 12 new levels save mid-round, resume, verify and keep the 12-level client compatible',async()=>{
 const ctx=await setup();
 try {
   for(const name of ['alice','bob'])await ctx.hub(name,'accept',{version:'practice-v1'});
   const step=async(name,act,p={},k=crypto.randomUUID())=>(await ctx.as(name,
     "select public.practice_club($1,$2,$3) r",[act,k,JSON.stringify(p)]))[0].r;
   const read=async(name='alice')=>step(name,'read',{trail:2});
   const before=await ctx.hub('alice');
   assert.equal((await read()).levels.length,24);
   assert.equal((await step('alice','read')).levels.length,12);
   for(const [g,n,steps] of extra){
     const arg={game:g,level:n,revision:0,steps:steps.slice(0,1),trail:2};
     const pending=level(await step('alice','save',arg),g,n);
     assert.equal(pending.complete,false);assert.equal(pending.moves,1);
     assert.deepEqual(level(await read(),g,n),pending);
     assert.equal(level(await read('bob'),g,n).moves,0);
     await assert.rejects(step('alice','save',arg),/Reload/);
     const final={...arg,revision:1,steps:steps.slice(1)},op=crypto.randomUUID();
     const result=level(await step('alice','save',final,op),g,n);
     assert.equal(result.complete,true,g+n);assert.equal(result.best,steps.length);
     assert.deepEqual(level(await step('alice','save',final,op),g,n),result);
   }
   const after=await ctx.hub('alice');
   assert.deepEqual(after.ledger,before.ledger);
   assert.deepEqual(after.player,before.player);
 } finally {await ctx.db.close()}
});
test('trail rejects invalid letter, fixed digit, wrapped word, repeated tile and forged result',async()=>{
 for(const [game,j] of [['sudoku',101],['sudoku',500],['crossword',2700],['word-search',406],['word-search',101],['jigsaw',303],['jigsaw',904],['slide',106]]){
  await assert.rejects(call('bob','save',{game,level:1,revision:0,steps:[j],trail:2}),/Fixed|Invalid|line|Outside|word|Reload/);
 }
 await assert.rejects(call('bob','save',{game:'sudoku',level:1,revision:0,steps:[100],won:true,trail:2}));
 await assert.rejects(call('bob','save',{game:'sudoku',level:1,revision:0,steps:[100]}),/Update client/);
});
