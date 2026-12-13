// Supabase Realtime v1. An authenticated RPC remains the only source of game state.
export function subscribe({origin,publishableKey,userId,token,expiresAt},refresh,status){
 const topic='realtime:practice-'+userId;
 const url=origin.replace('https:','wss:')+'/realtime/v1/websocket?apikey='+encodeURIComponent(publishableKey)+'&vsn=1.0.0';
 let stopped=false,socket,retry,heartbeat,timeout,attempt=0,sequence=1,pending=null;
 function clear(){clearTimeout(timeout);clearInterval(heartbeat);clearTimeout(retry);pending=null;}
 function reconnect(){
  clear();status(false);
  if(stopped||Date.now()>=expiresAt)return;
  retry=setTimeout(connect,Math.min(30000,1000*2**attempt++)+Math.random()*500);
 }
 function connect(){
  if(stopped||Date.now()>=expiresAt)return;
  status(false);
  let ws;
  try{ws=socket=new WebSocket(url);}catch{return reconnect();}
  const send=(topic,event,payload,ref,join_ref=null)=>ws.send(JSON.stringify({topic,event,payload,ref,join_ref}));
  timeout=setTimeout(()=>ws.close(),12000);
  ws.onopen=()=>{
   if(stopped||ws!==socket)return;
   send(topic,'phx_join',{access_token:token,config:{
    broadcast:{ack:false,self:false},presence:{enabled:false},private:false,
    postgres_changes:[{event:'*',schema:'public',table:'practice_signals',filter:'owner_id=eq.'+userId}]
   }},'1','1');
   heartbeat=setInterval(()=>{
    if(pending||ws.readyState!==1||Date.now()>=expiresAt)return ws.close();
    pending=String(++sequence);send('phoenix','heartbeat',{},pending);
   },25000);
  };
  ws.onmessage=e=>{
   if(stopped||ws!==socket)return;
   let msg;try{msg=JSON.parse(e.data);}catch{return;}
   if(msg?.topic==='phoenix'&&msg.event==='phx_reply'&&msg.ref===pending){pending=null;return;}
   if(msg?.topic!==topic)return;
   const {event,payload}=msg;
   if(['phx_error','phx_close'].includes(event)||payload?.status==='error')return ws.close();
   if(event==='system'&&payload?.extension==='postgres_changes'&&payload.status==='ok'){
    clearTimeout(timeout);attempt=0;status(true);refresh();
   }
   if(event==='postgres_changes'&&payload?.data?.record?.owner_id===userId)refresh();
  };
  ws.onclose=()=>{
   if(stopped||ws!==socket)return;
   reconnect();
  };
 }
 connect();
 return ()=>{stopped=true;clear();socket?.close();status(false);};
}
