import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
const api='https://deepbook-indexer.mainnet.mystenlabs.com';
const symbols=['SUI','DEEP','WAL','NS'];
const folder=process.argv[2] || 'samples';
await mkdir(folder,{recursive:true});
async function get(path) {
  const res=await fetch(api+path,{signal:AbortSignal.timeout(12000),cache:'no-store'});
  if(!res.ok) throw Error('Indexer HTTP '+res.status);
  return res.json();
}
const pools=await get('/get_pools');
const data=await Promise.all(symbols.map(async symbol=>{
  const name=symbol+'_USDC';
  const pool=pools.find(p=>p.pool_name===name);
  if(!pool)throw Error('Missing '+name);
  const path='/orderbook/'+name+'?level=2&depth=100';
  const book=await get(path);
  const capturedAt=new Date().toISOString();
  if(Math.abs(Date.parse(capturedAt)-Number(book.timestamp))>15000) throw Error('Stale '+name);
  console.log(name, pool.lot_size, pool.min_size,pool.base_asset_decimals,book.bids.length,book.asks.length,book.asks.slice(0,2));
  return {symbol,pool,book,capturedAt,source:api+path};
}));
const stamp=data[0].capturedAt.slice(0,19).replace(/[-:]/g,'')+'Z';
await writeFile(join(folder,stamp+'.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
console.log('Recorded',stamp);
