// All comparisons and accumulated notionals use fixed-point integers.
// Presentation floats are produced only after the comparison has been made.
export const API = 'https://deepbook-indexer.mainnet.mystenlabs.com';
export const SYMBOLS = ['SUI','DEEP','WAL','NS'];
export const TTL = 15000;
export const pathFor = symbol => API+'/orderbook/'+symbol+'_USDC?level=2&depth=100';
const SCALE = 1_000_000_000n;
const show = value => Number(value.toString()+'e-9');
const quote = value => Number(value.toString()+'e-18');
function check(ok, why){ if(!ok)throw Error(why); }
function fixed(raw, name){
  const text=String(raw);
  check(typeof raw==='string' && /^\d{1,15}(?:\.\d{1,9})?$/.test(text), name+' must be a decimal with up to 9 places.');
  const [whole, part='']=text.split('.');
  return BigInt(whole)*SCALE+BigInt(part.padEnd(9,'0'));
}
export function validateBook(book,pool,now){
  check(pool && SYMBOLS.includes(pool.base_asset_symbol) && pool.quote_asset_symbol==='USDC' &&
    pool.pool_name===pool.base_asset_symbol+'_USDC','Unexpected market.');
  check(Number.isInteger(pool.base_asset_decimals) && pool.base_asset_decimals>=0 && pool.base_asset_decimals<=9 &&
    Number.isSafeInteger(pool.lot_size) && pool.lot_size>0 &&
    Number.isSafeInteger(pool.min_size) && pool.min_size>0,'Invalid size rules.');
  const factor=10n**BigInt(9-pool.base_asset_decimals);
  const lot=BigInt(pool.lot_size)*factor, min=BigInt(pool.min_size)*factor;
  check(book && (typeof book.timestamp==='string' || typeof book.timestamp==='number') && /^[0-9]{13}$/.test(String(book.timestamp)),'Missing source time.');
  if(now!==undefined){
    const age=now-Number(book.timestamp);
    check(Number.isFinite(age) && age>=-2000 && age<=TTL,'Book expired or clock mismatch. Refresh the data.');
  }
  const read=side=>{
    const list=book[side];
    check(Array.isArray(list)&&list.length>0 && list.length<=50,'Missing or unexpected '+side+' depth.');
    let last;
    return list.map(row=>{
      check(Array.isArray(row)&&row.length===2,'Invalid level.');
      const price=fixed(row[0],'Price'), size=fixed(row[1],'Size');
      check(price>0n && size>0n && size%lot===0n,'Invalid price or quantity increment.');
      check(last===undefined||(side==='asks'?price>last:price<last),'Duplicate or unordered prices.');
      last=price;
      return {price,size};
    });
  };
  const bids=read('bids'), asks=read('asks');
  check(bids[0].price<asks[0].price,'Crossed or locked book. Refresh the data.');
  return {bids,asks,lot,min};
}
export function evaluate({book,pool},side,amount,percent,now){
  const {bids,asks,lot,min}=validateBook(book,pool,now);
  check(side==='buy'||side==='sell','Select Buy or Sell.');
  const buy=side==='buy', levels=buy?asks:bids;
  const qty=fixed(amount,'Quantity');
  check(qty>=min && qty<=1_000_000_000n*SCALE,'Enter between '+show(min)+' and 1 billion '+pool.base_asset_symbol+'.');
  check(qty%lot===0n,'Use increments of '+show(lot)+' '+pool.base_asset_symbol+'.');
  const tolerance=fixed(percent,'Limit');
  check(tolerance>0n && tolerance<=10n*SCALE && tolerance%10_000_000n===0n,'Limit must be 0.01–10.00% in steps of 0.01%.');
  // Work with twice the midpoint so an odd half-tick stays exact.
  const mid2=asks[0].price+bids[0].price;
  const sign=buy?1n:-1n;
  const bound=mid2*(100n*SCALE+sign*tolerance);
  const best=levels[0].price;
  const rows=[];
  let total=0n, filled=0n, capacity=0n, depth=0n, firstOutside=null;
  for (const {price,size} of levels) {
    const within=sign*(2n*price*100n*SCALE-bound)<=0n;
    if(within)capacity+=size;
    else if(firstOutside===null)firstOutside=show(price);
    depth+=size;
    if(filled===qty)continue;
    const take=qty-filled<size?qty-filled:size;
    total+=price*take;
    filled+=take;
    rows.push({price:show(price),available:show(size),size:show(take),end:show(filled),
      cost:quote(price*take),cumulative:quote(total),within,
      deviation:Number(sign*(2n*price-mid2))/Number(mid2)*100});
  }
  const partial=filled<qty;
  const status=partial?'incomplete':capacity<qty?'over':'inside';
  const top=quote(qty*best);
  const worst=rows.at(-1);
  return {status,side,amount:show(qty),symbol:pool.base_asset_symbol,percent:show(tolerance),mid:show(mid2)/2,
    best:show(best),limit:Number((bound/2n).toString()+'e-20'),spread:Number(asks[0].price-bids[0].price)*200/Number(mid2),
    filled:show(filled),missing:show(qty-filled),capacity:show(capacity),depth:show(depth),
    outside:show(filled-(capacity<filled?capacity:filled)),firstOutside,rows,partial,top,
    topFits:sign*(2n*best*100n*SCALE-bound)<=0n,visibleValue:quote(total),gross:partial?null:quote(total),
    average:partial?null:Number(total)/Number(qty)/1e9,
    difference:partial?null:quote(sign*(total-best*qty)),
    worst:worst.price,worstDeviation:worst.deviation,minimum:show(min),lot:show(lot)};
}
