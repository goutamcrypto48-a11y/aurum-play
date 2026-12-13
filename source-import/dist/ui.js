export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const format=n=>Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const icons={
 friends:'<circle cx="9" cy="8" r="3"/><path d="M2 21v-2a7 7 0 0 1 14 0v2m0-16a3 3 0 0 1 0 6m3 10v-2a6 6 0 0 0-3-5"/>',
 plus:'<path d="M12 4v16M4 12h16"/>',
 layers:'<path d="m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
 logOut:'<path d="M9 3H4v18h5m5-14 5 5-5 5m-5-5h12"/>',
 arrowRight:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 8v2"/>',
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
 activity:'<rect x="4" y="5" width="16" height="16" rx="4"/><path d="M8 3v4m8-4v4M8 13l3 3 5-6"/>',
 gift:'<rect x="3" y="9" width="18" height="4" rx="1"/><path d="M5 13v8h14v-8M12 9v12"/><path d="M12 9H8a3 3 0 1 1 3-3Zm0 0h4a3 3 0 1 0-3-3Z"/>',
 promotion:'<path d="m8 3 1 4h6l1-4M9 7C4 12 2 21 12 21s8-9 3-14"/><path d="M15 11H11a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9m3-9v10"/>',
 account:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 back:'<path d="m15 5-7 7 7 7"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',chevron:'<path d="m9 5 7 7-7 7"/>',
 volume:'<path d="m11 4-6 5H2v6h3l6 5Zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3h.01"/>',
 wallet:'<path d="M20 7H5a2 2 0 0 1 0-4h13v4M4 7v13h17V7Z"/><path d="M21 11h-6v5h6m-3-2.5h.01"/>',
 history:'<path d="M3 10a9 9 0 1 1 1 7M3 4v6h6m3-3v6l4 2"/>',
 settings:'<path d="m9 3-1 3-3 1-2 5 2 5 3 1 1 3h6l1-3 3-1 2-5-2-5-3-1-1-3Z"/><circle cx="12" cy="12" r="3"/>',
 check:'<path d="m5 12 4 4L19 6"/>',copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
 trophy:'<path d="M8 3h8v7a4 4 0 0 1-8 0Zm0 2H3v3a5 5 0 0 0 5 5m8-8h5v3a5 5 0 0 1-5 5M12 14v6m-5 1h10"/>',
 star:'<path d="m12 2 3 6.5 7 1-5 5 1.2 7-6.2-3.3L5.8 22 7 14.5l-5-5 7-1Z"/>',
 refresh:'<path d="M20 8a8 8 0 0 0-14-3L3 8m0-5v5h5m-4 8a8 8 0 0 0 14 3l3-3m0 5v-5h-5"/>',
 arrowUp:'<path d="M12 20V4m-6 6 6-6 6 6"/>',arrowDown:'<path d="M12 4v16m-6-6 6 6 6-6"/>',
 globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
 headphones:'<path d="M3 14v-2a9 9 0 0 1 18 0v2M3 13h4v8H3Zm14 0h4v8h-4Z"/>',
 play:'<path d="m8 4 12 8-12 8Z"/>',pause:'<path d="M8 4v16m8-16v16"/>',
 shield:'<path d="m12 2 9 4v6c0 6-9 10-9 10S3 18 3 12V6Z"/><path d="m8 12 3 3 5-6"/>',
 sparkles:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
 ball:'<circle cx="12" cy="12" r="9"/><path d="m12 7 5 4-2 6H9l-2-6Zm0-4v4m9 5-4-1m1 8-3-2m-9 2 3-2m-6-5 4-1"/>',
 diamond:'<path d="m12 2 9 10-9 10L3 12Z"/>',
 cards:'<rect x="8" y="4" width="13" height="17" rx="2"/><path d="M8 17H3V2h13v2m-1 5 3 4-3 4-3-4Z"/>',
 fish:'<path d="M3 5v14l5-4c5 5 11 2 14-3-3-5-9-8-14-3ZM17 10h.01"/>',
 bell:'<path d="M5 17V9a7 7 0 0 1 14 0v8l2 2H3Zm5 4h4"/>',
 heart:'<path d="M12 21 3 12a6 6 0 0 1 9-8 6 6 0 0 1 9 8Z"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>'
};
export function icon(name,size=20){return `<svg width="${Number(size)||20}" height="${Number(size)||20}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.sparkles}</svg>`;}
let toastTimer;
let activeModalClose=null;
export function closeActiveModal(){activeModalClose?.();}
export function toast(message){const region=document.querySelector('#toast-region');clearTimeout(toastTimer);region.textContent=message;region.classList.add('visible');toastTimer=setTimeout(()=>region.classList.remove('visible'),3600);}
export function openModal({title,html='',actions=[],onMount}){
 closeActiveModal();
 const root=document.querySelector('#modal-root');const lastFocus=document.activeElement;
 root.innerHTML=`<div class="modal-backdrop"><section class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1"><div class="modal-heading"><h2 id="modal-title">${esc(title)}</h2><button class="icon-button modal-close" aria-label="Close dialog">${icon('close')}</button></div><div class="modal-content">${html}</div>${actions.length?'<div class="modal-actions"></div>':''}</section></div>`;
 const dialog=root.querySelector('[role=dialog]');const shell=document.querySelector('#app');shell.inert=true;
 let closed=false;let mountedCleanup;
 function close(){if(closed)return;closed=true;document.removeEventListener('keydown',trap);mountedCleanup?.();shell.inert=false;root.innerHTML='';if(activeModalClose===close)activeModalClose=null;if(lastFocus?.isConnected)lastFocus.focus();}
 function trap(event){if(event.key==='Escape'){event.preventDefault();close();return;}if(event.key==='Tab'){const focusable=[...dialog.querySelectorAll('button:not([disabled]),input:not([disabled]),select,a[href],textarea,[tabindex="0"]')].filter(el=>el.offsetParent!==null);const first=focusable[0],last=focusable.at(-1);if(!first){event.preventDefault();return;}if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog)){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}}
 root.querySelector('.modal-close').addEventListener('click',close);
 root.querySelector('.modal-backdrop').addEventListener('click',e=>{if(e.target===e.currentTarget)close();});
 actions.forEach(action=>{const button=document.createElement('button');button.className=`button ${action.primary?'primary':''}`;button.textContent=action.label;button.addEventListener('click',()=>action.onClick?action.onClick(close):close());root.querySelector('.modal-actions').append(button);});
 activeModalClose=close;document.addEventListener('keydown',trap);mountedCleanup=onMount?.(dialog,close);(dialog.querySelector('input:not([disabled]),textarea:not([disabled]),select:not([disabled])')||dialog.querySelector('button')||dialog).focus();return close;
}
