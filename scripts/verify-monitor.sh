#!/usr/bin/env bash
set -euo pipefail
[[ $(kubectl config current-context) == kind-rc-failover ]] || exit 2
kubectl -n rc-lab port-forward deployment/lab-monitor 13001:3000 19091:9090 >/dev/null &
pid=$!
trap 'kill "$pid" || true' EXIT
export LAB_PASS=$(kubectl -n rc-lab get secret lab-admin -o jsonpath='{.data.password}' | base64 -d)
curl --retry 5 --retry-connrefused -fsS http://127.0.0.1:13001/api/health
python3 - <<'PY'
import base64,json,os,urllib.request,urllib.parse
token=base64.b64encode(('admin:'+os.environ['LAB_PASS']).encode()).decode()
def get(path):
    req=urllib.request.Request('http://127.0.0.1:13001/api/'+path,headers={'Authorization':'Basic '+token})
    with urllib.request.urlopen(req,timeout=8) as r:
        return json.load(r)
panels=get('dashboards/uid/rc-failover')['dashboard']['panels']
assert len(panels)==4
for panel in panels:
    query=urllib.parse.urlencode({'query':panel['targets'][0]['expr']})
    data=get('datasources/proxy/uid/rc-prom/api/v1/query?'+query)
    assert data['status']=='success'
    values=[r['value'][1] for r in data['data']['result']]
    print(panel['title'],values)
    if panel['id']==1:
        assert values==['2'], 'Expected two healthy scrape targets'
print([(a['labels']['alertname'],a['state']) for a in get('datasources/proxy/uid/rc-prom/api/v1/alerts')['data']['alerts']])
PY
