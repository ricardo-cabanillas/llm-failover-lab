"""Turn k6 observations and verified telemetry into a public, aggregate-only report."""
from pathlib import Path
import sys,json,csv,math,datetime as dt,urllib.request as http,urllib.parse as url
d=Path(sys.argv[1])
start,end=[int((d/n).read_text()) for n in ['start','end']]
rows=[(int(t),int(c),float(ms),trace) for t,c,ms,trace in csv.reader((d/'http.csv').open())]
ready=[tuple(map(int,x.split())) for x in (d/'ready').read_text().splitlines()]
assert min(n for t,n in ready)==2 and len(ready)>20
assert max(b[0]-a[0] for a,b in zip(ready,ready[1:]))<5000
assert len([1 for t,n in ready if start<t<end])>=10
def stats(group):
    times=sorted(x[2] for x in group)
    return dict(n=len(times),errors=sum(x[1]!=200 for x in group),p95_ms=round(times[math.ceil(.95*len(times))-1],1))
groups=[stats([x for x in rows if lo<=x[0]<hi]) for lo,hi in [(0,start),(start,end),(end,math.inf)]]
assert groups[1]['errors']>0 and groups[2]['errors']==0
alerts=[json.loads(x) for x in (d/'alerts').read_text().splitlines()]
events=[a for a in alerts if 'SupportFastBurn' in a['alerts']]
assert [a['status'] for a in events]==['firing','resolved'],events
def offset(a,t):
    return round(dt.datetime.fromisoformat(a['time'].replace('Z','+00:00')).timestamp()-t/1000,2)
def get(path,**query):
    with http.urlopen('http://127.0.0.1:3301/api/datasources/proxy/uid/'+path+'?'+url.urlencode(query),timeout=8) as r:
        return json.load(r)
trace=next(x[3] for x in rows if x[1]==503)
logs=get('logs/loki/api/v1/query_range',query='{service_name="support"} |= "'+trace+'"',start=str(start-2000)+'000000',end=str(end+2000)+'000000')
assert 'upstream_error' in json.dumps(logs['data']['result'])
spans=get('traces/api/traces/'+trace)
assert all(n in json.dumps(spans) for n in ['provider.request','GET /v1/answer'])
burn=get('prom/api/v1/query_range',query='support:burn15s',start=start//1000,end=end//1000,step=2)
peak=max(float(v) for t,v in burn['data']['result'][0]['values'])
report=dict(samples=len(ready),min_ready=2,elapsed_fault_ms=end-start,phases=dict(zip(['baseline','fault','recovery'],groups)),total=stats(rows),page_s=offset(events[0],start),resolved_s=offset(events[1],end),peak_burn=round(peak,2),correlated_trace=trace)
print(json.dumps(report,indent=2))
