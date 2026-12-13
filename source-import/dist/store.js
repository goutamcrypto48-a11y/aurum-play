export const STORAGE_KEY='aurum-play.v1';
export const createInitialState=()=>({version:1,balance:10000,profile:{name:'Player One',id:'AP100001',avatar:'orbit'},previewSession:{active:false,startedAt:null},rooms:[],history:[],bonus:0,attendance:{days:0,lastClaim:null},giftCodes:[],favorites:[],preferences:{sound:false,language:'en',reducedMotion:false},referralCode:'AURUM1001'});
const finite=(n,fallback=0)=>typeof n==='number'&&Number.isFinite(n)&&n>=0?Math.min(n,1e9):fallback;
export function sanitizeState(raw){
 const base=createInitialState();if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.version!==1)return base;
 const result={...base};
 result.balance=Math.round(finite(raw.balance,10000)*100)/100;
 result.bonus=finite(raw.bonus);
 result.profile={...base.profile,...(raw.profile||{})};
 result.profile.name=typeof result.profile.name==='string'?result.profile.name.slice(0,32):base.profile.name;
 result.profile.id=base.profile.id;
 result.previewSession={active:raw.previewSession?.active===true,startedAt:typeof raw.previewSession?.startedAt==='string'&&Number.isFinite(Date.parse(raw.previewSession.startedAt))?raw.previewSession.startedAt:null};
 const roomGames=new Set(['wingo','k3','fived','trx','motorace']),roomCodes=new Set(),roomIds=new Set();
 result.rooms=Array.isArray(raw.rooms)?raw.rooms.filter(r=>{
  if(!r||typeof r!=='object'||Array.isArray(r)||typeof r.id!=='string'||!r.id||r.id.length>100||typeof r.code!=='string'||!/^[A-Z2-9]{6}$/.test(r.code)||!roomGames.has(r.gameId)||!['active','closed'].includes(r.status)||typeof r.createdAt!=='string'||!Number.isFinite(Date.parse(r.createdAt))||roomCodes.has(r.code)||roomIds.has(r.id))return false;
  roomCodes.add(r.code);roomIds.add(r.id);return true;
 }).map(r=>({id:r.id,code:r.code,name:typeof r.name==='string'&&r.name.trim()?r.name.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,40):'Practice room',gameId:r.gameId,createdAt:new Date(r.createdAt).toISOString(),updatedAt:typeof r.updatedAt==='string'&&Number.isFinite(Date.parse(r.updatedAt))?new Date(r.updatedAt).toISOString():new Date(r.createdAt).toISOString(),status:r.status})).sort((a,b)=>Number(a.status==='closed')-Number(b.status==='closed')).slice(0,20):[];
 result.preferences={...base.preferences,...(raw.preferences||{})};
 result.preferences.sound=raw.preferences?.sound===true;
 result.preferences.reducedMotion=raw.preferences?.reducedMotion===true;
 result.preferences.language=raw.preferences?.language==='hi'?'hi':'en';
 result.history=Array.isArray(raw.history)?raw.history.filter(r=>r&&typeof r==='object'&&typeof r.id==='string'&&typeof r.game==='string').slice(0,250):[];
 result.favorites=Array.isArray(raw.favorites)?raw.favorites.filter(v=>typeof v==='string').slice(0,50):[];
 result.giftCodes=Array.isArray(raw.giftCodes)?raw.giftCodes.filter(v=>typeof v==='string').slice(0,50):[];
 result.attendance={...base.attendance,...(raw.attendance||{})};
 result.attendance.days=Math.min(365000,Math.floor(finite(result.attendance.days)));
 result.attendance.lastClaim=typeof result.attendance.lastClaim==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(result.attendance.lastClaim)?result.attendance.lastClaim:null;
 result.bonusLedger=Array.isArray(raw.bonusLedger)?raw.bonusLedger.filter(r=>r&&typeof r==='object'&&typeof r.id==='string'&&typeof r.at==='string').slice(0,400):[];
 result.rewardTasks=Array.isArray(raw.rewardTasks)?raw.rewardTasks.filter(r=>typeof r==='string').slice(-400):[];
 result.rewardWheel=raw.rewardWheel&&typeof raw.rewardWheel==='object'&&!Array.isArray(raw.rewardWheel)?{lastClaim:typeof raw.rewardWheel.lastClaim==='string'?raw.rewardWheel.lastClaim:null,lastReward:finite(raw.rewardWheel.lastReward),total:finite(raw.rewardWheel.total)}:{lastClaim:null,lastReward:0,total:0};
 result.practiceRebate=raw.practiceRebate&&typeof raw.practiceRebate==='object'&&!Array.isArray(raw.practiceRebate)?{day:typeof raw.practiceRebate.day==='string'?raw.practiceRebate.day:null,claimed:finite(raw.practiceRebate.claimed)}:{day:null,claimed:0};
 result.referralCode=base.referralCode;
 return result;
}
// Local-only portable backup. This is not identity verification or a paid wallet export.
export const BACKUP_FORMAT='aurum-play-local-backup';
export function createLocalBackup(snapshot, now=new Date().toISOString()){
 const safe=sanitizeState(snapshot);
 if(safe.history.some(entry=>entry.status==='pending')) throw new Error('Finish or cancel the active round before exporting a backup.');
 const fields=['version','balance','profile','rooms','history','bonus','attendance','giftCodes','favorites','preferences','referralCode','bonusLedger','rewardTasks','rewardWheel','practiceRebate'];
 const saved=Object.fromEntries(fields.map(key=>[key,safe[key]]));
 // A preview-session flag is intentionally not exported: an import never logs someone in.
 return {format:BACKUP_FORMAT,schemaVersion:1,mode:'free-practice',exportedAt:now,state:saved};
}
export function parseLocalBackup(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>2_000_000) throw new Error('Choose a backup JSON file smaller than 2 MB.');
 let data;
 try{data=JSON.parse(text);}catch{throw new Error('This is not a valid JSON backup file.');}
 if(!data||Array.isArray(data)||data.format!==BACKUP_FORMAT||data.schemaVersion!==1||data.mode!=='free-practice'||!data.state||Array.isArray(data.state)||data.state.version!==1) throw new Error('This file is not a compatible Aurum Play backup.');
 const raw=data.state;
 if(typeof raw.balance!=='number'||!Number.isFinite(raw.balance)||raw.balance<0||raw.balance>1_000_000) throw new Error('Backup contains an invalid practice balance.');
 if(!Array.isArray(raw.history)||raw.history.length>250||raw.history.some(entry=>!entry||typeof entry!=='object'||!['won','lost','cancelled','wallet','reward'].includes(entry.status)||typeof entry.id!=='string')) throw new Error('Backup history is invalid or contains an unfinished round.');
 if(!Array.isArray(raw.rooms)||raw.rooms.length>20||!Array.isArray(raw.favorites)||!Array.isArray(raw.giftCodes)) throw new Error('Backup records are not valid.');
 const safe=sanitizeState(raw);
 // Never carry a preview session across a file transfer.
 safe.previewSession={active:false,startedAt:null};
 return safe;
}
let state=createInitialState();
let persistent=true;
try{const saved=typeof localStorage!=='undefined'?localStorage.getItem(STORAGE_KEY):null;if(saved)state=sanitizeState(JSON.parse(saved));}catch{persistent=false;}
const listeners=new Set();
export function getState(){return structuredClone(state);}
export function updateState(updater){
 const previous=state;const next=typeof updater==='function'?updater(structuredClone(state)):updater;
 state=sanitizeState({...state,...next,version:1});
 try{if(typeof localStorage!=='undefined')localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch{persistent=false;}
 for(const listener of listeners)listener(getState(),structuredClone(previous));
 return getState();
}
export function subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);}
export function isPersistent(){return persistent;}
if(typeof window!=='undefined')window.addEventListener('storage',event=>{
 if(event.key!==STORAGE_KEY)return;
 try{const previous=state;state=sanitizeState(JSON.parse(event.newValue));for(const listener of listeners)listener(getState(),previous);}catch{/* ignore corrupt external storage */}
});
