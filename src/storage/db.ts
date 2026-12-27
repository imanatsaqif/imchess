/** Opens a database with a single store when first used. Returns a function that runs one transaction on it. */
export function database(name: string, storeName: string) {
  let opening: Promise<IDBDatabase> | undefined

  function open(): Promise<IDBDatabase> {
    opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'id' })
      request.onsuccess = () => {
        const db = request.result
        // The browser can close it, for example when site data is cleared; the next call reopens it.
        db.onclose = () => { opening = undefined }
        // Lets a newer version of the app in another tab upgrade the database.
        db.onversionchange = () => { db.close(); opening = undefined }
        resolve(db)
      }
      request.onerror = () => reject(request.error)
    }).catch((e) => { opening = undefined; throw e })
    return opening
  }

  /** Resolves once the whole transaction is stored, not when a single request succeeds. */
  return async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => () => T): Promise<T> {
    const tx = (await open()).transaction(storeName, mode)
    return new Promise((resolve, reject) => {
      tx.onabort = () => reject(tx.error)
      const result = work(tx.objectStore(storeName))
      tx.oncomplete = () => resolve(result())
    })
  }
}
