import { openDB } from 'idb';

const DB_NAME = 'PhotoAlbumDB';
const PHOTO_STORE = 'photos';
const BRIEF_STORE = 'briefs';

export async function initDB() {
  return openDB(DB_NAME, 2, {
    upgrade(db, oldVersion) {
      if (!db.objectStoreNames.contains(PHOTO_STORE)) {
        db.createObjectStore(PHOTO_STORE, { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains(BRIEF_STORE)) {
        db.createObjectStore(BRIEF_STORE, { keyPath: 'id' });
      }
    },
  });
}

export async function addPhoto(file, dateTaken) {
  const db = await initDB();
  const tx = db.transaction(PHOTO_STORE, 'readwrite');
  const store = tx.objectStore(PHOTO_STORE);
  
  const photo = {
    blob: file,
    name: file.name,
    type: file.type,
    createdAt: dateTaken || file.lastModified || Date.now(),
    metrics: null // will be populated by worker
  };
  
  const id = await store.add(photo);
  await tx.done;
  return id;
}

export async function updatePhotoMetrics(id, metrics) {
  const db = await initDB();
  const tx = db.transaction(PHOTO_STORE, 'readwrite');
  const store = tx.objectStore(PHOTO_STORE);
  const photo = await store.get(id);
  if (photo) {
    photo.metrics = metrics;
    await store.put(photo);
  }
  await tx.done;
}

export async function getAllPhotos() {
  const db = await initDB();
  const tx = db.transaction(PHOTO_STORE, 'readonly');
  const store = tx.objectStore(PHOTO_STORE);
  return store.getAll();
}

export async function deletePhoto(id) {
  const db = await initDB();
  const tx = db.transaction(PHOTO_STORE, 'readwrite');
  const store = tx.objectStore(PHOTO_STORE);
  await store.delete(id);
  await tx.done;
}

export async function saveClientBrief(brief) {
  const db = await initDB();
  const tx = db.transaction(BRIEF_STORE, 'readwrite');
  const store = tx.objectStore(BRIEF_STORE);
  await store.put({ id: 'latest_brief', ...brief, updatedAt: Date.now() });
  await tx.done;
}

export async function getClientBrief() {
  const db = await initDB();
  const tx = db.transaction(BRIEF_STORE, 'readonly');
  const store = tx.objectStore(BRIEF_STORE);
  return store.get('latest_brief');
}
