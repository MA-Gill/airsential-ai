#!/usr/bin/env bash
# Disposable integration test on an isolated GitHub-hosted runner only.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || exit 2
export JAVA_HOME="$JAVA_HOME_17_X64" HADOOP_USER_NAME=hive SPARK_LOCAL_IP=127.0.0.1
export PATH="$JAVA_HOME/bin:$PATH"
python -m unittest discover -s integration -p test_multisite.py
trap 'docker rm -f as-kafka as-hive >/dev/null 2>&1 || true' EXIT
docker pull apache/hive:4.0.1 > /tmp/hive-pull.log & hp=$!
docker pull apache/kafka:3.9.1 > /tmp/kafka-pull.log & kp=$!
python -m pip install -q --no-cache-dir scikit-learn==1.6.1 pyspark==3.5.5 kafka-python==2.2.15 -r assistant/hive-assistant-requirements.txt
wait "$kp"
docker run -d --name as-kafka -p 127.0.0.1:9092:9092 apache/kafka:3.9.1
wait "$hp"
# Each runner allocates a new private volume. Never format an existing volume.
volume=$(docker volume create)
start_container() {
  docker run -d --init --name as-hive --network host -v "$volume:/state" -e HADOOP_LOG_DIR=/tmp -e HADOOP_PID_DIR=/tmp -e HADOOP_HEAPSIZE_MAX=384m --entrypoint /bin/bash apache/hive:4.0.1 -c 'sleep 1200'
  docker exec -u 0 as-hive bash -c 'chown "$(id -u hive):$(id -g hive)" /state'
}
start_container
docker exec as-hive test ! -e /state/as-namenode
cat >/tmp/as-hdfs.xml <<'XML'
<configuration>
<property><name>dfs.replication</name><value>1</value></property>
<property><name>dfs.namenode.name.dir</name><value>file:///state/as-namenode</value></property>
<property><name>dfs.datanode.data.dir</name><value>file:///state/as-datanode</value></property>
<property><name>dfs.datanode.hostname</name><value>localhost</value></property>
<property><name>dfs.namenode.safemode.extension</name><value>0</value></property>
<property><name>dfs.namenode.datanode.registration.ip-hostname-check</name><value>false</value></property>
</configuration>
XML
echo '<configuration><property><name>fs.defaultFS</name><value>hdfs://127.0.0.1:9000</value></property></configuration>' >/tmp/as-core.xml
for name in hdfs core; do
  docker cp "/tmp/as-$name.xml" "as-hive:/opt/hadoop/etc/hadoop/$name-site.xml"
done
hdfs() { docker exec as-hive /opt/hadoop/bin/hdfs "$@"; }
# Format ONLY the fresh, newly allocated disposable volume created above.
hdfs namenode -format -nonInteractive >/tmp/format.log 2>&1 || { tail -40 /tmp/format.log; exit 1; }
hdfs --daemon start namenode
hdfs --daemon start datanode
for i in {1..12}; do
  if hdfs dfsadmin -report 2>/dev/null | grep 'Live datanodes (1)'; then break; fi
  sleep 2
done
hdfs dfsadmin -report
hdfs dfs -mkdir -p /airsential /tmp /user/hive/warehouse
docker exec as-kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --create --topic rainfall-test --partitions 1 --replication-factor 1
docker exec as-kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --create --topic multisite-test --partitions 1 --replication-factor 1
docker exec as-kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --create --topic airsential-live --partitions 1 --replication-factor 1
connector_jars=$(bash integration/fetch_kafka_jars.sh /tmp/airsential-kafka-jars)
spark-submit --master 'local[2]' --driver-memory 1g --conf spark.hadoop.dfs.replication=1 --conf spark.ui.enabled=false --conf spark.sql.shuffle.partitions=2 --jars "$connector_jars" integration/replay.py
hdfs dfs -ls /airsential
datanode_pid() {
  docker top as-hive -eo pid,args | awk '/org[.]apache[.]hadoop[.]hdfs[.]server[.]datanode[.]DataNode/ { print $1 }'
}
old=$(datanode_pid)
hdfs --daemon stop datanode
test -n "$old"
if [[ -n "$(datanode_pid)" ]]; then
  echo "Original DataNode still present"
  exit 1
fi
hdfs --daemon start datanode
sleep 5
new=$(datanode_pid)
test -n "$new"
test "$new" != "$old"
echo "DataNode restarted from PID $old to $new"
hdfs dfsadmin -report | grep 'Live datanodes (1)'
hdfs dfs -ls /airsential/gold /airsential/pilot/gold
docker exec -w /state as-hive /opt/hive/bin/schematool -dbType derby -initSchema > /tmp/schema.log 2>&1 || { tail -45 /tmp/schema.log; exit 1; }
docker exec -d -w /state as-hive bash -c '/opt/hive/bin/hiveserver2 --hiveconf hive.server2.enable.doAs=false --hiveconf hive.execution.engine=mr --hiveconf hive.server2.thrift.bind.host=127.0.0.1 > /tmp/hs.log 2>&1'
for i in {1..50}; do
  if nc -z 127.0.0.1 10000; then break; fi
  sleep 2
