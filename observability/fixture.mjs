import http from 'node:http'
import {existsSync} from 'node:fs'
// Local fixture only. No HTTP fault-control endpoint.
http.createServer((req,res)=>{
  if(req.url==='/notify' && req.method==='POST'){
    let data=''
    req.on('data',d=>{data+=d;if(data.length>65536)req.destroy()})
    req.on('end',()=>{
      try {
        const {status,alerts}=JSON.parse(data)
        console.log(JSON.stringify({time:new Date(),status,alerts:alerts.map(a=>a.labels.alertname)}))
        res.end('ok')
      }catch{res.writeHead(400).end()}
    })
    return
  }
  if(req.url!=='/model')return res.writeHead(404).end()
  const fault=existsSync('/tmp/degraded')
  setTimeout(()=>res.writeHead(fault?503:200).end(fault?'busy':'ok'),fault?350:15)
}).listen(8090)
