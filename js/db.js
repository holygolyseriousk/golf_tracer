// CHANG Golf Shot Tracker Pro v7.6 — IndexedDB Internal DB & Offline-First Persistence
(function () {
    const DB_NAME = 'ChangGolfTrackerDB';
    const DB_VERSION = 1;
    const STORE_NAME = 'app_store';
    const KEY_PREFIX = 'vibe_golf_';

    let dbInstance = null;
    const memoryCache = {};
    let isHydrated = false;

    const nativeGetItem = Storage.prototype.getItem;
    const nativeSetItem = Storage.prototype.setItem;
    const nativeRemoveItem = Storage.prototype.removeItem;
    const nativeClear = Storage.prototype.clear;

    function openDB() {
        return new Promise((resolve, reject) => {
            if (!('indexedDB' in window)) {
                return resolve(null);
            }
            if (dbInstance) return resolve(dbInstance);
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME, { keyPath: 'key' });
                }
            };
            req.onsuccess = (e) => {
                dbInstance = e.target.result;
                resolve(dbInstance);
            };
            req.onerror = (e) => reject(e.target.error || new Error('IndexedDB open failed'));
        });
    }

    async function idbPut(key, value) {
        try {
            const db = await openDB();
            if (!db) return;
            await new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                tx.objectStore(STORE_NAME).put({
                    key,
                    value,
                    updatedAt: new Date().toISOString()
                });
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
        } catch (err) {
            console.warn('[GolfDB] idbPut error:', err);
        }
    }

    async function idbDelete(key) {
        try {
            const db = await openDB();
            if (!db) return;
            await new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                tx.objectStore(STORE_NAME).delete(key);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
        } catch (err) {
            console.warn('[GolfDB] idbDelete error:', err);
        }
    }

    async function idbClear() {
        try {
            const db = await openDB();
            if (!db) return;
            await new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                tx.objectStore(STORE_NAME).clear();
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
        } catch (err) {
            console.warn('[GolfDB] idbClear error:', err);
        }
    }

    async function idbGetAll() {
        try {
            const db = await openDB();
            if (!db) return [];
            return await new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readonly');
                const req = tx.objectStore(STORE_NAME).getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => reject(req.error);
            });
        } catch (err) {
            console.warn('[GolfDB] idbGetAll error:', err);
            return [];
        }
    }

    // Intercept localStorage for vibe_golf_* keys:
    // - Always write to memoryCache + IndexedDB
    // - Safely ignore localStorage QuotaExceededError (IndexedDB holds up to GBs)
    Storage.prototype.setItem = function (key, value) {
        if (this === window.localStorage && typeof key === 'string' && key.startsWith(KEY_PREFIX)) {
            const strVal = String(value);
            memoryCache[key] = strVal;
            idbPut(key, strVal);
            try {
                nativeSetItem.call(this, key, strVal);
            } catch (e) {
                console.warn('[GolfDB] localStorage quota exceeded; safely persisted in IndexedDB:', key);
            }
            return;
        }
        return nativeSetItem.call(this, key, value);
    };

    Storage.prototype.getItem = function (key) {
        if (this === window.localStorage && typeof key === 'string' && key.startsWith(KEY_PREFIX)) {
            if (Object.prototype.hasOwnProperty.call(memoryCache, key)) {
                return memoryCache[key];
            }
        }
        return nativeGetItem.call(this, key);
    };

    Storage.prototype.removeItem = function (key) {
        if (this === window.localStorage && typeof key === 'string' && key.startsWith(KEY_PREFIX)) {
            delete memoryCache[key];
            idbDelete(key);
        }
        return nativeRemoveItem.call(this, key);
    };

    Storage.prototype.clear = function () {
        if (this === window.localStorage) {
            Object.keys(memoryCache).forEach(k => delete memoryCache[k]);
            idbClear();
        }
        return nativeClear.call(this);
    };

    async function initAndHydrate() {
        const rows = await idbGetAll();
        const idbMap = {};
        rows.forEach(r => {
            if (r && r.key) idbMap[r.key] = r.value;
        });

        if (rows.length > 0) {
            // Hydrate memoryCache & localStorage from IndexedDB
            Object.entries(idbMap).forEach(([k, v]) => {
                memoryCache[k] = v;
                try {
                    if (nativeGetItem.call(window.localStorage, k) !== v) {
                        nativeSetItem.call(window.localStorage, k, v);
                    }
                } catch (_) {}
            });
        }

        // Migrate any localStorage keys not yet in IndexedDB (first run after upgrade)
        let migratedCount = 0;
        for (let i = 0; i < window.localStorage.length; i++) {
            const k = window.localStorage.key(i);
            if (k && k.startsWith(KEY_PREFIX) && !Object.prototype.hasOwnProperty.call(idbMap, k)) {
                const v = nativeGetItem.call(window.localStorage, k);
                if (v !== null) {
                    memoryCache[k] = v;
                    await idbPut(k, v);
                    migratedCount++;
                }
            }
        }

        isHydrated = true;
        return {
            connected: !!dbInstance,
            restoredKeys: rows.length,
            migratedKeys: migratedCount
        };
    }

    async function getStorageStats() {
        const rows = await idbGetAll();
        let totalBytes = 0;
        rows.forEach(r => {
            if (r && typeof r.value === 'string') {
                totalBytes += new Blob([r.value]).size;
            }
        });
        return {
            connected: !!dbInstance,
            hydrated: isHydrated,
            keyCount: rows.length,
            kb: (totalBytes / 1024).toFixed(1)
        };
    }

    window.GolfDB = {
        initAndHydrate,
        getStorageStats,
        clear: idbClear,
        isConnected: () => !!dbInstance
    };
})();