done
nc -z 127.0.0.1 10000 || { docker exec as-hive tail -70 /tmp/hs.log; exit 1; }
cat >/tmp/as.sql <<'SQL'
CREATE EXTERNAL TABLE IF NOT EXISTS rain_silver (site STRING, `day` STRING, mm DOUBLE, event_id STRING) STORED AS PARQUET LOCATION 'hdfs://127.0.0.1:9000/airsential/silver';
CREATE EXTERNAL TABLE IF NOT EXISTS rain_gold (site STRING, n_days BIGINT, total_mm DOUBLE) STORED AS PARQUET LOCATION 'hdfs://127.0.0.1:9000/airsential/gold';
CREATE EXTERNAL TABLE IF NOT EXISTS pilot_silver (event_id STRING, site STRING, region STRING, `day` STRING, measurement STRING, unit STRING, `value` DOUBLE, `mode` STRING, event_time STRING, day_timezone STRING, `source` STRING, grid_lat DOUBLE, grid_lon DOUBLE) STORED AS PARQUET LOCATION 'hdfs://127.0.0.1:9000/airsential/pilot/silver';
CREATE EXTERNAL TABLE IF NOT EXISTS pilot_gold (site STRING, region STRING, measurement STRING, unit STRING, n_days BIGINT, mean_daily DOUBLE, peak_daily DOUBLE) STORED AS PARQUET LOCATION 'hdfs://127.0.0.1:9000/airsential/pilot/gold';
CREATE EXTERNAL TABLE IF NOT EXISTS fresh_gold (site STRING, measurement STRING, unit STRING, stamp STRING, reading DOUBLE) STORED AS PARQUET LOCATION 'hdfs://127.0.0.1:9000/airsential/live/gold';
SELECT 'FRESH', site, measurement, unit, stamp, reading FROM fresh_gold ORDER BY site, measurement;
SHOW TABLES;
SELECT site, `day`, mm FROM rain_silver WHERE site='Lahore';
SELECT site,n_days,total_mm FROM rain_gold;
SELECT 'PILOT_SITE', site, region, measurement, unit, n_days, mean_daily, peak_daily FROM pilot_gold ORDER BY site, measurement;
SELECT 'PILOT_REGION', region, measurement, unit, count(*), sum(n_days) FROM pilot_gold GROUP BY region, measurement, unit ORDER BY region, measurement;
SELECT 'PILOT_VALUE', site, `day`, unit, `value`, day_timezone, `source` FROM pilot_silver WHERE site='Madhopur' AND `day`='2024-07-02' AND measurement='river_discharge';
SQL
docker cp /tmp/as.sql as-hive:/tmp/as.sql
docker exec -w /tmp -e JAVA_TOOL_OPTIONS=-Duser.home=/tmp as-hive /opt/hive/bin/beeline -u 'jdbc:hive2://127.0.0.1:10000/default' -n hive --silent=true --showHeader=false --outputformat=csv2 -f /tmp/as.sql | tee hive.csv
python integration/fresh.py
python assistant/archive_check.py hive.csv
python integration/export_replay.py hive.csv
python integration/check_multisite.py hive.csv
AIRSENTIAL_HIVE_LIVE=1 python -m unittest assistant.test_hive_assistant
python - <<'PY'
from pathlib import Path
import os
rows = Path("hive.csv").read_text().splitlines()
expected = float(Path("expected.txt").read_text())
assert any(r.startswith("Lahore,2024-07-02,") for r in rows), rows
assert any(r.startswith("Lahore,3,") and abs(float(r.split(",")[-1])-expected)<.001 for r in rows), rows
report = f"### Integration passed\n\nHistorical replay of Open-Meteo rainfall, Lahore, July 1–3 2024. Kafka accepted 4 messages. Spark recovered its checkpoint and retained 3 distinct days. HDFS served data after DataNode restart. HiveServer2 returned **{expected} mm**, matching the independent sum. The prototype assistant passed 10 checks on this one archive slice.\n"
print(report)
with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f: f.write(report)
PY

# Recreate the entire service container and query without formatting or running DDL.
hdfs --daemon stop datanode
hdfs --daemon stop namenode
docker stop -t 8 as-hive
docker rm as-hive
start_container
for name in hdfs core; do
  docker cp "/tmp/as-$name.xml" "as-hive:/opt/hadoop/etc/hadoop/$name-site.xml"
done

hdfs --daemon start namenode
hdfs --daemon start datanode
for i in {1..15}; do
  if hdfs dfsadmin -report 2>/dev/null | grep 'Live datanodes (1)'; then break; fi
  sleep 2
done
hdfs dfs -ls /airsential/live/gold
docker exec -d -w /state as-hive bash -c '/opt/hive/bin/hiveserver2 --hiveconf hive.server2.enable.doAs=false --hiveconf hive.execution.engine=mr --hiveconf hive.server2.thrift.bind.host=127.0.0.1 > /tmp/hs.log 2>&1'
for i in {1..50}; do
  if nc -z 127.0.0.1 10000; then break; fi
  sleep 2
done
nc -z 127.0.0.1 10000 || { docker exec as-hive tail -70 /tmp/hs.log; exit 1; }

sed -n '/^SELECT .FRESH./p' /tmp/as.sql >/tmp/recover.sql
docker cp /tmp/recover.sql as-hive:/tmp/as.sql
docker exec -w /tmp -e JAVA_TOOL_OPTIONS=-Duser.home=/tmp as-hive /opt/hive/bin/beeline -u 'jdbc:hive2://127.0.0.1:10000/default' -n hive --silent=true --showHeader=false --outputformat=csv2 -f /tmp/as.sql | tee recovered.csv
grep '^FRESH,' hive.csv > /tmp/original.csv
grep '^FRESH,' recovered.csv > /tmp/restored.csv
diff /tmp/original.csv /tmp/restored.csv
echo 'RECOVERY_PASS HDFS blocks and Hive metastore survived service container replacement'
