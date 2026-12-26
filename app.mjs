import {evaluate,validateBook,API,pathFor,SYMBOLS,TTL} from './engine.mjs';
import {plot} from './chart.mjs';
const $=id=>document.getElementById(id);
const replay='samples/20261225T234518Z.json';
const scenarios=[['DEEP','buy','100000'],['SUI','sell','100000'],['NS','buy','20000'],['WAL','buy','3500000']];
const presets={SUI:[5000,50000,100000],DEEP:[5000,50000,100000],WAL:[5000,100000,1500000],NS:[1000,10000,20000]};
const fmt=(x,n=2,min=0)=>x.toLocaleString('en-US',{minimumFractionDigits:min,maximumFractionDigits:n});
const money=x=>fmt(x,Math.abs(x)>0 && Math.abs(x)<.01?7:2,2);
const pct=x=>fmt(x,x<.01?5:2)+'%';
const dec=x=>fmt(x,12);
const stamp=t=>new Date(Number(t)).toISOString().replace('T',' ').slice(0,19)+' UTC';
const choose=(id,key,v)=>$(id).querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset[key]===v)));
const selected=()=>$('market').value;
const raw=()=>$('qty').value.trim();
const limit=()=>$('limit').value.trim();
let records={},mode='replay',side='buy',data=null,result=null,previous='',seq=0,received=0;
let controller,expiry,pendingImport=0;
let editedLive=false;
function retireFeedback(){
  editedLive=false;
  const panel=$('feedback');
  if(panel){panel.hidden=true;panel.open=false;panel.ontoggle=null;$('feedback-body').replaceChildren();}
}
function edited(){ if(mode==='live') editedLive=true; }
function offerFeedback(){
  const panel=$('feedback');
  if(!editedLive || !panel || !panel.hidden)return;
  panel.hidden=false;
  panel.ontoggle=async()=>{
    const host=$('feedback-body');
    if(!panel.open||host.childElementCount)return;
    try{
      const {mountFeedback}=await import('./feedback.mjs');
      if(panel.open && !panel.hidden && !host.childElementCount)mountFeedback(host,{kind:'live'});
    }catch{host.textContent='Feedback unavailable. You can still check an order.';}
  };
}
async function json(url,options={}){
  const response=await fetch(url,options);
  if(!response.ok)throw Error('Data unavailable ('+response.status+').');
  return response.json();
}
function showStudy(s){
  $('studybody').innerHTML=[
    [s.topPass+' / '+s.cases,'Orders passed the best-price check.'],
    [s.passButOver,'Of those, this many crossed the limit when we priced every fill.'],
    [s.passButIncomplete,'More had too little visible depth to price the full order.']
  ].map(([value,txt])=>'<div><strong>'+value+'</strong><small>'+txt+'</small></div>').join('');
  $('sampleNote').textContent='Dec 25, 2026 · '+s.unique+' distinct books across four markets, both sides, four sizes (100 to 25,000 USDC). Repeated books removed. A short sample of simulated orders, not a forecast or realized savings.';
}
function sync(){
  const symbol=selected(),pool=records[symbol].pool;
  $('coin').textContent=symbol[0];
  $('coin').style.background={SUI:'#1878c8',DEEP:'#3d57bb',WAL:'#036b73',NS:'#923e97'}[symbol];
  $('unit').textContent=symbol;
  $('minimum').textContent='Min '+pool.min_size/10**pool.base_asset_decimals+' · Step '+pool.lot_size/10**pool.base_asset_decimals;
  $('sizes').innerHTML=presets[symbol].map(n=>'<button data-size="'+n+'">'+(n>=1e6?n/1e6+'M':n/1000+'k')+'</button>').join('');
  choose('side','side',side);
  choose('mode','mode',mode);
}
function clearSession(){
  seq++;pendingImport++;controller?.abort();clearTimeout(expiry);
  data=null;result=null;previous='';
  $('undo').hidden=true;
  $('copy').hidden=true;
  $('notice').textContent='Files are checked locally. Imported data is never presented as live.';
}
function problem(title,why,retry=false){
  result=null;
  $('readout').hidden=$('actions').hidden=$('ledger').hidden=true;
  $('boundary').textContent='';
  $('message').hidden=false;
  $('message').replaceChildren();
  const h=document.createElement('h2'),p=document.createElement('p');
  h.textContent=title;p.textContent=why;$('message').append(h,p);
  if(retry){
    const b=document.createElement('button');b.textContent='Refresh live book ↻';b.onclick=live;$('message').append(b);
  }
}
function source(){
  const link=pathFor(selected());
  const t=data?stamp(data.book.timestamp):'';
  $('sourceText').innerHTML=(data?'<p><b>'+t+'</b> · '+(mode==='file'?'Imported · origin unverified':mode==='live'?'Live request · expires in 15 seconds':'Recorded example · historical data')+'</p>':'')+
    '<p>DeepBook V3 · Sui mainnet · '+selected()+' / USDC · <a target="_blank" rel="noopener" href="'+link+'">Current book ↗</a> · <a href="'+replay+'" target="_blank" rel="noopener">Bundled snapshots ↗</a></p>'+
    '<p>Pool ID &nbsp;<code>'+records[selected()].pool.pool_id+'</code></p>';
  $('copy').hidden=mode!=='replay'||!data||!result;
}
function fillTable(r){
  const col=r.side==='buy'?'Cost':'Proceeds';
  $('levels').textContent=r.rows.length+' price level'+(r.rows.length===1?'':'s')+' · '+fmt(r.filled)+' '+r.symbol;
  $('table').innerHTML=`<div class="inside"><p>Best bid ${data.book.bids[0][0]} · Best ask ${data.book.asks[0][0]} · Midpoint ${dec(r.mid)} · Spread ${pct(r.spread)}</p>
    <p>${r.partial?'Visible portion only. '+fmt(r.missing)+' '+r.symbol+' could not be priced.':'Weighted average '+dec(r.average)+' USDC.'} Last visible fill at ${dec(r.worst)} USDC, ${pct(r.worstDeviation)} from midpoint. Each price is per ${r.symbol}.</p></div>
    <div class="scroll" tabindex="0" role="region" aria-label="Price levels"><table>
    <thead><tr><th>Level</th><th>Price</th><th>Available</th><th>Taken</th><th>Total ${r.symbol}</th><th>${col} (USDC)</th><th>From mid</th><th>Limit</th></tr></thead>
    <tbody>${r.rows.map((row,i)=>`<tr class="${row.within?'':'exceeded'}"><td>${i+1}</td><td>${dec(row.price)}</td><td>${fmt(row.available)}</td><td>${fmt(row.size)}</td><td>${fmt(row.end)}</td><td>${fmt(row.cost,8)}</td><td>${pct(row.deviation)}</td><td>${row.within?'Inside':'Outside'}</td></tr>`).join('')}</tbody></table></div>`;
}
function render(){
  choose('sizes','size',String(Number(raw())));
  choose('tolerance','pct',Number(limit()).toFixed(2));
  if(!data)return;
  const isLive=mode==='live';
  if(isLive&&(Date.now()-data.book.timestamp>TTL || performance.now()-received>TTL || data.book.timestamp-Date.now()>2000)){
    data=null;source();$('clock').textContent='Live check expired';
    return problem('Refresh for a new check','Live results expire after 15 seconds. No old prices are used.',true);
  }
  let r;
  try{r=evaluate(data,side,raw(),limit(),isLive?Date.now():undefined)}
  catch(e){problem('Check the order',e.message);source();return}
  result=r;
  if(isLive)offerFeedback();
  source();
  const buy=side==='buy',inside=r.status==='inside',unit=r.symbol;
  const allowed=Math.min(r.capacity,r.amount);
  $('message').hidden=true;
  $('readout').hidden=$('actions').hidden=$('ledger').hidden=false;
  $('eyebrow').textContent=(mode==='live'?'LIVE':mode==='file'?'IMPORTED':'REPLAY')+'  /  '+unit+'  ·  '+side.toUpperCase();
  $('boundary').innerHTML=(buy?'Ceiling':'Floor')+' <strong>'+dec(r.limit)+' USDC</strong> · Mid '+dec(r.mid);
  $('state').className='state '+r.status;
  $('state').textContent=r.partial?'Depth runs out':inside?'Inside limit':'Over limit';
  $('headline').innerHTML=r.partial?'<span>'+fmt(r.missing)+'</span> '+unit+' unpriced':inside?'<span>All '+fmt(r.amount)+'</span> '+unit+' fit':allowed===0?'No '+unit+' inside the limit':'<span>'+fmt(allowed)+'</span> of '+fmt(r.amount)+' '+unit+' fit';
  $('reason').textContent=r.partial?'Only '+fmt(r.filled)+' '+unit+' visible. No full-order price can be calculated.':
    inside?'The last fill is '+pct(r.worstDeviation)+' from midpoint, within your '+pct(r.percent)+' limit.':
    (allowed===0?'The spread alone exceeds your limit. ':fmt(r.outside)+' '+unit+' cross your limit. ')+
    'The last fill is '+pct(r.worstDeviation)+' from midpoint.';
  $('unknown').hidden=!r.partial;
  const block=(label,value,style='')=>`<div><small>${label}</small><strong class="${style} ${value.length>10?'compact':''}">${value}</strong><span>USDC</span></div>`;
  $('totals').innerHTML=block('At best price',money(r.top))+block(buy?'Depth cost':'Depth proceeds',r.partial?'Unknown':money(r.gross))+
    block(buy?'Extra cost':'Less received',r.partial?'Unknown':money(r.difference),!r.partial&&r.difference>0?'loss':'');
  $('fit').hidden=allowed<r.minimum||inside;
  $('fit').textContent='Try '+fmt(allowed)+' '+unit+' →';
  $('refresh').hidden=!isLive;
  $('undo').hidden=!previous;
  const title=inside?'Every visible fill meets your limit.':r.partial?'The book ends before your order does.':allowed===0?'A smaller size won’t fix this spread.':'Where the price crosses your limit';
  const details=r.firstOutside!==null&&!inside?
    'Level '+(r.rows.findIndex(row=>!row.within)+1)+' is '+dec(r.firstOutside)+' USDC, '+(buy?'above':'below')+' your '+dec(r.limit)+' '+(buy?'ceiling.':'floor.'):
    inside?'Average '+dec(r.average)+' USDC per '+unit+'. The visible book can change before execution.':'There are no visible prices for the remaining quantity.';
  $('nudge').innerHTML='<b>'+title+'</b>'+details;
  plot($('plot'),r);fillTable(r);
}
function showRecord(index=0,options){
  retireFeedback();clearSession(); mode='replay';
  const [symbol,direction,quantity,p='0.50']=options||scenarios[index];
  $('market').value=symbol;side=direction;
  $('qty').value=quantity;$('limit').value=p;
  data=records[symbol];sync();
  $('clock').textContent=stamp(data.book.timestamp);
  render();
}
async function live(){
  clearSession();mode='live';sync();source();
  const symbol=selected(),id=seq;
  $('clock').textContent='Requesting fresh data…';
  problem('Reading DeepBook…','Checking the pool, timestamp and visible quantities.');
  controller=new AbortController();
  const abort=controller;
  const timeout=setTimeout(()=>abort.abort(),8500);
  try{
    const options={cache:'no-store',signal:abort.signal};
    const [book,pools]=await Promise.all([json(pathFor(symbol),options),json(API+'/get_pools',options)]);
    if(id!==seq)return;
    const pool=pools.find(x=>x.pool_name===symbol+'_USDC');
    const known=records[symbol].pool;
    if(!pool||['pool_id','base_asset_id','quote_asset_id','lot_size','min_size','base_asset_decimals','quote_asset_decimals'].some(k=>known[k]!==pool[k]))throw Error('Pool identity or size rules changed.');
    validateBook(book,pool,Date.now());
    received=performance.now();
    data={symbol,book,pool};
    $('clock').textContent=stamp(book.timestamp);
    expiry=setTimeout(()=>{if(seq===id){data=null;source();$('clock').textContent='Live check expired';problem('Refresh for a new check','Live results expire after 15 seconds. No old prices are used.',true)}},Math.max(0,TTL-Math.max(Date.now()-book.timestamp,0)));
    render();
  }catch(e){
    if(id===seq){data=null;$('clock').textContent='No fresh data';problem('Live book unavailable',e.name==='AbortError'?'Request timed out. Try again or select Replay.':e.message+' Try again or select Replay.',true);}
  }finally{clearTimeout(timeout)}
}

