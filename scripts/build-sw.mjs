/**
 * Genera `public/sw.js` a partir de `pwa/sw.js` con el BUILD_ID de Next.
 *
 * El navegador solo detecta una versión nueva del service worker cuando
 * cambian los bytes de `sw.js`. Como `public/sw.js` es estático, sin este
 * paso cada deploy reutilizaría el mismo worker y el aviso de actualización
 * nunca aparecería.
 *
 * Se ejecuta después de `next build` (ver `package.json`), cuando
 * `.next/BUILD_ID` ya existe. En Docker, `public/` se copia a la imagen
 * después del build, así que el archivo generado sí se despliega.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"

const root = process.cwd()
const source = join(root, "pwa", "sw.js")
const target = join(root, "public", "sw.js")
const placeholder = "__NP_SW_BUILD__"

async function readBuildId() {
  try {
    const id = (await readFile(join(root, ".next", "BUILD_ID"), "utf8")).trim()
    if (id) return id
  } catch {
    // Sin BUILD_ID (build interrumpido o salida antigua) se usa una marca.
  }

  return new Date().toISOString().replace(/[^0-9A-Za-z]/g, "")
}

const template = await readFile(source, "utf8")

if (!template.includes(placeholder)) {
  throw new Error(
    `[pwa] ${source} no contiene el marcador ${placeholder}; no se puede versionar el service worker.`
  )
}

const buildId = await readBuildId()
const output = template.replaceAll(placeholder, buildId)

await mkdir(dirname(target), { recursive: true })
await writeFile(target, output, "utf8")

console.log(`[pwa] public/sw.js generado (build ${buildId})`)
