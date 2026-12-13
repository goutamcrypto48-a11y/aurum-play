import test from 'node:test';
import assert from 'node:assert/strict';
import {routes} from '../account-staging/routes.mjs';
import {gallery,play} from '../account-staging/practice.mjs';
const art=['hero','wingo','k3','fived','trx','motorace','rewards','sum','tictactoe'];
test('studio artwork is explicitly allowlisted for the player build only',()=>{
 const player=routes(false),staff=routes(true);
 for(const name of art){const url='/assets/'+name+'.webp';assert.equal(player.get(url)?.[1],'image/webp');assert.equal(staff.has(url),false);}
});
test('all seven game tiles use native labels and studio images',()=>{
 const markup=gallery();
 for(const name of ['wingo','k3','fived','trx','motorace','sum','tictactoe'])assert.ok(markup.includes('/assets/'+name+'.webp'));
 assert.match(play({games:[]},'sum'),/\/assets\/sum\.webp/);
});
