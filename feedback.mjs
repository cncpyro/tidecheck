// Structured, voluntary feedback. The app never sends a report.
export const choices = {
  inside: 'All fills fit', over: 'A fill crosses the limit',
  incomplete: 'Depth runs out', unsure: 'Not sure'
};
export const experience = {first:'First Sui order book', prior:'Used one before', skip:'Prefer not to say'};
export const helpfulness = {helped:'Useful',neutral:'No difference',confused:'More confusing'};
export const decisions = {kept:'Kept my plan',resized:'Changed the size',deferred:'Decided to wait',other:'Still deciding'};
export const purposes = {own:'Checking my own plan',explore:'Exploring the tool'};
export const friction = {none:'None',terms:'Terminology',limits:'Price limits',depth:'Reading the depth',navigation:'Finding the controls'};
export const cases = [
  {symbol:'WAL',side:'buy',amount:'30000'},
  {symbol:'SUI',side:'sell',amount:'170000'},
  {symbol:'DEEP',side:'sell',amount:'100000'}
];
const assert=(ok)=>{if(!ok)throw Error('Incomplete feedback')};
function option(map,key){assert(Object.hasOwn(map,key));return key}
export function makeReport(state) {
  const practice=state.kind==='practice';
  assert(practice || state.kind==='live');
  const lines=['Tidecheck / '+state.kind+' / v1'];
  if(practice){
    assert(state.rounds.length===cases.length);
    for(const c of cases){
      const pick=state.rounds.find(item=>item.symbol===c.symbol);
      assert(pick);
      lines.push(c.symbol+' = '+option(choices,pick.initial)+' -> '+option(choices,pick.review));
    }
    lines.push('Sui order book experience = '+option(experience,state.experience));
  }else{
    lines.push('Purpose = '+option(purposes,state.purpose),'Decision = '+option(decisions,state.decision));
  }
  lines.push('Usefulness = '+option(helpfulness,state.usefulness),'Hardest part = '+option(friction,state.friction));
  return lines.join('\n');
}
export function formURL(report){
  const url=new URL('https://github.com/cncpyro/tidecheck/issues/new');
  const title=report.startsWith('Tidecheck / practice /')?'Tidecheck practice feedback':'Tidecheck live check feedback';
  url.searchParams.set('title',title);
  url.searchParams.set('body',report);
  return url.href;
}
export function mountFeedback(host,context){
  const practice=context.kind==='practice';
  const fields=practice?[['experience','Sui order book experience',experience]]:[['purpose','Why did you check?',purposes],['decision','What did you decide?',decisions]];
  fields.push(['usefulness','Was the depth view useful?',helpfulness],['friction','What was hardest?',friction]);
  const form=document.createElement('form');
  form.className='feedback';
  form.innerHTML='<h3>Optional feedback</h3><p>'+
    (practice?'Your three pairs of answers and the choices below can help improve this exercise.':'Only the four choices below go in your report. We leave out the market, amount, side and prices.')+
    ' Answers stay here until you choose to share.</p><div class="questions"></div>'+
    '<button type="submit" class="outline">Preview my report</button>';
  const panel=document.createElement('div');panel.className='report';panel.hidden=true;
  panel.innerHTML='<pre tabindex="0"></pre><div class="buttons"><button type="button" class="outline">Copy text</button>'+
    '<a target="_blank" rel="noopener noreferrer">Review on GitHub ↗</a></div><p role="status"></p>'+
    '<p>Copy text saves to your clipboard. Review on GitHub sends this text to GitHub to open a draft. Posting there is optional and makes your GitHub name and answers public. Leave out personal and wallet details.</p>';
  const questions=form.querySelector('.questions');
  for(const [key,label,values] of fields){
    const wrap=document.createElement('label');
    wrap.textContent=label;
    const input=document.createElement('select');
    input.name=key;input.required=true;
    input.add(new Option('Choose…',''));
    for(const [value,name] of Object.entries(values))input.add(new Option(name,value));
    wrap.append(input);questions.append(wrap);
  }
  const preview=panel.querySelector('pre'), status=panel.querySelector('[role="status"]'),link=panel.querySelector('a');
  form.onchange=()=>{panel.hidden=true;preview.textContent='';link.removeAttribute('href');status.textContent=''};
  form.onsubmit=e=>{
    e.preventDefault();
    const report=makeReport({...context,...Object.fromEntries(new FormData(form))});
    preview.textContent=report;
    link.href=formURL(report);
    panel.hidden=false;
    preview.focus();
  };
  panel.querySelector('button').onclick=async()=>{
    try{await navigator.clipboard.writeText(preview.textContent);status.textContent='Copied. No report was sent.'}
    catch{status.textContent='Select and copy the text above.'}
  };
  host.replaceChildren(form,panel);
}
