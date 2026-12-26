import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import vue from '@vitejs/plugin-vue'

/** Writes dist/sw.js with the list of files to keep offline. */
function serviceWorker() {
  let out
  return {
    name: 'imchess-service-worker',
    apply: 'build',
    configResolved(config) { out = join(config.root, config.build.outDir) },
    closeBundle() {
      const hash = (data, type, encoding) => createHash(type).update(data).digest(encoding)
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && !f.name.endsWith('.txt'))
        .map((f) => join(f.parentPath, f.name))
        .sort()
        .map((f) => [f.slice(out.length + 1).replaceAll('\\', '/'), 'sha256-' + hash(readFileSync(f), 'sha256', 'base64')])
      const list = JSON.stringify(files)
      const source = readFileSync(new URL('src/sw.js', import.meta.url), 'utf8')
      const version = hash(source + list, 'sha256', 'hex').slice(0, 12)
      writeFileSync(join(out, 'sw.js'), source.replace('__VERSION__', version).replace('__FILES__', list))
    },
  }
}

export default {
  // Relative base so the build works under https://<user>.github.io/imchess/
  base: './',
  plugins: [vue(), serviceWorker()],
  build: { rolldownOptions: { input: ['index.html', 'engine-test.html'] } },
}
