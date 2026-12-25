// Builds src/enginetest/reference.json: a slow run of the same engine, split over several processes.
// Usage: node scripts/reference.mjs [ms per position] [processes]
import { spawn } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const movetime = Number(process.argv[2] ?? 3000)
const jobs = Number(process.argv[3] ?? Math.max(1, Math.floor(availableParallelism() / 2)))
const root = join(import.meta.dirname, '..')
const uci = readFileSync(join(root, 'src/enginetest/game.ts'), 'utf8').match(/uci = '([^']+)'/)[1].split(' ')
// Copied out because this project is "type": "module" and the engine file is CommonJS.
const dir = mkdtempSync(join(tmpdir(), 'imchess-'))
cpSync(join(root, 'public/engine'), dir, { recursive: true })

const scores = [], depths = []
let next = 0
async function work() {
  const p = spawn(process.execPath, [join(dir, 'stockfish-19-lite-single.js')], { stdio: ['pipe', 'pipe', 'inherit'] })
  const lines = createInterface({ input: p.stdout })[Symbol.asyncIterator]()
  const send = (c) => p.stdin.write(c + '\n')
  const until = async (word, each) => {
    for (;;) {
      const { value, done } = await lines.next()
      if (done) throw new Error('Engine exited early')
      each?.(value)
      if (value.startsWith(word)) return
    }
  }
  send('uci'); await until('uciok')
  while (next <= uci.length) {
    const i = next++
    send('ucinewgame')
    send(`position startpos${i ? ' moves ' + uci.slice(0, i).join(' ') : ''}`)
    send(`go movetime ${movetime}`)
    await until('bestmove', (l) => {
      if (/ (lower|upper)bound/.test(l)) return
      const m = l.match(/^info .*?\bdepth (\d+).*? score (cp|mate) (-?\d+)/)
      if (m) { depths[i] = +m[1]; scores[i] = { type: m[2], value: +m[3] } }
    })
    if (!scores[i]) throw new Error(`No score for position ${i}`)
  }
  p.kill()
}
try {
  await Promise.all(Array.from({ length: jobs }, work))
  writeFileSync(join(root, 'src/enginetest/reference.json'), JSON.stringify({ movetime, scores }) + '\n')
  const d = depths.toSorted((a, b) => a - b)
  console.log(`${scores.length} positions, ${jobs} processes, depth median ${d[d.length >> 1]}, lowest ${d[0]}`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
