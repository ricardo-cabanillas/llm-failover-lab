"""Summarize k6 completion timestamps without exporting any raw traffic."""
from datetime import datetime, timezone
import json
import math
import re
from pathlib import Path
import sys

root = Path(sys.argv[1])
events = {}
for line in (root / "events").read_text().splitlines():
    ms, action = line.split()
    events[action] = int(ms)
samples = []
for line in (root / "k6.json").open():
    row = json.loads(line)
    if row["type"] != "Point" or row["metric"] != "http_req_duration":
        continue
    d = row["data"]
    iso = re.sub(r"\.(\d+)", lambda m: "." + m[1][:6].ljust(6, "0"), d["time"])
    timestamp = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    samples.append((timestamp.timestamp()*1000, d["tags"]["status"] == "200", d["value"]))
samples.sort()
# Aggregate completed requests without retaining URLs or client details.
from collections import Counter
from datetime import timedelta
counts = Counter((int(t/1000), ok) for t, ok, _ in samples)
with (root / 'traffic.csv').open('w') as csv:
    print('time_utc_minus_06,success,failed', file=csv)
    for sec in sorted({k[0] for k in counts}):
        bucket = datetime.fromtimestamp(sec, timezone(timedelta(hours=-6)))
        print(bucket.strftime('%Y-%m-%dT%H:%M:%S'), counts[sec,True], counts[sec,False], sep=',', file=csv)
def summarize(start, stop):
    window = [s for s in samples if events[start] <= s[0] < events[stop]]
    ok = sorted(d for _, success, d in window if success)
    return dict(requests=len(window), failures=len(window)-len(ok),
                success_p95_ms=round(ok[math.ceil(.95*len(ok))-1], 3) if ok else None)

phases = ["start","delete_one","scale_zero","restore","both_available","end"]
restored = next(t for t, ok, _ in samples if ok and t >= events["restore"])
failed = next(t for t, ok, _ in samples if not ok and t >= events["scale_zero"])
result = {
    "start_utc": datetime.fromtimestamp(events["start"]/1000, timezone.utc).isoformat(),
    "events_ms": {k:v-events["start"] for k,v in events.items()},
    "phases": {a:summarize(a,b) for a,b in zip(phases,phases[1:])},
    "total": summarize("start","end"),
    "first_failure_to_first_restored_200_ms": round(restored-failed),
    "restore_command_to_first_200_ms": round(restored-events["restore"]),
    "restore_command_to_rollout_ms": events["both_available"]-events["restore"]
}
assert result["phases"]["both_available"]["requests"] > 100
assert result["phases"]["both_available"]["failures"] == 0
print(json.dumps(result,indent=2))
