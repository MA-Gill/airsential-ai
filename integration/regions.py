from fresh import sites,fetch
import json,math,calendar,datetime
for s in sites:
    url=f"https://flood-api.open-meteo.com/v1/flood?latitude={s['lat']}&longitude={s['lon']}&start_date=2015-01-01&end_date=2024-12-31&daily=river_discharge"
    d=fetch(url)
    assert max(abs(d[k]-a) for k,a in zip(('latitude','longitude'),s['grid']))<.001
    assert d['daily_units']['river_discharge']=='m³/s'
    t=d['daily']['time']
    v=d['daily']['river_discharge']
    assert len(t)==len(v)==3653 and all(x>=0 and math.isfinite(x) for x in v)
    assert all(str(datetime.date(2015,1,1)+datetime.timedelta(days=i))==day for i,day in enumerate(t))
    months=[]
    for m in range(1,13):
        a=sorted(x for day,x in zip(t,v) if int(day[5:7])==m)
        months.append([a[len(a)//2],a[math.ceil(.95*len(a))-1]])
    print('REGION '+json.dumps([s['name'],months]),flush=True)
