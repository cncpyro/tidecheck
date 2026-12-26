// Read public GitHub feedback only on an explicit command. No writes, handles or free text in the output.
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {cases,makeReport} from '../feedback.mjs';
import {evaluate} from '../engine.mjs';

function parse(issue) {
  const text=(issue.body??'').trim().replaceAll('\r\n','\n');
  const lines=text.split('\n');
  const kind=lines[0].split(' / ')[1];
  if(kind!=='practice'&&kind!=='live')return;
  const field=key=>lines.find(line=>line.startsWith(key+' = '))?.slice(key.length+3);
  const report={kind, usefulness:field('Usefulness'),friction:field('Hardest part')};
  if(kind==='practice'){
    report.rounds=cases.map(({symbol})=>{
      const [initial,review]=(field(symbol)||'').split(' -> ');
      return {symbol,initial,review};
    });
    report.experience=field('Sui order book experience');
  }else{
    report.purpose=field('Purpose');report.decision=field('Decision');
  }
  try { if(makeReport(report)===text)return report; } catch { /* Unrecognized response */ }
}

export function count(issues,books) {
  const answers=new Map(cases.map(c=>[c.symbol,evaluate(books.find(b=>b.symbol===c.symbol),c.side,c.amount,'0.50').status]));
  const accounts=new Set(),practice=new Map(),live=new Map(),days=new Map();
  let excluded=0;
  for (const item of issues.slice().sort((a,b)=>a.number-b.number)) {
    const {user}=item;
    if(item.pull_request || user?.type!=='User'|| !Number.isSafeInteger(user.id) ||
      !user.login || user.login.toLowerCase()==='cncpyro' ||
      ['OWNER','MEMBER','COLLABORATOR'].includes(item.author_association) ||
      item.labels?.some(l=>['test','qa','spam','invalid','duplicate'].includes(l.name?.toLowerCase()))) {
      excluded++; continue;
    }
    const r=parse(item);
    if(!r){excluded++;continue;}
    accounts.add(user.id);
    const bucket=r.kind==='practice'?practice:live;
    if(!bucket.has(user.id))bucket.set(user.id,r);
    if(r.kind==='live'&&r.purpose==='own'&&/^\d{4}-\d\d-\d\dT/.test(item.created_at)){
      if(!days.has(user.id))days.set(user.id,new Set());
      days.get(user.id).add(item.created_at.slice(0,10));
    }
  }
  const pilot=[...practice.values()], real=[...live.values()];
  const pairs=pilot.flatMap(r=>r.rounds);
  const right=(p,key)=>p[key]===answers.get(p.symbol);
  const group=(rows,k,keys)=>Object.fromEntries(keys.map(key=>[key,rows.filter(r=>r[k]===key).length]));
  return {
    source:'Voluntary public reports. Accounts and answers are unverified.',
    reportingAccounts:accounts.size, excluded,
    practice:{accounts:pilot.length,firstSuiBook:pilot.filter(r=>r.experience==='first').length,
      pairs:pairs.length,firstCorrect:pairs.filter(p=>right(p,'initial')).length,
      withDepthCorrect:pairs.filter(p=>right(p,'review')).length,
      corrected:pairs.filter(p=>!right(p,'initial')&&right(p,'review')).length,
      regressed:pairs.filter(p=>right(p,'initial')&&!right(p,'review')).length,
      firstUnsure:pairs.filter(p=>p.initial==='unsure').length,
      usefulness:group(pilot,'usefulness',['helped','neutral','confused'])},
    live:{accounts:real.length,firstReportPurpose:group(real,'purpose',['own','explore']),
      firstReportOwnPlanDecisions:group(real.filter(r=>r.purpose==='own'),'decision',['kept','resized','deferred','other']),
      usefulness:group(real,'usefulness',['helped','neutral','confused']),
      accountsReportingOwnPlanOnMultipleUtcDates:[...days.values()].filter(set=>set.size>1).length}
  };
}
async function readPublicReports() {
  const issues=[];
  for(let page=1;page<=10;page++){
    const url='https://api.github.com/repos/cncpyro/tidecheck/issues?state=all&per_page=100&sort=created&direction=asc&page='+page;
    const response=await fetch(url,{signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error('Reports unavailable, GitHub HTTP '+response.status);
    const batch=await response.json();
    if(!Array.isArray(batch))throw Error('Reports unavailable');
    issues.push(...batch);
    if(batch.length<100)return issues;
  }
  throw Error('Pagination limit reached. Counts withheld.');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const books=JSON.parse(await readFile(new URL('../try/book.json',import.meta.url),'utf8'));
  const stats=count(await readPublicReports(),books);
  console.log(JSON.stringify({checkedUTC:new Date().toISOString(),...stats},null,2));
}
