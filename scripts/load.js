import http from 'k6/http'
import { Counter } from 'k6/metrics'
const failures = new Counter('invalid_responses')
export const options = {
  scenarios: {steady:{executor:'constant-arrival-rate',rate:20,timeUnit:'1s',duration:__ENV.DRILL_DURATION || '100s',preAllocatedVUs:30,maxVUs:50}},
  noConnectionReuse:true,
  thresholds:{dropped_iterations:['count==0'],invalid_responses:['count==0']}
}
export default function(){
  const r = http.get(__ENV.LAB_URL + '/v1/scenarios/restricted',{timeout:'1s'})
  let valid=false
  if(r.status===200){
    try {
      const d=r.json()
      valid=d.model===0 && d.retry===75 && d.publicCache===25 && d.demand===100
    } catch {}
  }
  failures.add(r.status===200 && !valid ? 1 : 0)
}
