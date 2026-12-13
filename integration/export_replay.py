"""Turn Beeline results into a reviewable export, never silently refresh the published replay."""
import json, csv, sys, os
from pathlib import Path

stored = Path("web/src/replay.json")
reference=json.loads(stored.read_text())
with open(sys.argv[1]) as stream:
    rows=[r for r in csv.reader(stream) if len(r)==3 and r[0]=="Lahore"]
days=sorted((r[1],float(r[2])) for r in rows if r[1].startswith("2024-07-"))
totals=[float(r[2]) for r in rows if r[1]=="3"]
assert len(days)==len(set(d[0] for d in days))==3 and len(totals)==1
assert abs(sum(d[1] for d in days)-totals[0])<0.001
result=dict(site="Lahore",days=[d[0] for d in days],mm=[d[1] for d in days],
            total=totals[0],source=reference["source"],table="rain_gold",run=os.environ["GITHUB_RUN_ID"])
Path("fresh-replay.json").write_text(json.dumps(result,indent=2))
print("HIVE_EXPORT "+json.dumps(result))
for key in result.keys()-{"run"}:
    assert result[key]==reference[key], "Review archive revision before publishing: "+key
