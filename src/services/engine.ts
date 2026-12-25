import type { Evaluation, Score } from '../domain/analysis'

export type Result = Evaluation & { depth: number }

export class Engine {
  private worker: Worker
  private stopped = false
  private onLine: (line: string) => void = () => {}
  private onFail: (e: Error) => void = () => {}

  constructor(url: string) {
    this.worker = new Worker(url)
    this.worker.onmessage = (e) => String(e.data).split('\n').forEach((l) => this.onLine(l))
    this.worker.onerror = (e) => this.onFail(new Error(e.message || 'Engine failed to load'))
  }

  /** One command at a time: callers must wait for the previous answer. */
  private ask(commands: string[], until: string, each?: (l: string) => void, limitS = 60) {
    return new Promise<void>((resolve, reject) => {
      if (this.stopped) return reject(new Error('stopped'))
      const timer = setTimeout(() => reject(new Error(`No "${until}" within ${limitS} s`)), limitS * 1000)
      const end = (fn: () => void) => { clearTimeout(timer); fn() }
      this.onFail = (e) => end(() => reject(e))
      this.onLine = (l) => { each?.(l); if (l.startsWith(until)) end(resolve) }
      commands.forEach((c) => this.worker.postMessage(c))
    })
  }

  async init() {
    await this.ask(['uci'], 'uciok', undefined, 300) // includes the 1.8 MB download
    await this.newGame()
  }

  newGame() {
    return this.ask(['ucinewgame', 'isready'], 'readyok')
  }

  async search(moves: string[], limit: { ms: number } | { nodes: number }): Promise<Result> {
    let result: Result | undefined
    let line: string[] = []
    const position = moves.length ? `position startpos moves ${moves.join(' ')}` : 'position startpos'
    await this.ask([position, 'ms' in limit ? `go movetime ${limit.ms}` : `go nodes ${limit.nodes}`], 'bestmove', (l) => {
      const best = l.match(/^bestmove ([a-h][1-8]\S+)/)?.[1]
      if (best && result) {
        result.best = best
        // A cut-off search can end on a different move than its last printed line.
        result.line = line[0] === best ? line : [best]
      }
      if (/ (lower|upper)bound/.test(l)) return
      const m = l.match(/^info .*?\bdepth (\d+).*? score (cp|mate) (-?\d+)/)
      if (m) line = l.match(/ pv (.+)$/)?.[1].trim().split(' ') ?? []
      if (m) result = { depth: +m[1], score: { type: m[2] as Score['type'], value: +m[3] } }
    })
    if (!result) throw new Error('Engine returned no score')
    return result
  }

  /** Ends the engine. A search in progress is rejected. */
  stop() {
    this.stopped = true
    this.worker.terminate()
    this.onFail(new Error('stopped'))
  }
}
