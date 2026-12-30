import { newRallyId } from '../domain/scoring';

/**
 * Stockage des vidéos dans l'espace privé de l'app (IndexedDB), séparé des matchs :
 * aucune vidéo n'est liée à un match ou à un compte, et chacune se supprime librement.
 * Les vidéos sont écrites par morceaux pendant l'enregistrement, pour ne pas les garder en mémoire.
 */
export interface VideoMeta {
  id: string;
  name: string;
  createdAt: number;
  mime: string;
  /** octets déjà écrits */
  size: number;
  /** secondes (0 tant que l'enregistrement n'est pas terminé) */
  durationS: number;
  chunks: number;
  /** false si l'enregistrement a été interrompu (fermeture de l'app, stockage plein…) */
  complete: boolean;
}

interface ChunkRecord {
  videoId: string;
  index: number;
  blob: Blob;
}

const DB_NAME = 'badminton-videos';
const META = 'videos';
const CHUNKS = 'chunks';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(META, { keyPath: 'id' });
      req.result.createObjectStore(CHUNKS, { keyPath: ['videoId', 'index'] });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

const request = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

const complete = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Écriture annulée (stockage plein ?)'));
  });

export const isVideoStorageAvailable = () => typeof indexedDB !== 'undefined';

export async function createVideo(name: string, mime: string): Promise<VideoMeta> {
  const meta: VideoMeta = {
    id: newRallyId(),
    name,
    createdAt: Date.now(),
    mime,
    size: 0,
    durationS: 0,
    chunks: 0,
    complete: false,
  };
  const db = await openDb();
  const tx = db.transaction(META, 'readwrite');
  tx.objectStore(META).put(meta);
  await complete(tx);
  return meta;
}

/** Écrit un morceau et met à jour les infos de la vidéo dans la même transaction. */
export async function appendChunk(meta: VideoMeta, blob: Blob): Promise<VideoMeta> {
  const next: VideoMeta = { ...meta, chunks: meta.chunks + 1, size: meta.size + blob.size };
  const db = await openDb();
  const tx = db.transaction([META, CHUNKS], 'readwrite');
  tx.objectStore(CHUNKS).put({ videoId: meta.id, index: meta.chunks, blob } satisfies ChunkRecord);
  tx.objectStore(META).put(next);
  await complete(tx);
  return next;
}

export async function finishVideo(meta: VideoMeta, durationS: number): Promise<VideoMeta> {
  const next: VideoMeta = { ...meta, durationS, complete: true };
  const db = await openDb();
  const tx = db.transaction(META, 'readwrite');
  tx.objectStore(META).put(next);
  await complete(tx);
  return next;
}

export async function listVideos(): Promise<VideoMeta[]> {
  const db = await openDb();
  const all = await request(db.transaction(META).objectStore(META).getAll() as IDBRequest<VideoMeta[]>);
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getVideoMeta(id: string): Promise<VideoMeta | undefined> {
  const db = await openDb();
  return request(db.transaction(META).objectStore(META).get(id) as IDBRequest<VideoMeta | undefined>);
}

/** Reconstitue la vidéo à partir de ses morceaux. */
export async function loadVideoBlob(id: string): Promise<Blob | null> {
  const meta = await getVideoMeta(id);
  if (!meta) return null;
  const db = await openDb();
  const records = await request(
    db
      .transaction(CHUNKS)
      .objectStore(CHUNKS)
      .getAll(IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER])) as IDBRequest<ChunkRecord[]>,
  );
  return new Blob(
    records.sort((a, b) => a.index - b.index).map((r) => r.blob),
    { type: meta.mime },
  );
}

/** Supprime la vidéo et tous ses morceaux. */
export async function deleteVideo(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([META, CHUNKS], 'readwrite');
  tx.objectStore(CHUNKS).delete(IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]));
  tx.objectStore(META).delete(id);
  await complete(tx);
}

export interface StorageInfo {
  usage: number;
  quota: number;
  persisted: boolean;
}

export async function storageInfo(): Promise<StorageInfo> {
  const est = (await navigator.storage?.estimate?.()) ?? {};
  const persisted = (await navigator.storage?.persisted?.()) ?? false;
  return { usage: est.usage ?? 0, quota: est.quota ?? 0, persisted };
}

/** Demande au navigateur de ne pas effacer ces données automatiquement. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
