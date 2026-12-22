"""Render the measured completion counts without external chart libraries."""
import csv
import sys
from pathlib import Path
import json
from datetime import datetime

docs = Path(__file__).resolve().parents[1] / "docs"
if '--hardened' in sys.argv:
    docs = docs / 'hardened'
stats = json.loads((docs/"measurements.json").read_text())
rows = list(csv.reader((docs/"traffic.csv").open()))[1:]
assert sum(int(row[2]) for row in rows) == stats['total']['failures']
assert sum(int(row[1])+int(row[2]) for row in rows) == stats['total']['requests']
origin = datetime.fromisoformat(stats['start_utc']).timestamp()
duration = round(stats['events_ms']['end']/1000)
def x(t):
    return round(68 + t * 945 / duration, 2)
parts=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 360" font-family="Arial,sans-serif" fill="#e7f2fa">',
'<rect width="1080" height="360" rx="12" fill="#0d2236"/>',
'<text x="38" y="42" font-size="24" font-weight="bold">Kubernetes recovery · HTTP completions per second</text>',
'<text x="38" y="73" fill="#79e5cb">200 OK</text><text x="125" y="73" fill="#ffaf7a">Failed</text>']
for v in [0,10,20,30,40]:
    y=296-v*4
    parts.append(f'<path d="M50 {y}H1040" stroke="#29455a"/><text x="18" y="{y+4}" font-size="13">{v}</text>')
for t,a,b in rows:
    sec=datetime.fromisoformat(t+'-06:00').timestamp()-origin
    y=296
    for val,color in [(a,'#79e5cb'),(b,'#ffaf7a')]:
        y-=4*int(val)
        parts.append(f'<rect x="{x(sec)}" y="{y}" width="{840/duration:.2f}" height="{4*int(val)}" fill="{color}"/>')
for i in range(0,duration+1,max(1,duration//10)):
    parts.append(f'<text x="{x(i)}" y="329" text-anchor="middle" font-size="14">{i}s</text>')
for key,label,y in [('delete_one','Remove one pod',105),('scale_zero','Scale to 0',125),('restore','Restore',105),('both_available','Both available',147)]:
    pos=x(stats['events_ms'][key]/1000)
    parts.append(f'<path d="M{pos} {y+5}V296" stroke="#cad6ff" stroke-dasharray="3 4"/><text x="{pos}" y="{y}" text-anchor="middle" font-size="14">{label}</text>')
(docs/'recovery.svg').write_text('\n'.join(parts+['</svg>']), encoding='utf-8')
