import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {cases,formURL,makeReport} from '../feedback.mjs';
import {evaluate} from '../engine.mjs';
import {count} from '../scripts/reports.mjs';
import {summarize,start,end} from '../scripts/market-check.mjs';

const books=JSON.parse(await readFile(new URL('../try/book.json',import.meta.url),'utf8'));
const expected={WAL:'over',SUI:'incomplete',DEEP:'inside'};
const practice={kind:'practice',experience:'first',friction:'none',usefulness:'neutral',
  rounds:cases.map(({symbol})=>({symbol,initial:'unsure',review:expected[symbol]}))};
const live={kind:'live',purpose:'own',decision:'resized',usefulness:'helped',friction:'terms'};
const issue=(number,id,report,extra={})=>({number,user:{login:'test'+id,type:'User',id},
  created_at:'2026-12-26T21:00:00Z',body:makeReport(report),...extra});

test('new practice cases cover both sides and three distinct outcomes',()=>{
  for(const c of cases) {
    const b=books.find(b=>b.symbol===c.symbol);
    const r=evaluate(b,c.side,c.amount,'0.50',Date.parse(b.capturedAt));
    assert.equal(r.status,expected[c.symbol]);
    if(c.symbol==='WAL')assert.equal(r.capacity,26301);
    if(c.symbol==='SUI'){assert.equal(r.missing,11741.9);assert.equal(r.gross,null)}
    if(c.symbol==='DEEP')assert.equal(r.gross,995.392);
  }
});
test('fixed report fields exclude transaction parameters, arbitrary text and identifiers',()=>{
  const text=makeReport({...live,secret:'private',symbol:'WAL',side:'buy',quantity:'170001'});
  assert.equal(text,makeReport(live));
  assert.doesNotMatch(text,/private|WAL|buy|170001/);
  const url=new URL(formURL(text));
  assert.equal(url.pathname,'/cncpyro/tidecheck/issues/new');
  assert.equal(url.searchParams.get('body'),text);
  assert.throws(()=>makeReport({...live,decision:'private'}));
  assert.throws(()=>makeReport({...practice,rounds:[]}));
});
test('count only first valid response per account per mode and flag repeated dates separately',()=>{
  const rows=[issue(1,22,practice),issue(2,22,live),issue(3,22,live),
    issue(4,23,{...live,purpose:'explore'}),issue(5,22,live,{created_at:'2026-12-27T22:00:00Z'})];
  const totals=count(rows,books);
  assert.equal(totals.reportingAccounts,2);
  assert.equal(totals.practice.accounts,1);
  assert.equal(totals.practice.corrected,3);
  assert.equal(totals.live.accounts,2);
  assert.equal(totals.live.firstReportOwnPlanDecisions.resized,1);
  assert.equal(totals.live.accountsReportingOwnPlanOnMultipleUtcDates,1);
  assert.equal(count(rows.slice(0,4),books).live.accountsReportingOwnPlanOnMultipleUtcDates,0);
});
test('unhelpful and worse outcomes are retained',()=>{
  const reversed={...practice,usefulness:'confused',rounds:practice.rounds.map(p=>({...p,initial:p.review,review:'unsure'}))};
  const totals=count([issue(1,10,reversed),issue(2,10,practice)],books);
  assert.equal(totals.practice.regressed,3);
  assert.equal(totals.practice.usefulness.confused,1);
  assert.equal(totals.practice.withDepthCorrect,0);
});
test('test, spam, owner, collaborator, bot and malformed reports cannot count',()=>{
  const skipped=[{user:{id:1,login:'cncpyro',type:'User'}},{author_association:'COLLABORATOR'},
    {user:{type:'Bot',id:2,login:'user'}},{labels:[{name:'qa'}]},{labels:[{name:'spam'}]},
    {body:makeReport(live)+'\nInjected fields'},{pull_request:{url:'example'}}];
  const out=count(skipped.map((extra,i)=>issue(i,i+1,live,extra)),books);
  assert.equal(out.reportingAccounts,0);assert.equal(out.excluded,skipped.length);
});

const fill={timestamp:start*1000,event_digest:'e1',digest:'d1',taker_order_id:'7',type:'buy',price:1,base_volume:10,taker_is_bid:true};
test('multiple makers at one price are distinct from multiple prices',()=>{
  const a={...fill,event_digest:'e2'},b={...fill,event_digest:'e3',price:1.3};
  assert.equal(summarize([fill,a]).multipleFills,1);
  assert.equal(summarize([fill,a]).multiplePrices,0);
  assert.equal(summarize([fill,a,b]).multiplePrices,1);
  assert.equal(summarize([fill,{...b,digest:'d2'}]).multiplePrices,0);
  assert.equal(summarize([fill,{...b,taker_order_id:'8'}]).multiplePrices,0);
});
test('reject duplicate events, out-of-window data and potentially incomplete windows',()=>{
  assert.throws(()=>summarize([fill,fill]));
  assert.throws(()=>summarize([{...fill,timestamp:end*1000}]));
  assert.throws(()=>summarize(Array(1000).fill(fill)));
  assert.equal(summarize([]).groups,0);
});
