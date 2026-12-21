import { DEFAULT_PORTFOLIO_DATA, type PortfolioData } from "@/data/defaultPortfolio";

const DATA_STORAGE_KEY = "tech_ugc_portfolio_data_v2";
const SESSION_UNLOCK_KEY = "tech_ugc_owner_session_v1";
const OWNER_TOKEN_KEY = "tech_ugc_owner_token_v1";
const DB_NAME = "tech_ugc_media_db_v1";
const STORE_NAME = "media_blobs";

// ─── Backend-Only Owner Auth (Zero passwords stored in frontend code!) ────────

export async function loginToServer(passcode: string): Promise<boolean> {
  try {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { token?: string };
    if (data.token) {
      sessionStorage.setItem(OWNER_TOKEN_KEY, data.token);
      sessionStorage.setItem(SESSION_UNLOCK_KEY, "1");
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function changePasscodeOnServer(newPasscode: string): Promise<boolean> {
  try {
    const token = sessionStorage.getItem(OWNER_TOKEN_KEY) || "";
    const res = await fetch("/api/passcode", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ passcode: newPasscode }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function isOwnerSessionUnlocked(): boolean {
  try {
    return sessionStorage.getItem(SESSION_UNLOCK_KEY) === "1";
  } catch {
    return false;
  }
}

export function setOwnerSessionUnlocked(unlocked: boolean): void {
  try {
    if (unlocked) {
      sessionStorage.setItem(SESSION_UNLOCK_KEY, "1");
    } else {
      sessionStorage.removeItem(SESSION_UNLOCK_KEY);
    }
  } catch {
    // ignore
  }
}

// ─── Portfolio JSON Persistence ──────────────────────────────────────────────

export function loadPortfolioData(): PortfolioData {
  try {
    const raw = localStorage.getItem(DATA_STORAGE_KEY);
    if (!raw) return DEFAULT_PORTFOLIO_DATA;
    const parsed = JSON.parse(raw) as Partial<PortfolioData>;
    return { ...DEFAULT_PORTFOLIO_DATA, ...parsed };
  } catch {
    return DEFAULT_PORTFOLIO_DATA;
  }
}

export function savePortfolioData(data: PortfolioData): void {
  try {
    localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn("Could not save portfolio data to localStorage:", err);
  }
}

export function resetPortfolioData(): PortfolioData {
  localStorage.removeItem(DATA_STORAGE_KEY);
  return DEFAULT_PORTFOLIO_DATA;
}

// ─── IndexedDB Media Storage (Supports Large Videos & High-Res Images) ────────

function openMediaDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMediaBlob(file: File): Promise<string> {
  const key = `media_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(file, key);
    tx.oncomplete = () => resolve(key);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMediaObjectUrl(fileKey: string): Promise<string | null> {
  if (!fileKey) return null;
  try {
    const db = await openMediaDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(fileKey);
      req.onsuccess = () => {
        const blob = req.result as Blob | undefined;
        if (blob) {
          resolve(URL.createObjectURL(blob));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteMediaBlob(fileKey: string): Promise<void> {
  if (!fileKey) return;
  try {
    const db = await openMediaDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(fileKey);
      tx.oncomplete = () => resolve();
      reqError(tx, resolve);
    });
  } catch {
    // ignore
  }
}

function reqError(tx: IDBTransaction, done: () => void) {
  tx.onerror = () => done();
}

// ─── Optional Backend Sync Helpers (used when served via server.py) ───────────

export async function fetchServerPortfolioData(): Promise<PortfolioData | null> {
  try {
    const res = await fetch(`/api/portfolio?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as Partial<PortfolioData>;
    return { ...DEFAULT_PORTFOLIO_DATA, ...json };
  } catch {
    return null;
  }
}

export async function saveServerPortfolioData(
  data: PortfolioData,
  token: string,
): Promise<boolean> {
  try {
    const res = await fetch("/api/portfolio", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function uploadFileToServer(
  file: File,
  token: string,
): Promise<string | null> {
  try {
    const res = await fetch("/api/upload", {
      method: "POST",
      headers: {
        "X-Filename": encodeURIComponent(file.name),
        "Content-Type": file.type || "application/octet-stream",
        Authorization: `Bearer ${token}`,
      },
      body: file,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { url?: string };
    return json.url || null;
  } catch {
    return null;
  }
}

export async function clearAllMediaBlobs(): Promise<void> {
  try {
    const db = await openMediaDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}
