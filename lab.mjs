import { createServer } from 'node:http'
import { simulate } from './routing.mjs'

const scenarios = {
  outage: { permitted: true },
  restricted: { permitted: false },
  cold: { faq: 0, permitted: true },
  recovered: { capacity: 100, permitted: true }
}

export function createLab(log = console.log, answer) {
  let ready = true
  const totals = new Map(Object.keys(scenarios).map(name =>
    [name, { publicCache: 0, model: 0, retry: 0 }]))
  let invalid = 0
  function metrics() {
    const lines = [
      '# HELP lab_ready Whether this process accepts simulations.',
      '# TYPE lab_ready gauge', 'lab_ready ' + Number(ready),
      '# HELP lab_invalid_requests_total Invalid API requests.',
      '# TYPE lab_invalid_requests_total counter', 'lab_invalid_requests_total ' + invalid,
      '# HELP lab_decisions_total Synthetic routing decisions, not HTTP requests.',
      '# TYPE lab_decisions_total counter'
    ]
    for (const [scenario, counts] of totals) {
      for (const [outcome, value] of Object.entries(counts)) {
        lines.push('lab_decisions_total{scenario="' + scenario + '",outcome="' + outcome + '"} ' + value)
      }
    }
    return lines.join('\n') + '\n'
  }
  const server = createServer({maxHeaderSize: 8192, requestTimeout: 10000, headersTimeout: 5000}, (req, res) => {
    const send = (code, body, format = 'application/json') => {
      res.writeHead(code, { 'content-type': format, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
      res.end(typeof body === 'string' ? body : JSON.stringify(body))
    }
    if (req.method !== 'GET') {
      invalid++
      res.setHeader('allow', 'GET')
      return send(405, {error: 'GET only'})
    }
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] ?? 0) !== 0) {
      invalid++
      res.setHeader('connection', 'close')
      return send(400, {error: 'Request bodies are not accepted'})
    }
    if (req.url === '/livez') return send(200, {live:true})
    if (req.url === '/readyz') return send(ready ? 200 : 503, {ready})
    if (req.url === '/metrics') return send(200, metrics(), 'text/plain; version=0.0.4; charset=utf-8')
    if (answer && req.url === '/v1/answer' && ready) return answer(res)
    const scenario = /^\/v1\/scenarios\/([a-z]+)$/.exec(req.url)?.[1]
    if (!totals.has(scenario)) {
      invalid++
      return send(404, {error:'Unknown scenario or route'})
    }
    if (!ready) return send(503, {error:'Draining'})
    const result = simulate(scenarios[scenario])
    const counts = totals.get(scenario)
    for (const key of Object.keys(result)) counts[key] += result[key]
    log(JSON.stringify({event:'simulation',scenario,...result}))
    return send(200, {scenario, demand:100, ...result})
  })
  return {server, drain: () => { ready = false }}
}
