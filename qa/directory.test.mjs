import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, identities } from './db.mjs';

test('only MFA administrators can manage provisioned staff and all changes are versioned and audited', async () => {
  const { db, as, hub } = await setup();
  try {
    const access = async (
      name,
      act = 'read',
      p = {},
      key = crypto.randomUUID(),
      claims = {},
    ) =>
      (
        await as(
          name,
          'select public.staff_access($1,$2,$3) r',
          [act, key, JSON.stringify(p)],
          claims,
        )
      )[0].r;
    for (const name of ['moderator', 'support', 'finance', 'alice', 'eve'])
      await assert.rejects(access(name), /Administrator MFA/);
    await assert.rejects(
      access('super', 'read', {}, crypto.randomUUID(), { aal: 'aal1' }),
      /MFA/,
    );
    assert.equal((await access('super')).members.length, 4);
    const target = identities.support.id,
      cmd = {
        target,
        previous: 'support',
        role: 'moderator',
        revision: 0,
        reason: 'Cover support shift',
      };
    for (const bad of [
      { role: 'super' },
      { previous: 'super' },
      { target: identities.super.id },
      { target: identities.alice.id },
      { reason: ' ' },
      { extra: true },
      { revision: -1 },
      { role: 'finance', previous: 'finance' },
    ])
      await assert.rejects(access('super', 'assign', { ...cmd, ...bad }));
    const key = crypto.randomUUID();
    const first = await access('super', 'assign', cmd, key);
    assert.equal(first.members.find((x) => x.id === target).revision, 1);
    assert.equal(
      (await hub('support', 'read', {}, crypto.randomUUID(), true)).role,
      'moderator',
    );
    assert.deepEqual(await access('super', 'assign', cmd, key), first);
    await assert.rejects(
      access('super', 'assign', { ...cmd, role: 'finance' }, key),
      /conflict/,
    );
    await assert.rejects(
      access('super', 'assign', { ...cmd, role: 'finance' }),
      /changed/,
    );
    await access('super', 'assign', {
      ...cmd,
      previous: 'moderator',
      role: 'support',
      revision: 1,
    });
    await assert.rejects(access('super', 'assign', cmd), /changed/);
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from aurum.operations where action='staff_role_change'",
        )
      ).rows[0].n,
      2,
    );
    assert.equal(
      (
        await db.query(
          "select has_function_privilege('anon','public.staff_access(text,uuid,jsonb)','execute') allowed",
        )
      ).rows[0].allowed,
      false,
    );
  } finally {
    await db.close();
  }
});
