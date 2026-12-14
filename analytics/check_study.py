"""Fail visibly if upstream revisions or code changes alter a published result."""
from pathlib import Path
import datetime as dt
import json
import math

fresh=json.loads(Path('output/study.json').read_text(encoding='utf8'))
published=json.loads(Path('web/src/study.json').read_text(encoding='utf8'))
daily=json.loads(Path('output/original.json').read_bytes())['daily']
start=dt.date(2015,1,1)
assert daily['time']==[(start+dt.timedelta(days=i)).isoformat() for i in range(3653)]
for key in ('grid','valid','missing','training','thresholds','units','2023','2024'):
    assert fresh[key]==published[key], f'Review source or model drift for {key} before updating the published study'
for year in ('2023','2024'):
    part=fresh[year]
    pairs=[(d,x) for d,x in zip(daily['time'],daily['river_discharge']) if d.startswith(year)]
    positives=sum(x>fresh['thresholds'][str(int(d[5:7]))] for d,x in pairs)
    assert part['days']==len(pairs)
    for method in ('model','baseline'):
        m=part[method]
        tp,fp,fn,tn=(m[k] for k in ('tp','fp','fn','tn'))
        assert tp+fn==positives and tn+fp+positives==len(pairs)
        ratios={'accuracy':(tp+tn)/len(pairs),'precision':tp/(tp+fp),
                'recall':tp/positives,'f1':2*tp/(2*tp+fp+fn)}
        for k,x in ratios.items():
            assert math.isclose(m[k],x,abs_tol=0.0000051), (year,method,k)
    print('AUDIT_PASS',year,len(pairs),'days',positives,'high days',part['model']['mae'],part['baseline']['mae'])
