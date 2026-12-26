"""Recompute the study from the raw books using only Python Decimal and the standard library."""
import csv, json
from decimal import Decimal as D
from itertools import accumulate
from pathlib import Path
from operator import itemgetter

def read(filename):
    return json.loads(Path(filename).read_text(encoding='utf8'))

def verify():
    with open('study.csv',encoding='utf8',newline='') as handle:
        reports={(r['sample'],r['symbol'],r['side'],int(r['target_USDC'])):r for r in csv.DictReader(handle)}
    averages=exceptions=0
    seen=set()
    for path in sorted(Path('samples').glob('*.json')):
        for entry in read(path):
            book,meta=entry['book'],entry['pool']
            key=json.dumps([entry['symbol'],book['bids'],book['asks']])
            if key in seen: continue
            seen.add(key)
            lot=D(meta['lot_size'])/(10**meta['base_asset_decimals'])
            mid=(D(book['bids'][0][0])+D(book['asks'][0][0]))/2
            for side,face,sign in [('buy','asks',1),('sell','bids',-1)]:
                ladder=[(D(a),D(b)) for a,b in book[face]]
                edge=mid*(1+sign*D('0.005'))
                cap=sum(q for price,q in ladder if sign*(price-edge)<=0)
                ends=list(accumulate(map(itemgetter(1),ladder)))
                for budget in [100,1000,10000,25000]:
                    row=reports.pop((path.name,entry['symbol'],side,budget))
                    size=(D(budget)//(mid*lot))*lot
                    assert size==D(row['size']) and D(row['visible_within_limit'])==cap
                    assert min(ends[-1],size)==D(row['filled'])
                    assert D(row['midpoint'])==mid and D(row['top_price'])==ladder[0][0]
                    assert (row['top_fits']=='true')==(sign*(ladder[0][0]-edge)<=0)
                    if size>ends[-1]:
                        assert row['outcome']=='incomplete' and not row['full_cost_or_proceeds'] and not row['shortfall_vs_top']
                    else:
                        assert row['outcome']==('inside' if size<=cap else 'over')
                        value=sum(price*(min(end,size)-min(end-q,size)) for (price,q),end in zip(ladder,ends))
                        # A complete order can have an acceptable average and still cross on a late fill.
                        if sign*(value-edge*size)<=0:
                            averages+=1
                            exceptions+=int(size>cap)
                        assert abs(value-D(row['full_cost_or_proceeds']))<D('0.000001')
                        assert abs(sign*(value-size*ladder[0][0])-D(row['shortfall_vs_top']))<D('0.000001')
    assert not reports
    assert (averages,exceptions)==(84,13)
    print(f'{averages} complete orders met the average limit. {exceptions} had a fill outside it.')
    print(f'Independent decimal checks passed on {len(seen)*8} cases.')
if __name__=='__main__': verify()
