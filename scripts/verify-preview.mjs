import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const original=await readFile(new URL('../dist/index.html',import.meta.url));
const rebuilt=await readFile(new URL('../source-import/output/Aurum-Play-V3-White-Preview.html',import.meta.url));
assert.ok(original.equals(rebuilt),'Editable customer rebuild does not match checked-in standalone preview. Review and regenerate the preview intentionally.');
const hash=createHash('sha1').update('blob '+original.length+'\0').update(original).digest('hex');
console.log('PASS: standalone preview rebuild matches exactly, Git blob '+hash);