function install(){
  document.querySelector('.legend a').onclick=()=>{ $('ledger').open=true; };
  $('reset').onclick=()=>showRecord();
  $('mode').onclick=e=>{
    const v=e.target.closest('button')?.dataset.mode;
    if(v==='live')live();
    if(v==='replay')showRecord(0,[selected(),side,raw(),limit()]);
  };
  $('refresh').onclick=live;
  $('market').onchange=()=>{
    const symbol=selected();
    $('qty').value=String(presets[symbol][2]);
    if(mode==='live'){edited();live();}
    else showRecord(0,[symbol,side,raw(),limit()]);
  };
  $('side').onclick=e=>{
    if(!e.target.dataset.side)return;
    if(side!==e.target.dataset.side)edited();
    side=e.target.dataset.side;previous='';sync();render();
  };
  for(const field of ['qty','limit'])$(field).oninput=()=>{edited();previous='';render()};
  $('sizes').onclick=e=>{if(e.target.dataset.size){if(raw()!==e.target.dataset.size)edited();previous='';$('qty').value=e.target.dataset.size;render()}};
  $('tolerance').onclick=e=>{if(e.target.dataset.pct){if(Number(limit())!==Number(e.target.dataset.pct))edited();previous='';$('limit').value=e.target.dataset.pct;render()}};
  document.querySelectorAll('button[data-case]').forEach(b=>b.onclick=()=>{
    showRecord(Number(b.dataset.case));document.querySelector('.intro').scrollIntoView({block:'start'});
  });
  $('fit').onclick=()=>{
    if(!result)return;
    edited();previous=raw();$('qty').value=String(result.capacity);render();
  };
  $('undo').onclick=()=>{$('qty').value=previous;previous='';render()};
  $('save').onclick=()=>{
    render();if(!result||!data)return;
    const evidence={schema:'tidecheck/1',origin:mode,source:pathFor(selected()),pool:records[selected()].pool,book:data.book,
      order:{side,quantity:raw(),limitPct:limit()},simulation:result};
    const url=URL.createObjectURL(new Blob([JSON.stringify(evidence,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='tidecheck-'+selected()+'-'+data.book.timestamp+'.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  };
  $('upload').onchange=async()=>{
    const file=$('upload').files[0],key=++pendingImport;
    $('upload').value='';
    if(!file)return;
    try{
      if(file.size>250000)throw Error();
      const v=JSON.parse(await file.text());if(key!==pendingImport)return;
      const symbol=v.pool.base_asset_symbol;
      if(v.schema!=='tidecheck/1'||!SYMBOLS.includes(symbol)||v.pool.pool_id!==records[symbol].pool.pool_id)throw Error();
      const {quantity,side:dir,limitPct}=v.order;
      // Never trust an imported result or URL. Reprice only validated, bounded rows.
      const snapshot={symbol,pool:records[symbol].pool,book:{timestamp:v.book.timestamp,bids:v.book.bids,asks:v.book.asks}};
      evaluate(snapshot,dir,quantity,limitPct);
      clearSession();data=snapshot;retireFeedback();mode='file';side=dir;
      $('market').value=symbol;$('qty').value=quantity;$('limit').value=limitPct;
      $('clock').textContent='File · '+stamp(data.book.timestamp);
      sync();render();$('notice').textContent='Repriced locally. File origin is unverified.';
      $('check').scrollIntoView();
    }catch{$('notice').textContent='Could not read this evidence file. No changes applied.'}
  };
  $('copy').onclick=async()=>{
    const u=new URL(location.href);u.hash='';u.search=new URLSearchParams({market:selected(),side,qty:raw(),limit:limit()});
    try{await navigator.clipboard.writeText(u.href);$('notice').textContent='Replay link copied.'}
    catch{$('notice').textContent=u.href}
  };
  new ResizeObserver(()=>{if(result)plot($('plot'),result)}).observe($('plot'));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&mode==='live')render()});
  window.addEventListener('pageshow',()=>{if(mode==='live')render()});
}
async function start(){
  try{
    for(const item of await json(replay)){
      validateBook(item.book,item.pool,Date.parse(item.capturedAt));records[item.symbol]=item;
    }
    const p=new URLSearchParams(location.search);
    install();
    const opts=['market','side','qty','limit'].map(k=>p.get(k));
    if(SYMBOLS.includes(opts[0])&&['buy','sell'].includes(opts[1])&&opts[2]&&opts[3]){
      showRecord(0,opts);
    }else showRecord();
    try{showStudy(await json('study.json'))}catch{$('studybody').textContent='Study summary unavailable. See the CSV below.'}
  }catch(e){
    problem('Replay unavailable','Reload the page over HTTP or open the demo.');
    $('fatal').hidden=false;$('fatal').textContent=e.message;
  }
}
start();
