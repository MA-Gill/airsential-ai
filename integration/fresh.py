"""Collect a bounded fresh sample. Never silently substitute replay values."""
from pathlib import Path
from urllib.request import urlopen
import datetime as dt
import math, json, time, csv, os
sites=json.loads(Path('web/src/geo.json').read_text())['sites']
def fetch(url):
    for wait in (0,4,12):
        time.sleep(wait)
        try:
            with urlopen(url,timeout=32) as r: return json.load(r)
        except OSError:
            if wait==12: raise

def collect(spark, publish, consume, root):
    from pyspark.sql import functions as F
    batch=[]
    for s in sites:
        q=f"latitude={s['lat']}&longitude={s['lon']}"
        for metric,unit,url in [
            ('temperature_2m','°C','https://api.open-meteo.com/v1/forecast?'+q+'&current=temperature_2m&timezone=GMT'),
            ('river_discharge','m³/s','https://flood-api.open-meteo.com/v1/flood?'+q+'&daily=river_discharge&forecast_days=1')]:
            d=fetch(url)
            now=dt.datetime.now(dt.timezone.utc)
            if metric=='temperature_2m':
                v=d['current'][metric]
                stamp=d['current']['time']
                assert d['current_units'][metric]==unit and -90<v<65
                assert -900<=(now-dt.datetime.fromisoformat(stamp+'+00:00')).total_seconds()<10800
            else:
                v=d['daily'][metric][0]
                stamp=d['daily']['time'][0]
                assert stamp==str(now.date()) and d['daily_units'][metric]==unit and v>=0
                assert max(abs(d[k]-a) for k,a in zip(('latitude','longitude'),s['grid']))<0.001
            assert math.isfinite(v)
            batch.append(dict(event_id='/'.join([s['name'],metric,stamp]),site=s['name'],measurement=metric,
                              unit=unit,reading=float(v),stamp=stamp,source=url,mode='live'))
    start=time.monotonic()
    path=root+'live/'
    publish(batch,'airsential-live')
    assert consume('airsential-live',path)==len(batch)
    publish(batch[:1],'airsential-live')
    assert consume('airsential-live',path)==len(batch)+1
    raw=spark.read.parquet(path+'bronze')
    offsets=raw.agg(F.min('offset'), F.max('offset')).first()
    schema='event_id string, site string, measurement string, unit string, reading double, stamp string, source string, mode string'
    clean=raw.select(F.from_json('raw',schema).alias('e')).select('e.*').dropDuplicates(['event_id'])
    clean.write.parquet(path+'silver')
    gold=spark.read.parquet(path+'silver').groupBy('site','measurement','unit','stamp').agg(F.avg('reading').alias('reading'))
    gold.write.parquet(path+'gold')
    files=spark.read.parquet(path+'gold').inputFiles()
    Path('batch.json').write_text(json.dumps(dict(rows=batch,offsets=list(offsets),files=len(files),
        seconds=round(time.monotonic()-start,2),utc=dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'))))
if __name__=='__main__':
    result=json.loads(Path('batch.json').read_text())
    with open('hive.csv') as f:
        out=[row[1:] for row in csv.reader(f) if row and row[0]=='FRESH']
    assert len(out)==len(result['rows'])
    for row in result['rows']:
        assert any([row[k] for k in ('site','measurement','unit','stamp')]==a[:4] and abs(row['reading']-float(a[4]))<1e-6 for a in out),row
    result['run']=os.environ['GITHUB_RUN_ID']
    result['rows']=[dict(site=a,measurement=b,unit=c,stamp=d,reading=float(e)) for a,b,c,d,e in out]
    print('LIVE_EXPORT '+json.dumps(result))
    Path('verified-live.json').write_text(json.dumps(result))
