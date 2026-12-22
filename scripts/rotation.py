"""Local integration test. Bootstrap, rotation and consumer roles share a test process."""
import base64
import json
import os
import secrets
import sys
import urllib.request as http
from urllib.error import HTTPError

opener = http.build_opener(http.ProxyHandler({}), type("NoRedirect", (http.HTTPRedirectHandler,), {
    "redirect_request": lambda *args: None
})())
grafana = "http://127.0.0.1:13002/api/"
vault = os.environ["VAULT_LOCAL"] + "/v1/"
if not vault.startswith("http://127.0.0.1:") or not vault.split(":")[-1][:-4].isdigit():
    raise RuntimeError("Loopback Vault required")
admin = "Basic " + base64.b64encode(b"admin:" + sys.stdin.buffer.read()).decode()
root = os.environ.pop("VAULT_DEV_ROOT_TOKEN_ID")

def call(url, auth, method="GET", body=None, expected=(200, 204)):
    header = "X-Vault-Token" if url.startswith(vault) else "Authorization"
    payload = None if body is None else json.dumps(body).encode()
    req = http.Request(url, payload, {header: auth, "Content-Type": "application/json"}, method=method)
    try:
        with opener.open(req, timeout=6) as response:
            status, data = response.status, response.read()
    except HTTPError as exc:
        status, data = exc.code, b""
    if status not in expected:
        raise RuntimeError(f"Unexpected HTTP status {status} on {method}")
    return json.loads(data) if data else {}

def verify(key, status=200):
    call(grafana+"dashboards/uid/rc-failover", "Bearer "+key, expected=(status,))

path = "secret/data/lab/dashboard"
call(vault+"sys/policies/acl/dashboard-reader", root, "PUT",
     {"policy": 'path "'+path+'" { capabilities = ["read"] }'})
reader = call(vault+"auth/token/create", root, "POST", {
    "policies":["dashboard-reader"], "no_default_policy":True, "ttl":"3m", "renewable":False
})["auth"]["client_token"]
call(vault+path, reader, "POST", {"data":{}}, (403,))
call(vault+"secret/data/lab/other", reader, expected=(403,))
print("Reader denied writes and unrelated paths (403)")

def publish(key, version):
    call(vault+path, root, "POST", {"options":{"cas":version}, "data":{"token":key}})

def consume():
    key = call(vault+path,reader)["data"]["data"]["token"]
    verify(key)

account = call(grafana+"serviceaccounts",admin,"POST",
               {"name":"drill-"+secrets.token_hex(5),"role":"Viewer"}, (200,201))
account_url = grafana+"serviceaccounts/"+str(account["id"])
try:
    def issue(name):
        return call(account_url+"/tokens",admin,"POST",{"name":name,"secondsToLive":300},(200,201))
    old = issue("initial")
    publish(old["key"],0)
    consume()
    new = issue("next")
    verify(new["key"])
    publish(new["key"],1)
    consume()
    print("Viewer dashboard reads succeeded before and after KV v2 rotation")
    call(vault+path,root,"POST",{"options":{"cas":1},"data":{"token":"stale"}},(400,))
    print("Stale version rejected (400)")
    call(account_url+"/tokens/"+str(old["id"]),admin,"DELETE")
    verify(old["key"],401)
    call(vault+"secret/destroy/lab/dashboard",root,"PUT",{"versions":[1]})
    consume()
    print("Revoked token rejected (401), version 1 destroyed, current token accepted (200)")
finally:
    call(account_url,admin,"DELETE")
    call(vault+"auth/token/revoke",root,"POST",{"token":reader})
    print("Test account and reader token removed")
