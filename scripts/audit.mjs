import {readFile,readdir,writeFile} from 'node:fs/promises';
import {evaluate, pathFor, SYMBOLS} from '../engine.mjs';
import assert from 'node:assert/strict';
const files=(await readdir('samples')).filter(f=>/^\d{8}T\d{6}Z\.json$/.test(f)).sort();
const seen=new Set();
const rows=[['sample','symbol','side','target_USDC','size','top_price','midpoint','max_distance_pct','top_fits','visible_within_limit','filled','full_cost_or_proceeds','shortfall_vs_top','outcome']];
const stats={captures:files.length,unique:0,cases:0,inside:0,over:0,incomplete:0,topPass:0,passButOver:0,passButIncomplete:0};
for(const file of files) {
  const records=JSON.parse(await readFile('samples/'+file));
  assert.deepEqual(records.map(x=>x.symbol),SYMBOLS);
  for(const record of records){
    const {book,pool,symbol}=record;
    assert.equal(record.source,pathFor(symbol));
    assert.equal(symbol,pool.base_asset_symbol);
    const key=JSON.stringify([symbol,book.bids,book.asks]);
    if(seen.has(key))continue;
    seen.add(key); stats.unique++;
    const lot=pool.lot_size/10**pool.base_asset_decimals;
    const mid=(Number(book.bids[0][0])+Number(book.asks[0][0]))/2;
    for(const side of ['buy','sell'])for(const target of [100,1000,10000,25000]){
      const amount=(Math.floor(target/(mid*lot))*lot).toFixed(3);
      const result=evaluate(record,side,amount,'0.50',Date.parse(record.capturedAt));
      stats.cases++; stats[result.status]++;
      if(result.topFits){
        stats.topPass++;
        if(result.status==='over')stats.passButOver++;
        if(result.status==='incomplete')stats.passButIncomplete++;
      }
      rows.push([file,symbol,side,target,amount,result.best,mid.toFixed(10),0.5,result.topFits,result.capacity,result.filled,result.gross?.toFixed(9)??'',result.difference?.toFixed(9)??'',result.status]);
    }
  }
}
const outputs={'study.csv':rows.map(line=>line.join(',')).join('\n')+'\n','study.json':JSON.stringify(stats,null,2)+'\n'};
for(const [file,body] of Object.entries(outputs)){
  if(process.argv.includes('--write'))await writeFile(file,body);
  else assert.equal(await readFile(file,'utf8'),body,'Stale '+file);
}
console.log(stats);
