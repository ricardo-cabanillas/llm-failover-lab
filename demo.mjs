import {simulate} from './routing.mjs'
console.table({
  outage: simulate({permitted:true}),
  restrictedRegion: simulate({permitted:false}),
  coldCache: simulate({faq:0,permitted:true}),
  recovered: simulate({capacity:100,permitted:true})
})
