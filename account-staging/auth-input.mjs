// Keep static and loopback builds on the same strict email callback contract.
export function readEmailCallback(search='',hash='',staff=false){
  if(!search&&!hash)return {code:null,invalid:false};
  const match=!staff&&!hash&&/^\?code=([A-Za-z0-9_.-]{16,512})$/.exec(search);
  return match?{code:match[1],invalid:false}:{code:null,invalid:true};
}
export function hasSignupConsent(value){return value==='yes';}
export function matchingPassword(password,again){
  if(typeof password!=='string'||password!==again)throw new Error('The two passwords do not match.');
  return password;
}

 
// Only internal, catalog-backed destinations may resume after sign-in.
const guestSections=new Set(['Home','Games','Friends','Wallet','Compound','Settings','Activity']);
const accountGames=new Set(['wingo','fived','k3','trx','motorace','sum','tictactoe']);
export function guestDestination(target,catalog=[]){
  if(guestSections.has(target))return {section:target};
  const id=typeof target==='string'?/^game:([a-z0-9-]+)$/.exec(target)?.[1]:null;
  if(!id||!catalog.some(g=>g.id===id))return null;
  if(id==='tictactoe')return {section:'Friends'};
  return accountGames.has(id)?{section:'Games',game:id}:{section:'Games',arcade:id};
}

// Keep search local and share the same selection policy across guest and member libraries.
export function catalogQuery(catalog,category='All',query='',arcadeOnly=false){
  const needle=typeof query==='string'?query.trim().slice(0,80).toLowerCase():'';
  return catalog.filter(g=>(!arcadeOnly||g.number>7)&&(category==='All'||g.cat===category)&&[g.name,g.cat,g.desc||''].join(' ').toLowerCase().includes(needle));
}
export function lobbyTarget(hash,search='',staff=false){
  if(staff||search)return null;
  if(hash==='#wallet')return 'Wallet';
  const id=typeof hash==='string'?/^#play=([a-z0-9-]{1,60})$/.exec(hash)?.[1]:null;
  return id?'game:'+id:null;
}
