const format=(value,max=2)=>value.toLocaleString('en-US',{maximumFractionDigits:max});
const k=n=>n>=1e6?format(n/1e6,2)+'M':n>=1000?format(n/1000,2)+'k':format(n,2);
const label=(x,y,t,anchor='start',fill='#aecbcc')=>`<text x="${x}" y="${y}" fill="${fill}" font-size="11.5" text-anchor="${anchor}">${t}</text>`;

export function plot(el,result){
  const w=el.clientWidth,h=el.clientHeight;
  if(!w || !h)return;
  const T=23,B=h-27,R=w-13,L=w<420?43:54;
  const max=Math.max(result.percent,result.worstDeviation)*1.15;
  const x=n=>L+(R-L)*n/result.amount;
  const y=n=>B-(B-T)*n/max;
  const sizes=w<420?2:4;
  let chart=`<defs>
    <linearGradient id="cool" x2="0" y2="1"><stop stop-color="#4aebbc" stop-opacity=".56"/><stop offset="1" stop-color="#4aebbc" stop-opacity=".13"/></linearGradient>
    <linearGradient id="warm" x2="0" y2="1"><stop stop-color="#ff9c60" stop-opacity=".52"/><stop offset="1" stop-color="#ff9c60" stop-opacity=".10"/></linearGradient>
    <pattern id="void" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 7L7 0" stroke="#b6d2d6" opacity=".22"/></pattern>
    </defs>`;
  for(let i=0;i<=4;i++){
    const v=i*max/4;
    chart+=`<path d="M${L} ${y(v)} H${R}" stroke="#b7e7e6" stroke-opacity=".14"/>`+
      label(L-8,y(v)+4,format(v,v<0.1?3:v<10?2:1)+'%','end');
  }
  for(let i=0;i<=sizes;i++){
    const v=result.amount*i/sizes;
    chart+=label(x(v),B+19,(i===sizes?k(v)+' '+result.symbol:k(v)),i===0?'start':i===sizes?'end':'middle');
  }
  let prevX=L,prevY=B;
  for(const row of result.rows){
    const a=x(row.end),b=y(row.deviation);
    chart+=`<rect x="${prevX}" y="${b}" width="${Math.max(0,a-prevX)}" height="${B-b}" fill="url(#${row.within?'cool':'warm'})"/><path d="M${prevX} ${prevY} V${b} H${a}" stroke="${row.within?'#71f1cc':'#ffac79'}" fill="none" stroke-width="2.35"/>`;
    prevX=a;prevY=b;
  }
  if(result.partial)chart+=`<rect x="${prevX}" y="${T}" width="${Math.max(0,R-prevX)}" height="${B-T}" fill="url(#void)"/>`;
  const threshold=y(result.percent),mark=x(Math.min(result.capacity,result.amount));
  const endLabel=result.capacity>0&&result.capacity<result.amount;
  const limitLabel='Limit '+format(result.percent)+'%';
  chart+=`<path d="M${L} ${threshold} H${R}" stroke="#ffe3be" stroke-width="1.2" stroke-dasharray="4 5"/>`;
  const tx=endLabel&&mark<L+100?R-5:L+5;
  const ty=threshold-7;
  chart+=`<rect x="${tx===L+5?tx-4:tx-75}" y="${ty-12}" width="78" height="16" fill="#092e37" rx="3"/>`+label(tx,ty,limitLabel,tx===L+5?'start':'end','#ffe3be');
  if(endLabel){
    const tagX=Math.max(L+48,Math.min(R-48,mark));
    chart+=`<path d="M${mark} ${T} V${B}" stroke="#9adfcf" stroke-dasharray="2 3"/><circle cx="${mark}" cy="${threshold}" r="4" fill="#74f0cb" stroke="#103538" stroke-width="2"/>`;
    chart+=label(tagX,13,k(result.capacity)+' inside','middle','#92f6dc');
  }
  chart+=`<path id="cross" d="M0 ${T} V${B}" opacity="0" stroke="#fff"/>`;
  el.innerHTML=`<svg width="${w}" height="${h}" aria-hidden="true">${chart}</svg><div class="tip" hidden></div>`;
  el.setAttribute('aria-label',`Cumulative quantity in ${result.symbol} against distance from midpoint. ${format(result.filled)} visible, last level ${format(result.worstDeviation)}% away. See fill breakdown for details.`);
  const tip=el.querySelector('.tip'),cross=el.querySelector('#cross');
  let index=-1;
  function inspect(a){
    const qty=(a-L)/(R-L)*result.amount;
    const row=result.rows.find(r=>r.end>=qty);
    index=row?result.rows.indexOf(row):result.rows.length;
    tip.innerHTML=row?`Level ${index+1} · ${format(row.price,9)} USDC<br>Through ${format(row.end)} ${result.symbol}<br>${format(row.deviation,3)}% from midpoint`:'No further visible levels';
    tip.hidden=false;tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,a+15))+'px';tip.style.top='21px';
    cross.setAttribute('opacity','.66');cross.setAttribute('transform',`translate(${a},0)`);
  }
  el.onpointermove=el.onpointerdown=e=>inspect(Math.max(L,Math.min(R,e.clientX-el.getBoundingClientRect().left)));
  el.onblur=el.onpointerleave=()=>{tip.hidden=true;cross.setAttribute('opacity','0');index=-1};
  el.onkeydown=e=>{
    if(e.key==='Escape')el.onblur();
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    index=Math.min(result.rows.length-1,Math.max(0,index+(e.key==='ArrowLeft'?-1:1)));
    const row=result.rows[index];inspect(x(row.end-row.size/2));
  };
}
