import { readSyncFile, writeSyncFile, type SyncData } from '../domain/sync'
import { combineGames, loadGames } from '../storage/games'
import { addEntries, loadLog } from '../storage/log'

export const REPO = 'imchess-data'
const API = 'https://api.github.com'
const FILE = 'imchess.json.gz'
const STORED = 'imchess-sync'

export type DeviceProblem = 'offline' | 'not-a-key' | 'bad-key' | 'no-repo' | 'public' | 'read-only' | 'busy' | 'unreadable' | 'newer' | 'storage' | 'failed'

export class DeviceError extends Error {
  constructor(readonly problem: DeviceProblem) { super(problem) }
}

/** The key, and the GitHub account it belongs to. */
export type Access = { key: string; owner: string }

export function loadAccess(): Access | undefined {
  try {
    const access = JSON.parse(localStorage.getItem(STORED) ?? 'null')
    return access?.key && access.owner ? access : undefined
  } catch { return undefined }
}
export const forgetAccess = () => localStorage.removeItem(STORED)

async function call(key: string, path: string, init: RequestInit = {}, type = 'application/vnd.github+json'): Promise<Response> {
  try {
    return await fetch(API + path, {
      ...init,
      headers: { Accept: type, Authorization: `Bearer ${key}`, 'X-GitHub-Api-Version': '2022-11-28' },
      // GitHub lets browsers reuse an answer for a minute, which would hide a change from the other device.
      cache: 'no-store',
      signal: AbortSignal.timeout(60_000),
    })
  } catch {
    throw new DeviceError('offline')
  }
}

function problemOf(response: Response): DeviceError {
  if (response.status === 401) return new DeviceError('bad-key')
  if (response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after')) return new DeviceError('busy')
  return new DeviceError(response.status === 403 ? 'read-only' : 'failed')
}

/** Reads an answer to the end. A connection lost halfway counts as offline. */
const finish = <T>(body: Promise<T>) => body.catch(() => { throw new DeviceError('offline') })

const repoPath = ({ owner }: Access) => `/repos/${encodeURIComponent(owner)}/${REPO}`

/** Checked before every sync, because the file holds real names and a repository can be made public later. */
async function checkPrivate(access: Access) {
  const response = await call(access.key, repoPath(access))
  if (response.status === 404) throw new DeviceError('no-repo')
  if (!response.ok) throw problemOf(response)
  if ((await finish(response.json())).private !== true) throw new DeviceError('public')
}

/** Checks a pasted or scanned key and finds the account it belongs to. */
export async function checkKey(pasted: string): Promise<Access> {
  const key = pasted.trim()
  // Only this kind of key can be limited to one repository.
  if (!/^github_pat_\w+$/.test(key)) throw new DeviceError('not-a-key')
  const response = await call(key, '/user')
  if (!response.ok) throw problemOf(response)
  const access = { key, owner: (await finish(response.json())).login }
  await checkPrivate(access)
  return access
}

export function keepAccess(access: Access) {
  try { localStorage.setItem(STORED, JSON.stringify(access)) } catch { throw new DeviceError('storage') }
}

const zip = (text: string) => new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob()
const unzip = (data: Blob) => new Response(data.stream().pipeThrough(new DecompressionStream('gzip'))).text()

function toBase64(data: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(data)
  })
}

/** The shared file, and the mark GitHub needs to replace exactly this version of it. */
async function download(access: Access): Promise<{ sha?: string; text?: string }> {
  // The list gives the mark at any file size; asking for the file itself does so only up to 1 MB.
  const list = await call(access.key, `${repoPath(access)}/contents/`)
  // An empty repository also answers 404.
  if (list.status === 404) return {}
  if (!list.ok) throw problemOf(list)
  const files = await finish(list.json())
  if (!Array.isArray(files)) throw new DeviceError('failed')
  const sha = files.find((f) => f.name === FILE)?.sha
  if (!sha) return {}
  const response = await call(access.key, `${repoPath(access)}/git/blobs/${sha}`, {}, 'application/vnd.github.raw+json')
  if (!response.ok) throw problemOf(response)
  const data = await finish(response.blob())
  try { return { sha, text: await unzip(data) } } catch { throw new DeviceError('unreadable') }
}

/** Returns false when another device wrote first. */
async function upload(access: Access, text: string, sha?: string): Promise<boolean> {
  const content = await toBase64(await zip(text))
  const response = await call(access.key, `${repoPath(access)}/contents/${FILE}`, { method: 'PUT', body: JSON.stringify({ message: 'Sync imChess', content, sha }) })
  if (response.status === 409 || response.status === 422) return false
  if (!response.ok) throw problemOf(response)
  return true
}

const stored = <T>(work: Promise<T>) => work.catch(() => { throw new DeviceError('storage') })
const readStored = () => stored(Promise.all([loadGames(), loadLog()]))

/**
 * Brings this device and the shared file to the same state. What arrives is stored before anything is sent,
 * so stopping at any point loses nothing. Returns whether this device got something new.
 */
export async function syncDevice(access: Access, username: string): Promise<{ username: string; changed: boolean }> {
  await checkPrivate(access)
  let changed = false
  for (let attempt = 0; attempt < 4; attempt++) {
    const { sha, text } = await download(access)
    let remote: SyncData | undefined
    let [games, log] = await readStored()
    if (text !== undefined) {
      const read = readSyncFile(text)
      if (typeof read === 'string') throw new DeviceError(read)
      remote = read
      username ||= remote.username
      // Nothing new on either side, which is usual when the app opens.
      if (writeSyncFile({ username: remote.username, games, log }) === text) return { username, changed }
      const known = new Set(log.map((entry) => entry.id))
      await stored(addEntries(remote.log.filter((entry) => !known.has(entry.id))))
      if (await stored(combineGames(remote.games, username))) changed = true
      ;[games, log] = await readStored()
    }
    const next = writeSyncFile({ username: remote?.username || username, games, log })
    if (next === text || (await upload(access, next, sha))) return { username, changed }
    // Two devices that met once should not meet again.
    await new Promise((resolve) => setTimeout(resolve, 300 + Math.random() * 1200))
  }
  throw new DeviceError('busy')
}
