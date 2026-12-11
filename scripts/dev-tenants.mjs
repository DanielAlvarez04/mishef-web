/**
 * Arranca el dev server con subdominios de negocio en local.
 *
 * Usa `mishef.localhost` (no `localhost`) a propósito: Chrome guarda las
 * cookies de `Domain=localhost` como host-only y no las comparte con
 * `eggsy.localhost`. Con `.mishef.localhost` sí viajan entre
 * `app.mishef.localhost`, `eggsy.mishef.localhost` y `api.mishef.localhost`.
 *
 * Uso:
 *   npm run dev:tenants
 *   PORT=3101 API_PORT=3002 npm run dev:tenants
 */
import { spawn } from "node:child_process"

const port = process.env.PORT?.trim() || "3000"
const apiPort = process.env.API_PORT?.trim() || "3001"
const baseDomain = "mishef.localhost"
const apiUrl = `http://api.${baseDomain}:${apiPort}/v1`

const env = {
  ...process.env,
  NEXT_PUBLIC_TENANT_DOMAIN: baseDomain,
  NEXT_PUBLIC_API_URL: apiUrl,
  API_URL: apiUrl,
  WEB_ORIGIN: `http://app.${baseDomain}:${port}`,
  COOKIE_DOMAIN: `.${baseDomain}`,
}

console.log(`[dev:tenants] panel:   http://app.${baseDomain}:${port}`)
console.log(`[dev:tenants] negocio: http://<slug>.${baseDomain}:${port}/menu`)
console.log(`[dev:tenants] API:     ${apiUrl}`)
console.log(
  "[dev:tenants] inicia sesión una vez en el panel; la cookie se comparte con los subdominios."
)

const child = spawn("npx", ["next", "dev", "-p", port], {
  stdio: "inherit",
  env,
  shell: process.platform === "win32",
})

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  else process.exit(code ?? 0)
})

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    child.kill(signal)
  })
}
