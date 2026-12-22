import { createLab } from './lab.mjs'
const {server, drain} = createLab()
const host = process.env.LAB_CONTAINER === '1' ? '0.0.0.0' : '127.0.0.1'
server.listen(8080, host, () => console.log('{"event":"listening","port":8080}'))
let stopping = false
function shutdown() {
  if (stopping) return
  stopping = true
  drain()
  console.log('{"event":"draining"}')
  setTimeout(() => server.close(), 3000)
  setTimeout(() => server.closeAllConnections(), 12000).unref()
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
