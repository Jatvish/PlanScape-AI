import { parsePlanScapeProject, type PlanScapeProject } from "./projectFile";
const DATABASE = "planscape-local-project";
const STORE = "projects";
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Local project storage unavailable."));
    request.onblocked = () =>
      reject(new Error("Another browser tab is blocking local storage."));
  });
}
/** One complete working project, including reviewed geometry; no network/account dependency. */
export async function readProjectAutosave(): Promise<PlanScapeProject | null> {
  const db = await openDatabase();
  try {
    const value = await new Promise<unknown>((resolve, reject) => {
      const r = db
        .transaction(STORE, "readonly")
        .objectStore(STORE)
        .get("latest");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return value === undefined ? null : parsePlanScapeProject(value);
  } finally {
    db.close();
  }
}
export async function writeProjectAutosave(
  project: PlanScapeProject,
): Promise<void> {
  const validated = parsePlanScapeProject(project),
    db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(validated, "latest");
      tx.oncomplete = () => resolve();
      tx.onabort = () =>
        reject(tx.error ?? new Error("Local storage write failed."));
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
