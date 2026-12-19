import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {catalog,lobbyCategory,referenceCategories,referenceSlides,referenceIndex,referenceIcon,referenceMemoryLabel,referenceMemorySymbol,referenceMemoryBack,referenceEmptyArt} from '../account-staging/catalog.mjs';
test('reference category artwork and feature slides point to real non-account catalog games',()=>{
 const categories=referenceCategories(catalog),slides=referenceSlides(catalog);
 assert.equal(categories.length,8);assert.equal(slides.length,3);
 for(const x of [...categories,...slides]){
   const g=catalog.find(g=>g.id===x.id);assert.ok(g.number>7);
   assert.match(x.cover,/^\/art\/[a-z0-9-]+\.(webp|svg)$/);
   if(x.label)assert.equal(x.label,lobbyCategory(g));
 }
 assert.equal(catalog.length,72);
 assert.equal(referenceIndex(0,-1,4),3);assert.equal(referenceIndex(3,1,4),0);assert.equal(referenceIndex(0,1,0),0);
});
test('new memory art has distinct labelled faces, no external requests and no hidden-value fallback',()=>{
 const keys=['SUN','MOON','STAR','LEAF','GEM','WAVE'];
 const labels=keys.map(referenceMemoryLabel),images=keys.map(referenceMemorySymbol);
 assert.equal(new Set(labels).size,6);assert.equal(new Set(images).size,6);
 for(const [i,markup] of images.entries()){
   assert.equal(referenceMemorySymbol(labels[i]),markup);assert.match(markup,/^<span class="memory-art memory-[a-z]+" aria-hidden="true"><\/span>$/);
   assert.doesNotMatch(markup,/<script|href=|onload=|https?:/i);
 }
 assert.equal(referenceMemoryLabel('constructor'),'');assert.equal(referenceMemorySymbol('constructor'),'');assert.equal(referenceMemorySymbol('hidden'),'');
 assert.match(referenceMemoryBack,/class="memory-art memory-back-art"/);
 for(const svg of [referenceEmptyArt,referenceIcon('home'),referenceIcon('grid')])assert.match(svg,/^<svg /);
 assert.equal(referenceIcon('<script>'),'');
});
test('root and standalone arcade mount the reference presentation without a new network endpoint',async()=>{
 const base=new URL('../account-staging/',import.meta.url);
 const get=p=>readFile(new URL(p,base),'utf8');
 const root=await get('index.html'),app=await get('account.mjs'),arcade=await get('arcade/app.mjs'),css=await get('gold.css');
 assert.match(root,/data-reference-ui="true"/);assert.match(app,/presentation\.mountReferenceUI\(document,catalog,\{root:true\}\)/);
 assert.match(arcade,/mountReferenceUI\(document,games\)/);assert.match(css,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(arcade,/shown \? referenceMemorySymbol\(v\) : ''/);
});
