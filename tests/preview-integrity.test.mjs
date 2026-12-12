import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const expected={
  "dist/assets/aurum-mark.svg": "9665c96475bd03d53a0ed1b7b872558a885d3781",
  "dist/assets/fived.webp": "9cc37860ca633b9babe37ebe448e749cf0751ae7",
  "dist/assets/hero.webp": "2b9e7c7d3d81bbf53f949de6055262d21a22e20c",
  "dist/assets/k3.webp": "eff75477b0e07752ec8448e5f20f1291553c0ae0",
  "dist/assets/motorace.webp": "08a7195b02d622af31c427a09c3e20a2632f0238",
  "dist/assets/rewards.webp": "f6d6ec1572c90380689a689ad2c91f711c51579a",
  "dist/assets/trx.webp": "a8b1f4fdac4e29f3ebf52b4df9ea13a140d5ba83",
  "dist/assets/wingo.webp": "56084eb8e038d074cefcc06d4fced29883318e50",
  "dist/index.html": "ff420b83096c6a8abea394b26dfe6d9ebc47bd72"
};
test('standalone preview and all runtime artwork retain original Git checksums',async()=>{for(const [path,sha] of Object.entries(expected)){const b=await readFile(new URL('../'+path,import.meta.url));assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),sha,path);}});
