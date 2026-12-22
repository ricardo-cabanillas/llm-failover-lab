import {setTimeout as sleep} from 'node:timers/promises'
const scenario = process.argv[2] ?? 'restricted'
if (!['outage','restricted','cold','recovered'].includes(scenario)) throw Error('Unknown scenario')
for(let i=0;i<120;i++){
  const response = await fetch('http://127.0.0.1:8080/v1/scenarios/'+scenario)
  if(!response.ok) throw Error(String(response.status))
  if(i%10===0) console.log(i,await response.json())
  else await response.body.cancel()
  await sleep(1000)
}
