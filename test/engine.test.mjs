import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluate,validateBook,TTL} from '../engine.mjs';
const frozen=JSON.parse(readFileSync(new URL('../samples/20261225T234518Z.json',import.meta.url)));
const sample={pool:frozen[1].pool,book:{timestamp:'1798242318231',bids:[['99.5','10'],['99','20'],['97','30']],asks:[['100.5','20'],['101','20'],['103','20']]}};
const check=(side='buy',size='30',pct='0.50',s=sample,now)=>evaluate(s,side,size,pct,now);
test('the recorded first visit matches the source',()=>{
  const x=check('buy','100000','0.50',frozen[1]);
  assert.equal(x.top,1000);assert.equal(x.capacity,50600);assert.equal(x.outside,49400);
  assert.equal(x.rows[0].size,600);assert.equal(x.rows.length,12);
  assert.equal(x.rows[11].size,5047);assert.equal(x.difference.toFixed(5),'12.36876');
  assert.equal(x.status,'over');assert.equal(x.firstOutside,0.01008);
});
test('buys take ascending asks with the exact last slice',()=>{
  const x=check();assert.deepEqual(x.rows.map(r=>r.size),[20,10]);assert.equal(x.gross,3020);
  assert.equal(x.capacity,20);assert.equal(x.difference,5);assert.equal(x.limit,100.5);
});
test('sales descend bids and count lost proceeds as positive',()=>{
  const x=check('sell');assert.equal(x.capacity,10);assert.equal(x.limit,99.5);assert.equal(x.gross,2975);assert.equal(x.difference,10);
});
test('equality stays inside on both sides',()=>{
  assert.equal(check('buy','20').status,'inside');assert.equal(check('sell','10').status,'inside');
  assert.equal(check('buy','21').status,'over');assert.equal(check('sell','11').status,'over');
});
test('average can pass while marginal fill fails',()=>{
  const x=check('buy','41','1');assert.ok(x.average<x.limit);assert.equal(x.status,'over');assert.equal(x.outside,1);
});
test('spread alone may rule out even the smallest order',()=>{
  const x=check('buy','10','0.49');assert.equal(x.capacity,0);assert.equal(x.topFits,false);
});
test('no invented aggregate on either side when depth ends',()=>{
  for(const side of ['buy','sell']){
    const x=check(side,'65');assert.equal(x.status,'incomplete');assert.equal(x.missing,5);
    for(const key of ['average','gross','difference'])assert.equal(x[key],null);
    assert.ok(x.visibleValue>0);
  }
});
test('pool size rules and malformed inputs',()=>{
  for(const n of ['9','10.1','1e6','Infinity','NaN','-1','','0','999999999999'])assert.throws(()=>check('buy',n));
  for(const p of ['','-1','0','0.001','1e1','10.01','20'])assert.throws(()=>check('buy','20',p));
  assert.throws(()=>check('bid'));assert.throws(()=>check('buy','1.01','1',frozen[0]));
  assert.equal(check('buy','1.1','1',frozen[0]).filled,1.1);
});
test('invalid books never produce a result',()=>{
  for(const change of [b=>b.asks=[],b=>b.bids.reverse(),b=>b.bids[0][0]='101',b=>b.asks[1]=b.asks[0],
    b=>b.asks[0][0]='0',b=>b.asks[0][0]='<img>',b=>b.asks[0][1]='0.3',b=>b.asks[0][1]='0',
    b=>b.bids=new Array(51).fill(['1','2']),b=>b.timestamp=null,b=>b.timestamp=[b.timestamp]]){
    const s=structuredClone(sample);change(s.book);assert.throws(()=>check('sell','20','1',s));
  }
});
test('age checks fail closed only on live reads',()=>{
  const t=Number(sample.book.timestamp);
  assert.doesNotThrow(()=>validateBook(sample.book,sample.pool,t+TTL));
  for(const time of [t+TTL+1,t-2001,NaN])assert.throws(()=>validateBook(sample.book,sample.pool,time));
  assert.doesNotThrow(()=>check());
});
test('capacity never decreases as tolerance widens',()=>{
  for(const s of frozen)for(const side of ['buy','sell']){
    let max=0;for(const pct of ['0.01','0.1','0.5','1','2.5','5','10']){
      const x=check(side,'100000',pct,s);assert.ok(x.capacity>=max);max=x.capacity;
      if(x.capacity>=x.minimum && x.capacity<=1e9)assert.equal(check(side,String(x.capacity),pct,s).status,'inside');
    }
  }
});
test('larger orders never improve the gross average or reduce absolute impact',()=>{
  for(const s of frozen)for(const side of ['buy','sell']){
    let avg=side==='buy'?0:Infinity,cost=0;
    for(let n=10;n<1000000;n*=2){
      const r=check(side,String(n),'0.5',s);
      assert.ok(Math.abs(r.filled+r.missing-n)<1e-6);
      if(r.partial)break;
      assert.ok(r.difference>=cost);cost=r.difference;
      assert.ok(side==='buy'?r.average+1e-12>=avg:r.average-1e-12<=avg);avg=r.average;
    }
  }
});
