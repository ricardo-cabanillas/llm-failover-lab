import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:8080'
for(const route of ['/livez','/readyz']) assert.equal((await fetch(base + route)).status,200)
const result = await (await fetch(base + '/v1/scenarios/restricted')).json()
assert.deepEqual(result,{scenario:'restricted',demand:100,publicCache:25,model:0,retry:75})
assert.match(await (await fetch(base + '/metrics')).text(),/lab_ready 1/)
console.log('Probes, restricted routing and metrics passed')
