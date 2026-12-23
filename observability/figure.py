"""Render a shareable figure from the verified run with no external assets."""
import json
from html import escape
from pathlib import Path
data=json.loads(Path('results.json').read_text())
a,b,c=data['phases'].values()
ink='#102940'
teal='#006b61'
rust='#b53e21'
light='#506982'
s=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 1370" width="1440" height="1370" font-family="Segoe UI,Arial,sans-serif">']
def rect(x,y,w,h,color,r=16):
    s.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{color}"/>')
def label(x,y,v,size=28,color=ink,weight=500,anchor='start'):
    s.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" font-weight="{weight}" text-anchor="{anchor}">{escape(str(v))}</text>')
def line(x,y,u,v,color=light):
    s.append(f'<path d="M{x} {y} L{u} {v}" stroke="{color}" stroke-width="4" fill="none"/>')
def arrow(x,y,u,v):
    line(x,y,u,v)
    s.append(f'<path d="M{u} {v}l-15 -9v18z" fill="{light}"/>' if y==v else f'<path d="M{u} {v}l-9 -15h18z" fill="{light}"/>')
rect(0,0,1440,1370,'#f3f7fa',0)
rect(0,0,1440,255,ink,0)
label(64,64,'RICARDO CABANILLAS     /     SRE     +     OBSERVABILITY',24,'#82ead7',700)
label(64,151,'Two ready pods. A failing service.',72,'white',700)
label(66,215,'A controlled dependency failure on local Kubernetes',36,'#d3e4f1')
def box(x,y,w,t,d,bg='white',fg=ink):
    rect(x,y,w,118,bg)
    label(x+w/2,y+49,t,32,fg,700,'middle')
    label(x+w/2,y+90,d,25,fg,500,'middle')
box(64,304,291,'k6 load','20 requests/s')
arrow(355,363,470,363)
box(470,304,455,'Support API','2/2 ready at every sample','#d4f3ee',teal)
arrow(925,363,1030,363)
box(1030,304,346,'Mock provider','350 ms delay + 503','#ffe5da',rust)
arrow(697,422,697,496)
label(714,469,'OTLP / HTTP',22,light)
box(470,496,455,'OpenTelemetry','Collector',ink,'white')
line(697,614,697,650)
line(252,650,1188,650)
for x,n,d in [(252,'Prometheus','Error budget burn'),(697,'Loki','Failure logs'),(1188,'Tempo','Request spans')]:
    arrow(x,650,x,692)
    box(x-181,692,362,n,d)
arrow(252,810,252,864)
box(64,864,376,'Alertmanager','Local webhook')
for x in [697,1188]:arrow(x,810,x,864)
line(433,765,474,765)
line(474,765,474,920)
arrow(474,920,516,920)
box(516,864,860,'Grafana','Request rate, alerts and log-to-trace lookup','#e0eafa')
label(64,1053,'HTTP RESULTS   /   90 SECONDS',26,teal,700)
for x,name,g,color in [(64,'Baseline',a,ink),(510,'Fault window',b,rust),(956,'Recovery',c,ink)]:
    label(x,1114,name,31,color,600)
    label(x,1182,f"{g['errors']} / {g['n']} failed",47,color,700)
    label(x,1230,f"p95   {g['p95_ms']} ms",29,light)
rect(0,1279,1440,91,ink,0)
label(64,1336,f"Alert delivered in {data['page_s']} s     /     Resolved {data['resolved_s']} s after fault removal",32,'#94f3df',600)
Path('observability.svg').write_text('\n'.join(s+['</svg>']))
