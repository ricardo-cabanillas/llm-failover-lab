import test from 'node:test'
import assert from 'node:assert/strict'
import {request} from 'node:http'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {simulate} from './routing.mjs'
import {createLab} from './lab.mjs'

test('missing model permission permits public hits only',()=>{
  for(const opts of [{},{permitted:undefined},{permitted:false}]){
    assert.deepEqual(simulate(opts),{publicCache:25,model:0,retry:75})
  }
  for(const permitted of [null,1,0,'true',{}]) assert.throws(()=>simulate({permitted}),TypeError)
})

test('HTTP input cannot override a restricted scenario or enter logs',async t=>{
  const lines=[]
  const {server}=createLab(line=>lines.push(line))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const base='http://127.0.0.1:'+server.address().port
  const path='/v1/scenarios/restricted'
  const body=JSON.stringify({permitted:true})
  const status=await new Promise((resolve,reject)=>{
    const req=request(base+path,{method:'GET',headers:{'Content-Length':Buffer.byteLength(body)}},r=>{
      r.resume()
      resolve(r.statusCode)
    })
    req.on('error',reject)
    req.end(body)
  })
  assert.equal(status,400)
  assert.equal((await fetch(base+path+'?permitted=true')).status,404)
  const result=await fetch(base+path,{headers:{Authorization:'Bearer dummy-test-marker'}})
  assert.equal(result.headers.get('cache-control'),'no-store')
  assert.equal((await result.json()).model,0)
  assert.equal(lines.length,1)
  assert.deepEqual(Object.keys(JSON.parse(lines[0])).sort(),['event','model','publicCache','retry','scenario'])
  assert.doesNotMatch(lines.join('')+await (await fetch(base+'/metrics')).text(),/dummy-test-marker|permitted/)
})

test('CI actions and base image have immutable references',()=>{
  const workflow=readFileSync('.github/workflows/verify.yml','utf8')
  const refs=Array.from(workflow.matchAll(/uses:\s+(\S+)/g),m=>m[1])
  assert.ok(refs.length>=4)
  for(const ref of refs) assert.match(ref,/@[a-f0-9]{40}$/)
  assert.match(readFileSync('Dockerfile','utf8'),/^FROM \S+@sha256:[a-f0-9]{64}$/m)
})
