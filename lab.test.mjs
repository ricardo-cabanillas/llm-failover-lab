import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createLab } from './lab.mjs'

async function fixture(t) {
  const logs = []
  const {server, drain} = createLab(line => logs.push(JSON.parse(line)))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const get = (path, options) => fetch('http://127.0.0.1:' + server.address().port + path,options)
  return {get, drain, logs}
}
test('HTTP contract across four capacity and policy scenarios', async t => {
  const {get} = await fixture(t)
  for (const [name, expected] of Object.entries({
    outage:[25,60,15], restricted:[25,0,75], cold:[0,60,40], recovered:[25,75,0]
  })) {
    const response = await get('/v1/scenarios/' + name)
    assert.equal(response.status,200)
    const {publicCache, model, retry} = await response.json()
    assert.deepEqual([publicCache,model,retry],expected)
  }
})
test('readiness fails during drain while liveness and metrics survive',async t=>{
  const {get,drain} = await fixture(t)
  assert.equal((await get('/readyz')).status,200)
  drain()
  for(const path of ['/readyz','/v1/scenarios/outage']) assert.equal((await get(path)).status,503)
  assert.equal((await get('/livez')).status,200)
  assert.match(await (await get('/metrics')).text(),/lab_ready 0/)
})
test('invalid input stays out of metric labels and logs',async t=>{
  const {get,logs} = await fixture(t)
  assert.equal((await get('/v1/scenarios/outage?secret=example')).status,404)
  assert.equal((await get('/v1/scenarios/outage',{method:'POST'})).status,405)
  const text = await (await get('/metrics')).text()
  assert.match(text,/lab_invalid_requests_total 2/)
  assert.doesNotMatch(text,/secret/)
  assert.equal(logs.length,0)
})
test('concurrent simulations account for every decision once',async t=>{
  const {get,logs} = await fixture(t)
  await Promise.all(Array.from({length:25},async()=> (await get('/v1/scenarios/outage')).json()))
  const text = await (await get('/metrics')).text()
  assert.match(text,/outcome="retry"} 375\n/)
  assert.equal(logs.length,25)
})
