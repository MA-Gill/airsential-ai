"""Research only. Predict next day's *modelled* flow, never inundation."""
import datetime as dt
import hashlib
import json
import math
import os
import statistics
import time
from pathlib import Path
from urllib.request import urlopen

from pyspark.sql import SparkSession, functions as F, Window
from pyspark.ml import Pipeline
from pyspark.ml.feature import VectorAssembler, StandardScaler
from pyspark.ml.classification import LinearSVC
from pyspark.ml.regression import LinearRegression

out = Path("output")
out.mkdir(exist_ok=True)
url = ("https://flood-api.open-meteo.com/v1/flood?latitude=31.62&longitude=74.28"
       "&start_date=2015-01-01&end_date=2024-12-31&daily=river_discharge")
start = time.monotonic()
for wait in (0,10,30):
    time.sleep(wait)
    try:
        with urlopen(url,timeout=75) as r:
            raw = r.read()
        break
    except Exception as error:
        if wait==30: raise
        print(type(error).__name__)
(out/"original.json").write_bytes(raw)
p = json.loads(raw)
assert p["daily_units"]["river_discharge"] == "m³/s"
dates,flow=p["daily"]["time"],p["daily"]["river_discharge"]
assert len(flow)==len(dates)==len(set(dates))
rows=[(dt.date.fromisoformat(d),float(x)) for d,x in zip(dates,flow)
      if isinstance(x,(int,float)) and math.isfinite(x) and x>=0]
assert len(rows)>3000
spark=(SparkSession.builder.master("local[2]").appName("AirSential study")
       .config("spark.sql.shuffle.partitions",2).config("spark.ui.enabled","false").getOrCreate())
spark.sparkContext.setLogLevel("ERROR")
df=spark.createDataFrame(rows,["day","q"]).repartition(2)
df.write.mode("overwrite").parquet(str(out/"silver"))
df.createOrReplaceTempView("flows")
bounds=spark.sql("""SELECT month(day) as month, percentile_approx(q,0.95,10000) as threshold,
count(*) as history FROM flows WHERE year(day)<=2022 GROUP BY month(day)""")
assert bounds.count()==12 and bounds.filter("history<200").count()==0
# The forecast is issued after the preceding UTC day is complete.
w=Window.orderBy("day")
x=(df.withColumn("prev",F.lag("q",1).over(w)).withColumn("week",F.lag("q",7).over(w))
   .withColumn("prev2",F.lag("q",2).over(w))
   .withColumn("first",F.lag("day",7).over(w)).filter("datediff(day,first)=7")
   .withColumn("delta",F.col("prev")-F.col("prev2")).withColumn("month",F.month("day"))
   .withColumn("yr",F.year("day")).join(bounds,"month")
   .withColumn("label",(F.col("q")>F.col("threshold")).cast("double"))
   .withColumn("above",F.col("prev")-F.col("threshold")))
assembler=VectorAssembler(inputCols=["prev","week","delta","threshold","above"],outputCol="x")
scale=StandardScaler(inputCol="x",outputCol="features",withMean=True)
prep=Pipeline(stages=[assembler,scale]).fit(x.filter("yr<=2022"))
data=prep.transform(x).cache()
train=data.filter("yr<=2022").cache()
assert train.select("label").distinct().count()==2
reg=LinearRegression(labelCol="q",predictionCol="estimate",regParam=.01,standardization=False).fit(train)
svc=LinearSVC(labelCol="label",predictionCol="flag",maxIter=40,regParam=.01,standardization=False).fit(train)

def scores(actual,pred,truth,alert):
    errors=[x-y for x,y in zip(actual,pred)]
    tp=sum(t and a for t,a in zip(truth,alert))
    fp=sum(not t and a for t,a in zip(truth,alert))
    fn=sum(t and not a for t,a in zip(truth,alert))
    tn=len(truth)-tp-fp-fn
    def ratio(a,b):return round(a/b,5) if b else None
    return dict(mae=round(statistics.mean(map(abs,errors)),3),rmse=round(math.sqrt(statistics.mean(e*e for e in errors)),3),
                r2=round(1-sum(e*e for e in errors)/(len(actual)*statistics.pvariance(actual)),4) if max(actual)>min(actual) else None,
                tp=tp,fp=fp,fn=fn,tn=tn,precision=ratio(tp,tp+fp),recall=ratio(tp,tp+fn),
                f1=ratio(2*tp,2*tp+fp+fn),accuracy=ratio(tp+tn,len(actual)))

result=dict(source=url,grid=[p["latitude"],p["longitude"]],units="m³/s",verifiedRiver=False,
            attribution="Open-Meteo / GloFAS, CC BY 4.0",retrieved=dt.datetime.now(dt.timezone.utc).isoformat(),
            digest=hashlib.sha256(raw).hexdigest(),valid=len(rows),missing=3653-len(rows),training=train.count(),
            thresholds={r.month:r.threshold for r in bounds.collect()})
for year in (2023,2024):
    part=svc.transform(reg.transform(data.filter(F.col("yr")==year))).orderBy("day")
    part.select("day","q","prev","threshold","label","estimate","flag").write.mode("overwrite").parquet(str(out/f"gold-{year}"))
    test=part.collect()
    assert len(test)>300
    actual=[r.q for r in test]
    truth=[bool(r.label) for r in test]
    result[str(year)]=dict(days=len(test),
        model=scores(actual,[max(0,r.estimate) for r in test],truth,[bool(r.flag) for r in test]),
        baseline=scores(actual,[r.prev for r in test],truth,[r.prev>r.threshold for r in test]))
result["seconds"]=round(time.monotonic()-start,1)
(out/"study.json").write_text(json.dumps(result,ensure_ascii=False,indent=2))
print("STUDY_RESULT "+json.dumps(result,ensure_ascii=False))
if os.getenv("GITHUB_STEP_SUMMARY"):
    with open(os.environ["GITHUB_STEP_SUMMARY"],"a") as f:
        f.write("## Next-day modelled flow at one unverified grid point\n\n|Year|Days|Method|MAE (m³/s)|RMSE (m³/s)|F1|\n|---|---|---|---|---|---|\n")
        for yr in ["2023","2024"]:
            for k in ["model","baseline"]:
                row=result[yr][k]
                f.write(f"|{yr}|{result[yr]['days']}|{k}|{row['mae']}|{row['rmse']}|{row['f1']}|\n")
        f.write("\nTraining 2015–2022. Validation 2023. Held-out test 2024. This experiment measures modelled flow, not actual flooding.\n")
spark.stop()
