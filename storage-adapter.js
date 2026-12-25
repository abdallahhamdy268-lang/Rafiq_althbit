/**
 * Rafiq Al-Tathbit v9.0 — Offline-First Storage & Cloud-Ready Sync Outbox Adapter
 * Primary: IndexedDB (rafiq_oasis_db) with automatic localStorage/memory fallback.
 * Every write records an outbox delta so Supabase/Firebase sync can plug in cleanly later.
 */
(function (root) {
  'use strict';

  const DB_NAME = 'rafiq_altathbit_oasis_v9';
  const DB_VERSION = 1;
  const STORE_STATE = 'app_state';
  const STORE_OUTBOX = 'sync_outbox';
  const LS_KEY = 'rafiq_oasis_v9_state';
  const LS_DEVICE_KEY = 'rafiq_oasis_device_id';

  let memoryState = null;
  let memoryOutbox = [];

  function getDeviceId() {
    try {
      let id = root.localStorage && root.localStorage.getItem(LS_DEVICE_KEY);
      if (!id) {
        id = 'dev_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
        if (root.localStorage) root.localStorage.setItem(LS_DEVICE_KEY, id);
      }
      return id;
    } catch (_) {
      return 'dev_sandbox';
    }
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        return reject(new Error('IndexedDB unavailable'));
      }
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(STORE_STATE)) {
            db.createObjectStore(STORE_STATE, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
            db.createObjectStore(STORE_OUTBOX, { keyPath: 'opId' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IDB open error'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async function loadState() {
    try {
      const db = await openDb();
      const result = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_STATE, 'readonly');
        const req = tx.objectStore(STORE_STATE).get('primary');
        req.onsuccess = () => resolve(req.result ? req.result.data : null);
        req.onerror = () => reject(req.error);
      });
      if (result) {
        memoryState = result;
        return result;
      }
    } catch (_) {
      // Fallback to localStorage below
    }

    try {
      const raw = root.localStorage && root.localStorage.getItem(LS_KEY);
      if (raw) {
        memoryState = JSON.parse(raw);
        return memoryState;
      }
    } catch (_) {
      // Sandboxed iframe fallback
    }
    return memoryState;
  }

  async function saveState(state, mutationType) {
    memoryState = state;
    const outboxOp = {
      opId: 'op_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      type: mutationType || 'state_sync',
      deviceId: getDeviceId(),
      updatedAt: new Date().toISOString(),
      synced: false
    };
    memoryOutbox.push(outboxOp);
    if (memoryOutbox.length > 200) memoryOutbox = memoryOutbox.slice(-200);

    try {
      if (root.localStorage) {
        root.localStorage.setItem(LS_KEY, JSON.stringify(state));
      }
    } catch (_) {
      // Ignore quota / sandbox errors
    }

    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction([STORE_STATE, STORE_OUTBOX], 'readwrite');
        tx.objectStore(STORE_STATE).put({ id: 'primary', data: state, updatedAt: outboxOp.updatedAt });
        tx.objectStore(STORE_OUTBOX).put(outboxOp);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {
      // IndexedDB unavailable in restricted iframe; memory/localStorage holds state safely
    }
    return outboxOp;
  }

  async function getPendingSyncCount() {
    try {
      const db = await openDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_OUTBOX, 'readonly');
        const req = tx.objectStore(STORE_OUTBOX).count();
        req.onsuccess = () => resolve(req.result || 0);
        req.onerror = () => resolve(memoryOutbox.length);
      });
    } catch (_) {
      return memoryOutbox.length;
    }
  }

  const StorageAdapter = {
    loadState,
    saveState,
    getPendingSyncCount,
    getDeviceId
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = StorageAdapter;
  } else {
    root.StorageAdapter = StorageAdapter;
  }
})(typeof window !== 'undefined' ? window : globalThis);
