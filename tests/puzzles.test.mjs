import test from 'node:test';
import assert from 'node:assert/strict';
import {move,solved} from '../account-staging/puzzles.mjs';
import paths from '../qa/club-paths.json' with { type:'json' };
import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('../supabase/migrations/20261214094629_cloud_puzzle_club.sql',import.meta.url),'utf8');
for(const [game,level,path] of paths)test('puzzle controls match the server layout for '+game+' '+level,()=>{
 const row=sql.split('\n').find(s=>s.startsWith("('"+game+"',"+level+","));
 const parts=row.split("'");
 const l={game,level,width:Number(parts[2].split(',')[2]),clues:JSON.parse(parts[7])};
 let b=parts[3];assert.equal(move(l,b,-1),null);assert.equal(move(l,b,b.length),null);
 for(const j of path){assert.ok(!solved(l,b));b=move(l,b,j);assert.ok(b);}
 assert.ok(solved(l,b));
});
