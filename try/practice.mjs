import {evaluate,validateBook} from '../engine.mjs';
import {cases,choices,mountFeedback} from '../feedback.mjs';

const $=id=>document.getElementById(id);
const n=value=>value.toLocaleString('en-US',{maximumFractionDigits:10});
const fmtMoney=value=>value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const order=cases.slice();
for(let i=order.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [order[i],order[j]]=[order[j],order[i]];
}
const rounds=[];
let books;

function paint(label,percent,content) {
  $('stage').textContent=label;
  $('track').firstElementChild.style.width=percent+'%';
  $('round').innerHTML=content;
  const title=$('round').querySelector('h1');
  title.tabIndex=-1;
  title.focus({preventScroll:true});
  window.scrollTo(0,0);
}

function ladder(r){
  const fit=Math.min(r.capacity,r.filled);
  const segments=[[fit,'Within limit','safe'],[r.outside,'Over limit','outside'],[r.missing,'Unpriced','unpriced']].filter(([v])=>v>0);
  const blocks=segments.map(([v,,cls])=>'<i class="'+cls+'" style="width:'+v/r.amount*100+'%"></i>').join('');
  const caption=segments.map(([v,label,cls])=>'<span><i class="'+cls+'"></i>'+n(v)+' '+label.toLowerCase()+'</span>').join('');
  const rows=r.rows.map((row,i)=>'<tr><td>'+(i+1)+'</td><td>'+n(row.price)+'</td><td>'+n(row.size)+'</td><td>'+(row.within?'Yes':'No')+'</td></tr>').join('');
  return '<div class="ladder" aria-hidden="true">'+blocks+'</div><div class="key">'+caption+'</div>'+
    '<details><summary>Inspect '+r.rows.length+' levels</summary><div class="scroll" tabindex="0" role="region" aria-label="Fill details"><table><thead><tr><th>Level</th><th>Price</th><th>Taken</th><th>Fits?</th></tr></thead><tbody>'+rows+'</tbody></table></div></details>';
}

function explain(r){
  const crossing=r.rows.findIndex(v=>!v.within);
  if(r.partial)return 'The '+r.rows.length+' visible levels cover '+n(r.filled)+' '+r.symbol+'. That leaves '+n(r.missing)+' unpriced. '+
    (crossing>=0?'Some visible fills also exceed the limit. ':'')+'The full amount in USDC is unknown.';
  if(crossing>=0)return 'Level '+(crossing+1)+' at '+n(r.rows[crossing].price)+' USDC crosses the limit. Only '+n(r.capacity)+' '+r.symbol+' fit without crossing it.';
  return 'All '+r.rows.length+' levels fit. The last fill is '+n(r.worst)+' USDC and the simulated '+(r.side==='buy'?'cost':'proceeds')+' total '+fmtMoney(r.gross)+' USDC.';
}

function ask(initial){
  const reading=initial!==undefined;
  const c=order[rounds.length];
  const r=evaluate(books.get(c.symbol),c.side,c.amount,'0.50');
  const buy=c.side==='buy';
  const heading=reading?'What does the depth show?':'Will the whole order fit?';
  const prompt=reading?'Check how much is inside the limit. If any quantity is unpriced, choose “Depth runs out”.':
    'Each part of an order is a fill. Predict the outcome from the first price. You can choose “Not sure”.';
  const tags=Object.entries(choices).map(([code,text])=>'<button type="button" data-pick="'+code+'">'+text+'</button>').join('');
  const step=rounds.length*2+Number(reading)+1;
  paint('Order '+(rounds.length+1)+' / '+order.length,100*step/(2*order.length+1),
    '<h1>'+heading+'</h1><p class="prompt">'+prompt+'</p>'+
    '<section class="quote"><div class="smallcaps">'+(reading?'Full depth':'Best price only')+' · '+c.symbol+' / USDC</div>'+
    '<h2>'+(buy?'Buy ':'Sell ')+n(r.amount)+' '+r.symbol+'</h2>'+
    '<div class="metrics"><div>Best '+(buy?'ask':'bid')+'<b>'+n(r.best)+'</b></div><div>'+(buy?'Max buy price':'Min sale price')+'<b>'+n(r.limit)+'</b></div></div>'+
    '<div class="sub">USDC per '+r.symbol+' · '+(buy?'0.50% above':'0.50% below')+' midpoint</div>'+(reading?ladder(r):'')+'</section>'+
    '<div class="picks">'+tags+'</div>');
  for(const button of $('round').querySelectorAll('button[data-pick]'))button.onclick=()=>{
    if(!button.isConnected)return;
    const pick=button.dataset.pick;
    if(!reading)return ask(pick);
    rounds.push({symbol:c.symbol,initial,review:pick,actual:r.status});
    paint('Order '+rounds.length+' / '+order.length,step*100/(order.length*2+1),
      '<h1>'+choices[r.status]+'.</h1><p class="prompt">'+explain(r)+'</p><section class="quote">'+
      '<div class="smallcaps">'+(buy?'Buy ':'Sell ')+n(r.amount)+' '+r.symbol+'</div>'+ladder(r)+'</section>'+
      '<div class="resultline"><p>First read <b>'+choices[initial]+'</b></p><p>With depth <b>'+choices[pick]+'</b></p></div>'+
      '<button class="primary" id="next">'+(rounds.length<order.length?'Next order':'See my results')+' →</button>');
    $('next').onclick=()=>rounds.length<order.length?ask():finish();
  };
}
function finish(){
  const hits=k=>rounds.filter(v=>v[k]===v.actual).length;
  const improved=rounds.filter(v=>v.initial!==v.actual&&v.review===v.actual).length;
  const worse=rounds.filter(v=>v.initial===v.actual&&v.review!==v.actual).length;
  const rows=rounds.map(v=>'<li><b>'+v.symbol+'</b><span>'+choices[v.actual]+'</span><span>'+(v.initial===v.actual?'Hit':'–')+'</span><span>'+(v.review===v.actual?'Hit':'–')+'</span></li>').join('');
  paint('Complete',100,'<h1>Your three decisions.</h1>'+
    '<p class="prompt">Correct predictions out of three. “Not sure” earns no point.</p>'+
    '<section class="quote"><div class="metrics score"><div>Best price only<b>'+hits('initial')+' / 3</b></div><div>With depth<b>'+hits('review')+' / 3</b></div></div>'+
    '<ul class="breakdown"><li><b>Asset</b><span>Actual result</span><span>First</span><span>Depth</span></li>'+rows+'</ul></section>'+
    '<p class="interpret">'+improved+' changed to correct · '+worse+' changed away from correct. You saw extra information on the second look, so practice alone could affect your score.</p>'+
    '<div class="buttons"><a href="../" class="primary">Check another order →</a><a href="./">Practice again</a></div>'+
    '<div id="share" class="panel"></div>');
  mountFeedback($('share'),{kind:'practice',rounds});
}
async function start(){
  const response=await fetch('book.json');
  if(!response.ok)throw Error('Unavailable');
  const snapshots=await response.json();
  books=new Map(snapshots.map(v=>{
    if(v.symbol!==v.pool.base_asset_symbol)throw Error('Wrong market');
    validateBook(v.book,v.pool,Date.parse(v.capturedAt));
    return [v.symbol,v];
  }));
  for(const c of cases)evaluate(books.get(c.symbol),c.side,c.amount,'0.50');
  ask();
}
start().catch(()=>paint('Unavailable',0,'<h1>Couldn’t load the recorded books.</h1><p class="prompt">Please <a href="./">try again</a> or <a href="../">open the simulator</a>.</p>'));
