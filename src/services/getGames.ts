import { ref } from 'vue'
import { addGames } from '../storage/games'
import { SyncError, syncGames, type SyncProblem } from './chesscom'

const problems: Record<SyncProblem, string> = {
  'bad-username': 'Enter your Chess.com username: letters, numbers, - and _ only.',
  'unknown-user': 'Chess.com has no player with this username. Check the spelling.',
  offline: 'Could not reach Chess.com. Check your internet connection and try again.',
  busy: 'Chess.com is busy. Wait a minute, then try again.',
  failed: 'Chess.com did not send the games. Try again later, or paste a game instead.',
}
/** name: the username is the problem. */
export type GetProblem = { text: string; name: boolean }

const count = (n: number) => (n === 1 ? '1 new game' : `${n} new games`)

/** Gets new games from Chess.com. saved runs after each month and once more at the end, when the username is known to be right. */
export function createGetGames(known: () => Set<string>, saved: (username: string, added: number) => unknown) {
  /** Only while the owner waits for it. */
  const busy = ref(false)
  const news = ref('')
  let running: Promise<GetProblem | undefined> | undefined

  async function run(player: string, quiet: boolean): Promise<GetProblem | undefined> {
    let added = 0
    const tell = (text: string) => { if (added || !quiet) news.value = text }
    tell('Getting your games...')
    try {
      await syncGames(player, known(), async (games) => {
        const { added: more } = await addGames(games)
        added += more
        await saved(player, more)
        tell(`${count(added)} so far...`)
      })
      await saved(player, 0)
      tell(added ? count(added) : 'No new games yet')
    } catch (e) {
      tell(added ? count(added) : '')
      const problem = e instanceof SyncError ? e.problem : undefined
      return { text: problem ? problems[problem] : 'The games could not be saved on this device.', name: problem === 'bad-username' || problem === 'unknown-user' }
    }
  }

  /** Quiet: only says something when games arrive. Resolves to the problem, if there was one. */
  async function get(player: string, quiet = false): Promise<GetProblem | undefined> {
    if (busy.value || (quiet && running)) return
    busy.value = !quiet
    // Chess.com wants one request at a time.
    await running
    running = run(player.trim(), quiet)
    try { return await running } finally { running = undefined; if (!quiet) busy.value = false }
  }

  return { busy, news, get }
}
