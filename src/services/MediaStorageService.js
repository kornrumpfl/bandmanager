// src/services/MediaStorageService.js
// Handles storing and retrieving uploaded images and videos in IndexedDB,
// along with alert history in localStorage.

const DB_NAME = "band_media_db";
const DB_VERSION = 1;
const STORE_NAME = "media_items";
const ALERT_HISTORY_KEY = "band_alert_history";

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("IndexedDB is not supported in this environment"));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getAllMediaFromDB() {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = req.result || [];
        // Map items to include temporary object URLs for blobs if needed
        const processed = items.map((item) => {
          let objectUrl = item.url || "";
          if (item.blob && !objectUrl) {
            try {
              objectUrl = URL.createObjectURL(item.blob);
            } catch (e) {
              console.warn("Failed to create object URL for media item:", item.id, e);
            }
          }
          return {
            ...item,
            objectUrl,
          };
        });
        // Sort newest first
        processed.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(processed);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("Could not read media from IndexedDB:", err);
    return [];
  }
}

export async function saveMediaToDB(fileOrBlob, metadata = {}) {
  const db = await openDatabase();
  const id = `media_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const isVideo = fileOrBlob.type.startsWith("video/") || metadata.type === "video";
  const mediaType = isVideo ? "video" : "image";

  const record = {
    id,
    name: metadata.name || fileOrBlob.name || `Upload_${Date.now()}`,
    type: mediaType,
    mimeType: fileOrBlob.type || (isVideo ? "video/mp4" : "image/jpeg"),
    size: fileOrBlob.size || 0,
    blob: fileOrBlob,
    url: metadata.url || null,
    fit: metadata.fit || "contain",
    createdAt: Date.now(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => {
      let objectUrl = record.url;
      if (record.blob && !objectUrl) {
        try {
          objectUrl = URL.createObjectURL(record.blob);
        } catch (e) {
          console.warn("Could not create object URL:", e);
        }
      }
      resolve({ ...record, objectUrl });
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveMediaUrlToDB(url, name, type = "image", fit = "contain") {
  const db = await openDatabase();
  const id = `media_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const record = {
    id,
    name: name || (type === "video" ? "Web Video" : "Web Image"),
    type,
    mimeType: type === "video" ? "video/mp4" : "image/jpeg",
    size: 0,
    blob: null,
    url,
    fit,
    createdAt: Date.now(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve({ ...record, objectUrl: url });
    req.onerror = () => reject(req.error);
  });
}

export async function deleteMediaFromDB(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

export async function clearAllMediaFromDB() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.clear();
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

// Alert history management
export function getAlertHistory() {
  try {
    const raw = localStorage.getItem(ALERT_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.warn("Failed to read alert history:", err);
    return [];
  }
}

export function saveAlertToHistory(alertItem) {
  try {
    const current = getAlertHistory();
    // Prepend new alert and keep unique up to 20 items
    const filtered = current.filter(
      (a) => a.message !== alertItem.message || a.title !== alertItem.title
    );
    const updated = [
      {
        id: `alert_${Date.now()}`,
        ...alertItem,
        timestamp: Date.now(),
      },
      ...filtered,
    ].slice(0, 20);
    localStorage.setItem(ALERT_HISTORY_KEY, JSON.stringify(updated));
    return updated;
  } catch (err) {
    console.warn("Failed to save alert history:", err);
    return [];
  }
}

export function clearAlertHistory() {
  try {
    localStorage.removeItem(ALERT_HISTORY_KEY);
    return [];
  } catch (err) {
    console.warn("Failed to clear alert history:", err);
    return [];
  }
}
