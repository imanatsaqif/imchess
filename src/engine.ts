import type { Score } from './scoring'

export type Result = { score: Score; depth: number }

export class Engine {
  private worker: Worker
  private onLine: (line: string) => void = () => {}
  private onFail: (e: Error) => void = () => {}

  constructor(url: string) {
    this.worker = new Worker(url)
    this.worker.onmessage = (e) => String(e.data).split('\n').forEach((l) => this.onLine(l))
    this.worker.onerror = (e) => this.onFail(new Error(e.message || 'Engine failed to load'))
  }

  private ask(commands: string[], until: string, each?: (l: string) => void, limitS = 60) {
    return new Promise<void>((resolve, reject) => {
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

  async search(moves: string[], ms: number): Promise<Result> {
    let result: Result | undefined
    const position = moves.length ? `position startpos moves ${moves.join(' ')}` : 'position startpos'
    await this.ask([position, `go movetime ${ms}`], 'bestmove', (l) => {
      if (/ (lower|upper)bound/.test(l)) return
      const m = l.match(/^info .*?\bdepth (\d+).*? score (cp|mate) (-?\d+)/)
      if (m) result = { depth: +m[1], score: { type: m[2] as Score['type'], value: +m[3] } }
    })
    if (!result) throw new Error('Engine returned no score')
    return result
  }

  stop() { this.worker.terminate() }
}
