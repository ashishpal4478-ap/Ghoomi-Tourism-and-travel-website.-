const fs = require('fs')
const net = require('net')
const path = require('path')
const { spawn } = require('child_process')
const test = require('node:test')
const assert = require('node:assert/strict')

const FRONTEND_DIR = path.resolve(__dirname, '../../frontend')
const NEXT_BIN = path.join(FRONTEND_DIR, 'node_modules', 'next', 'dist', 'bin', 'next')
const HAS_BUILD = fs.existsSync(path.join(FRONTEND_DIR, '.next', 'BUILD_ID'))

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      srv.close(() => resolve(port))
    })
  })
}

async function waitForServer(baseUrl, child, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Next.js server exited prematurely with code ${child.exitCode}`)
    }
    try {
      const res = await fetch(`${baseUrl}/login`, { redirect: 'manual' })
      if (res.status >= 200 && res.status < 500) {
        return
      }
    } catch {
      // Server not listening yet
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error('Timed out waiting for Next.js production server')
}

test(
  'SEC-006 Runtime: Next.js production server emits CSP/security headers and enforces server-side route redirects',
  { skip: !HAS_BUILD },
  async (t) => {
    const port = await getFreePort()
    const baseUrl = `http://127.0.0.1:${port}`

    const child = spawn(process.execPath, [NEXT_BIN, 'start', '-H', '127.0.0.1', '-p', String(port)], {
      cwd: FRONTEND_DIR,
      env: { ...process.env, NODE_ENV: 'production' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    t.after(async () => {
      if (child.exitCode === null) {
        child.kill('SIGTERM')
        await new Promise((resolve) => {
          const timer = setTimeout(() => {
            if (child.exitCode === null) child.kill('SIGKILL')
            resolve()
          }, 3000)
          child.once('exit', () => {
            clearTimeout(timer)
            resolve()
          })
        })
      }
    })

    await waitForServer(baseUrl, child)

    // 1. Live security headers check on /login
    const loginRes = await fetch(`${baseUrl}/login`, { redirect: 'manual' })
    assert.equal(loginRes.status, 200)

    const csp = loginRes.headers.get('content-security-policy') || ''
    assert.ok(csp.includes("default-src 'self'"))
    assert.ok(csp.includes("frame-ancestors 'none'"))
    assert.ok(csp.includes("object-src 'none'"))
    assert.ok(csp.includes("base-uri 'self'"))
    assert.ok(csp.includes("form-action 'self' https://accounts.google.com"))
    assert.equal(loginRes.headers.get('x-frame-options'), 'DENY')
    assert.equal(loginRes.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(loginRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin')
    assert.equal(loginRes.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()')
    assert.equal(loginRes.headers.get('strict-transport-security'), 'max-age=31536000; includeSubDomains')

    // 2. Unauthenticated protected routes must redirect (307) to /login at server boundary
    for (const protectedPath of ['/dashboard', '/profile']) {
      const res = await fetch(`${baseUrl}${protectedPath}`, { redirect: 'manual' })
      assert.equal(res.status, 307, `Expected 307 redirect for unauthenticated ${protectedPath}`)
      const location = res.headers.get('location') || ''
      assert.ok(location.endsWith('/login'), `Expected redirect to /login, got: ${location}`)
      assert.equal(res.headers.get('x-frame-options'), 'DENY')
      assert.ok((res.headers.get('content-security-policy') || '').includes("default-src 'self'"))
    }

    // 3. Request carrying session cookie passes middleware gate to serve shell (200)
    const authedShell = await fetch(`${baseUrl}/dashboard`, {
      redirect: 'manual',
      headers: { Cookie: 'ghoomi_session=runtime-test-cookie' },
    })
    assert.equal(authedShell.status, 200)
    assert.equal(authedShell.headers.get('x-frame-options'), 'DENY')
  }
)
