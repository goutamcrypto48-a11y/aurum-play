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
