import {games,durationLabel} from '/catalog.js';
const search=document.querySelector('#search');
const list=document.querySelector('#catalog-list');
const total=document.querySelector('#catalog-count');
document.querySelector('#game-count').textContent=String(games.length);
document.querySelector('#duration-count').textContent=String(games.reduce((sum,game)=>sum+game.durations.length,0));
function render(){
 const query=search.value.trim().toLowerCase();
 const visible=games.filter(game=>[game.title,game.id,game.label].some(value=>value.toLowerCase().includes(query)));
 list.replaceChildren();
 total.textContent=`${visible.length} of ${games.length} games`;
 for(const game of visible){
  const row=document.createElement('article');row.className='game-row';
  const text=document.createElement('div'),title=document.createElement('h3'),detail=document.createElement('p'),state=document.createElement('span');
  title.textContent=game.title;detail.textContent=game.durations.map(durationLabel).join(' / ');state.textContent='Local practice';
  text.append(title,detail);row.append(text,state);list.append(row);
 }
 if(!visible.length){const empty=document.createElement('p');empty.textContent='No matching games.';list.append(empty);}
}
search.addEventListener('input',render);render();
for(const link of document.querySelectorAll('nav a'))link.addEventListener('click',()=>{
 document.querySelector('nav a[aria-current]')?.removeAttribute('aria-current');link.setAttribute('aria-current','page');
});
