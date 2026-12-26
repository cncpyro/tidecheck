// A separate check of public executions. Uses no account identifiers in the saved output.
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {API,SYMBOLS} from '../engine.mjs';

export const start = Date.parse('2026-12-26T16:00:00Z')/1000;
export const end = start + 3600;
export const endpoint = symbol => API+'/trades/'+symbol+'_USDC?limit=1000&start_time='+start+'&end_time='+end;

export function summarize(rows) {
  assert.ok(Array.isArray(rows) && rows.length < 1000, 'Missing or potentially truncated window');
  const groups = new Map(), events = new Set();
  for (const fill of rows) {
    const {timestamp, event_digest, digest, taker_order_id, type, price, base_volume} = fill;
    assert.ok(Number.isSafeInteger(timestamp) && timestamp >= start*1000 && timestamp < end*1000);
    for (const id of [event_digest,digest,taker_order_id]) assert.ok(typeof id==='string' && id.length);
    assert.ok(!events.has(event_digest), 'Duplicate event');
    events.add(event_digest);
    assert.ok(['buy','sell'].includes(type) && (type==='buy')===fill.taker_is_bid);
    assert.ok(Number.isFinite(price) && price>0 && Number.isFinite(base_volume) && base_volume>0);
    const key = JSON.stringify([digest,taker_order_id]);
    if (!groups.has(key)) groups.set(key, {side:type,prices:new Set(),fills:0});
    const g = groups.get(key);
    assert.equal(g.side,type);
    g.prices.add(price);
    g.fills++;
  }
  const orders = Array.from(groups.values());
  const multi = orders.filter(g=>g.prices.size>1);
  return {fills:rows.length,groups:orders.length,multipleFills:orders.filter(g=>g.fills>1).length,
    multiplePrices:multi.length,buyAtMultiple:multi.filter(g=>g.side==='buy').length,
    sellAtMultiple:multi.filter(g=>g.side==='sell').length};
}

export async function audit() {
  const pools={};
  for(const symbol of SYMBOLS) {
    const url=endpoint(symbol);
    const response=await fetch(url,{signal:AbortSignal.timeout(15000)});
    if(!response.ok) throw Error(symbol+' HTTP '+response.status);
    pools[symbol]={url,...summarize(await response.json())};
  }
  const result={startUTC:new Date(start*1000).toISOString(),endUTC:new Date(end*1000).toISOString(),pools};
  const file=new URL('../try/public-fills.json',import.meta.url);
  assert.deepEqual(result, JSON.parse(await readFile(file,'utf8')), 'Current public response differs from the capture');
  console.table(Object.entries(pools).map(([market,{url,...stats}])=>({market,...stats})));
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)await audit();
