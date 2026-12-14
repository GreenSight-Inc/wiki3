// The silent SMTP host of the mail failure checks. It accepts every connection on port 2600 and never
// writes a byte, so a mail send there runs into its timeout. Port 2599 has no listener, so the kernel
// refuses a connection there at once.
//
// It runs as the `silent` service of the stack, and in the suite process itself in the fallback
// without Docker (dev/e2e/lib/fallback.mjs), where it binds 127.0.0.1 only.
import net from 'node:net'

export const SILENT_PORT = 2600
export const CLOSED_PORT = 2599

export function startSilent(host = '0.0.0.0') {
  const sockets = new Set()
  const server = net.createServer((socket) => {
    sockets.add(socket)
    socket.on('data', () => {})
    socket.on('error', () => {})
    socket.on('close', () => sockets.delete(socket))
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(SILENT_PORT, host, () => {
      resolve({
        close: () =>
          new Promise((done) => {
            for (const socket of sockets) socket.destroy()
            server.close(() => done())
          })
      })
    })
  })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const host = process.argv[2] ?? '0.0.0.0'
  await startSilent(host)
  console.info(
    `[e2e] The silent server listens on ${host}:${SILENT_PORT}. Port ${CLOSED_PORT} stays closed.`
  )
}
