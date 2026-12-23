import http from 'k6/http'
export const options={scenarios:{steady:{executor:'constant-arrival-rate',rate:20,timeUnit:'1s',duration:'90s',preAllocatedVUs:25}},thresholds:{dropped_iterations:['count==0']}}
export default function(){
  const start=Date.now()
  const r=http.get(__ENV.URL+'/v1/answer',{timeout:'2s'})
  console.log([start,r.status,r.timings.duration,r.status===503?r.json('traceId'):''].join(','))
}
