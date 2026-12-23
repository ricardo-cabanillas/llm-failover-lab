import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createLab} from '../lab.mjs'
import {answer} from './probe.mjs'
test('optional dependency failures do not change process readiness', async t=>{
  const {server,drain}=createLab(()=>{},answer)
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port
  const original=global.fetch
  let fail=true
  const signals=[]
  t.mock.method(global,'fetch',async (url,opts)=>{
    if(url===process.env.PROVIDER_URL)return new Response(fail?'busy':'ok',{status:fail?503:200})
    if(opts?.method==='POST')signals.push(JSON.parse(opts.body))
    return new Response('')
  })
  const bad=await original(base+'/v1/answer')
  assert.equal(bad.status,503)
  const {traceId}=await bad.json()
  assert.match(traceId,/^[0-9a-f]{32}$/)
  assert.equal(signals.length,2)
  assert.equal(signals[0].resourceSpans[0].scopeSpans[0].spans.length,2)
  assert.equal(signals[1].resourceLogs[0].scopeLogs[0].logRecords[0].traceId,traceId)
  for(const signal of signals)assert.ok(JSON.stringify(signal).includes(traceId))
  assert.equal((await original(base+'/readyz')).status,200)
  fail=false
  assert.equal((await original(base+'/v1/answer')).status,200)
  drain()
  assert.notEqual((await original(base+'/v1/answer')).status,200)
})
