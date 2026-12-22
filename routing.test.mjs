import test from 'node:test'
import assert from 'node:assert/strict'
import {simulate} from './routing.mjs'
test('provider outage',()=>assert.deepEqual(simulate({permitted:true}),{publicCache:25,model:60,retry:15}))
test('blocked region',()=>assert.deepEqual(simulate({permitted:false}),{publicCache:25,model:0,retry:75}))
test('no silent coercion',()=>{
  for (const bad of [{faq:101},{capacity:-1},{faq:1.5},{permitted:'false'}]) assert.throws(()=>simulate(bad))
})
test('every request has one outcome',()=>{
  for(let faq=0;faq<=100;faq++) for(let capacity=0;capacity<=100;capacity++) for(const permitted of [true,false]){
    const r=simulate({faq,capacity,permitted})
    assert.equal(r.publicCache+r.model+r.retry,100)
    assert.ok(r.retry>=0 && r.model<=capacity)
    if(!permitted) assert.equal(r.model,0)
  }
})
