import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import paths from '../qa/trail-paths.json' with {type:'json'};
import {move,solved} from '../account-staging/puzzles.mjs';
const dir=new URL('../supabase/migrations/',import.meta.url);
const sql=readFileSync(new URL(readdirSync(dir).find(f=>f.endsWith('_expand_puzzle_trail.sql')),dir),'utf8');
for(const [game,level,steps] of paths)test('account trail controls and goal '+game+' '+level,()=>{
 const parts=sql.split('\n').find(line=>line.startsWith("('"+game+"',"+level+",")).split("'");
 const l={game,level,width:+parts[2].split(',')[2],clues:JSON.parse(parts[7])};
 let b=parts[3];
 for(const step of steps){assert.equal(solved(l,b),false);b=move(l,b,step);assert.ok(b)}
 assert.equal(b,parts[5]);assert.equal(solved(l,b),true);
});
