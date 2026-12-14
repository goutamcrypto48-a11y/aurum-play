// Read-only local triage. Never interpret a file or a typed reference as authorization.
const header = 'order_id,utr,amount_inr,direction,status,at';
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const validUtr = s => /^\d{12}$/.test(s) && s !== '000000000000';
export function compareStatement(file, orders, now = Date.now()) {
  if (typeof file !== 'string' || file.length > 524288) throw Error('File too large');
  const lines = file.replace(/^\uFEFF/, '').replace(/\r?\n$/, '').split(/\r?\n/);
  if (lines.shift() !== header || !lines.length || lines.length > 2000)
    throw Error('Use the six required columns and 1 to 2,000 records.');
  const byOrder = new Map(), refs = new Set(), duplicates = new Set();
  for (const [index,line] of lines.entries()) {
    const [id,utr,inr,direction,status,at,...extra]=line.split(',');
    if (!uuid.test(id) || !validUtr(utr) || !/^(0|[1-9]\d{0,6})\.\d\d$/.test(inr) ||
        !['CR','DR'].includes(direction) || !['POSTED','PENDING','REVERSED','FAILED'].includes(status) ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(at) ||
        !Number.isFinite(Date.parse(at)) || new Date(at).toISOString()!==at || extra.length)
      throw Error('Invalid statement row '+(index+2)+'. Check the format.');
    if (refs.has(utr)) duplicates.add(utr);
    refs.add(utr);
    if (!byOrder.has(id)) byOrder.set(id,[]);
    byOrder.get(id).push({utr,direction,status,at:Date.parse(at),paise:Number(inr.replace('.',''))});
  }
  const results = orders.map(order => {
    const rows = byOrder.get(order.id) || [];
    const [row]=rows;
    let reason;
    if (!rows.length) reason='Missing from statement';
    else if (rows.some(r=>duplicates.has(r.utr))) reason='Repeated UTR in file';
    else if (rows.some(r=>r.direction==='DR'||r.status==='REVERSED')) reason='Debit or reversal';
    else if (rows.length!==1) reason='Multiple statement rows';
    else if (row.status!=='POSTED') reason='Not settled';
    else if (row.paise!==order.paise) reason='Amount mismatch';
    else if (!(row.at>=Date.parse(order.at) && row.at<=now)) reason='Time mismatch';
    else if (order.state!=='pending') reason='Order already processed';
    else reason='Possible match · independent review required';
    return {id:order.id, reason};
  });
  return {results, outside:lines.length-orders.reduce((n,o)=>n+(byOrder.get(o.id)?.length||0),0)};
}
export function statementPanel(root,orders) {
  const area=document.createElement('details');
  area.className='panel statement';
  area.innerHTML='<summary>Compare receiver statement</summary>'+
    '<p>Compare the orders on this page with your own bank export. Files stay on this device. This cannot approve payments or issue coins.</p>'+
    '<p>Use only records carrying the original order ID. Never fill in a missing ID based on the amount. Use a normalized CSV without names, addresses or account numbers.</p>'+
    '<code>'+header+'</code><p>Use a 12-digit reference, two decimal places, CR or DR, POSTED, PENDING, REVERSED or FAILED, and a UTC timestamp with milliseconds ending in Z.</p>'+
    '<label>Statement CSV<input type="file" accept=".csv,text/csv"></label><div role="status"></div>';
  root.prepend(area);
  const input=area.querySelector('input'), out=area.querySelector('[role=status]');
  let generation=0;
  area.ontoggle=()=>{if(!area.open){generation++;input.value='';out.replaceChildren();}};
  input.onchange=async()=>{
    const file=input.files[0], ticket=++generation;
    input.value='';out.replaceChildren();
    if (!file) return;
    if (file.size>524288) {out.textContent='Maximum file size is 512 KiB.';return;}
    let data;
    try{data=await file.text();}catch{if(ticket===generation)out.textContent='Unable to read file.';return;}
    if(ticket!==generation || !area.isConnected || !area.open)return;
    try{
      const {results,outside}=compareStatement(data,orders);
      out.textContent=outside+' file rows outside this page. Duplicate checks cover this file only.';
      for(const {id,reason} of results){
        const row=document.createElement('p');row.textContent=id+' · '+reason;out.append(row);
      }
    }catch(err){out.textContent=err.message;}
  };
}
