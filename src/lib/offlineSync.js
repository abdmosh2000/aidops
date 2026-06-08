// IndexedDB wrapper for offline-first support
const DB_NAME = 'aidops_offline'
const DB_VERSION = 1
const STORES = ['inventory', 'locations', 'pending_sync']

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = (e) => {
      const db = e.target.result
      STORES.forEach(store => {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: 'id' })
        }
      })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function saveLocally(store, data) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite')
    const s = tx.objectStore(store)
    const items = Array.isArray(data) ? data : [data]
    items.forEach(item => s.put(item))
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => reject(tx.error)
  })
}

export async function getLocally(store) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly')
    const s = tx.objectStore(store)
    const request = s.getAll()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function queueSync(action) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pending_sync', 'readwrite')
    const s = tx.objectStore('pending_sync')
    s.put({ id: Date.now().toString(), ...action, createdAt: new Date().toISOString() })
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => reject(tx.error)
  })
}

export async function getPendingSync() {
  return getLocally('pending_sync')
}

export async function clearSynced(id) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pending_sync', 'readwrite')
    tx.objectStore('pending_sync').delete(id)
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => reject(tx.error)
  })
}

export const isOnline = () => navigator.onLine
