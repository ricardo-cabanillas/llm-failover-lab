import {randomBytes} from 'node:crypto'
const id = n => randomBytes(n).toString('hex')
const ns = ms => String(ms)+'000000'
const startTimeUnixNano = ns(Date.now())
const attr = (key,stringValue)=>({key,value:{stringValue}})
const resource = {attributes:[attr('service.name','support'),attr('service.instance.id',process.env.HOSTNAME)]}
const scope = {name:'rc.support'}
const counts = {ok:0,failed:0}
let pending=0
async function exportSignal(type,items) {
  if (pending>=48) return console.warn('telemetry queue full')
  pending++
  const name={traces:'Spans',logs:'Logs',metrics:'Metrics'}[type]
  try {
    const r=await fetch(process.env.OTEL_ENDPOINT+'/v1/'+type,{
      method:'POST',signal:AbortSignal.timeout(2000),
      headers:{'content-type':'application/json'},
      body:JSON.stringify({['resource'+name]:[{resource,['scope'+name]:[{scope,...items}]}]})
    })
    if(!r.ok) throw Error(String(r.status))
    await r.text()
  }catch(e){ console.warn(type,e.name) }
  finally{pending--}
}
export function startMetrics(){
  setInterval(()=>exportSignal('metrics',{metrics:[{
    name:'support_requests',sum:{aggregationTemporality:2,isMonotonic:true,
    dataPoints:Object.entries(counts).map(([outcome,n])=>({
      attributes:[attr('outcome',outcome)],asInt:String(n),startTimeUnixNano,timeUnixNano:ns(Date.now())
    }))}
  }]}),1000).unref()
}
export async function answer(res){
  const traceId=id(16),spanId=id(8),start=Date.now()
  let outcome='failed',reason='unreachable'
  try{
    const r=await fetch(process.env.PROVIDER_URL,{signal:AbortSignal.timeout(800),redirect:'error'})
    if(r.ok && await r.text()==='ok'){outcome='ok';reason='answered'}
    else reason='upstream_error'
  }catch(e){if(e.name==='TimeoutError')reason='timeout'}
  const end=Date.now(),failed=outcome==='failed'
  counts[outcome]++
  res.writeHead(failed?503:200,{'Content-Type':'application/json','Cache-Control':'no-store'})
  res.end(JSON.stringify({outcome,traceId}))
  const base={traceId,startTimeUnixNano:ns(start),endTimeUnixNano:ns(end),status:{code:failed?2:1}}
  exportSignal('traces',{spans:[
    {...base,spanId,kind:2,name:'GET /v1/answer'},
    {...base,spanId:id(8),parentSpanId:spanId,kind:3,name:'provider.request',attributes:[attr('result',reason)]}
  ]})
  exportSignal('logs',{logRecords:[{traceId,spanId,timeUnixNano:ns(end),severityNumber:failed?17:9,
    body:{stringValue:JSON.stringify({traceId,reason,elapsedMs:end-start})}}]})
}
