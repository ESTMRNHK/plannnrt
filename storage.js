/**
 * storage.js
 * Persistence layer using IndexedDB or localStorage fallback.
 * Provides a clean API for CRUD operations, export, and import.
 */

// Global App Data State (in-memory)
export const appState = {
    events: [],
    notes: [],
    files: [],
    settings: { theme: 'light', lastSync: null }
};

const DB_NAME = 'MyPlannerDB';
const DB_VERSION = 1;
const STORE_EVENTS = 'events';
const STORE_NOTES = 'notes';
const STORE_FILES = 'files';

let db = null;

/**
 * IndexedDB Wrapper: Connects to and initializes the database.
 * @returns {Promise<IDBDatabase>}
 */
async function connectDB() {
    return new Promise((resolve, reject) => {
        if (db) {
            return resolve(db);
        }

        if (!window.indexedDB) {
            console.warn("IndexedDB not supported. Falling back to localStorage for settings only.");
            return reject(new Error("IndexedDB not supported."));
        }

        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = (event) => {
            console.error("IndexedDB connection error:", event.target.error);
            reject(event.target.error);
        };

        request.onupgradeneeded = (event) => {
            const dbRef = event.target.result;
            // Create object stores if they don't exist
            if (!dbRef.objectStoreNames.contains(STORE_EVENTS)) {
                dbRef.createObjectStore(STORE_EVENTS, { keyPath: 'id' });
            }
            if (!dbRef.objectStoreNames.contains(STORE_NOTES)) {
                dbRef.createObjectStore(STORE_NOTES, { keyPath: 'id' });
            }
            // Store for files (Blobs/File metadata)
            if (!dbRef.objectStoreNames.contains(STORE_FILES)) {
                dbRef.createObjectStore(STORE_FILES, { keyPath: 'id' });
            }
        };

        request.onsuccess = (event) => {
            db = event.target.result;
            resolve(db);
        };
    });
}

/**
 * Generic IndexedDB transaction wrapper.
 * @param {string} storeName - The name of the object store.
 * @param {string} mode - 'readonly' or 'readwrite'.
 * @param {function(IDBObjectStore): IDBRequest} operation - Function that performs the IDB operation.
 * @returns {Promise<any>}
 */
async function executeTransaction(storeName, mode, operation) {
    try {
        const dbInstance = await connectDB();
        const transaction = dbInstance.transaction(storeName, mode);
        const store = transaction.objectStore(storeName);

        return new Promise((resolve, reject) => {
            const request = operation(store);

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);

            transaction.onerror = () => reject(transaction.error);
            transaction.onabort = () => reject(new Error('Transaction aborted.'));
        });
    } catch (error) {
        console.error(`IndexedDB transaction failed for ${storeName} (${mode}):`, error);
        throw error;
    }
}

// ----------------------------------------------------------------
// Public API
// ----------------------------------------------------------------

/**
 * Loads all data (events, notes, files, settings) into the in-memory state.
 * @returns {Promise<void>}
 */
export async function loadInitialData() {
    try {
        // Load main data stores
        appState.events = await executeTransaction(STORE_EVENTS, 'readonly', (store) => store.getAll());
        appState.notes = await executeTransaction(STORE_NOTES, 'readonly', (store) => store.getAll());
        appState.files = await executeTransaction(STORE_FILES, 'readonly', (store) => store.getAll());
    } catch (e) {
        console.error("Failed to load data from IndexedDB. Starting with empty state.", e);
        // Fallback: If IndexedDB fails, the state remains empty.
    }

    // Load settings from localStorage (simple key/value is fine here)
    try {
        const storedTheme = localStorage.getItem('plannerTheme');
        if (storedTheme) {
            appState.settings.theme = storedTheme;
        }
        // Apply theme immediately
        document.body.setAttribute('data-theme', appState.settings.theme);

    } catch (e) {
        console.warn("localStorage is unavailable or failed to load settings.");
    }
}

/**
 * Saves an item to the correct IndexedDB store and updates in-memory state.
 * @param {('event'|'note'|'file')} type - The type of item.
 * @param {object} item - The item object to save.
 * @returns {Promise<object>} - The saved item.
 */
export async function saveItem(type, item) {
    let storeName;
    let stateArray;

    switch (type) {
        case 'event': storeName = STORE_EVENTS; stateArray = appState.events; break;
        case 'note': storeName = STORE_NOTES; stateArray = appState.notes; item.updatedAt = dayjs().toISOString(); break;
        case 'file': storeName = STORE_FILES; stateArray = appState.files; break;
        default: throw new Error(`Unknown item type: ${type}`);
    }

    // 1. Persist to IndexedDB
    const savedItem = await executeTransaction(storeName, 'readwrite', (store) => store.put(item));

    // 2. Update In-Memory State
    const index = stateArray.findIndex(i => i.id === item.id);
    if (index > -1) {
        stateArray[index] = item; // Update existing
    } else {
        stateArray.push(item); // Add new
    }

    return savedItem;
}

/**
 * Deletes an item from IndexedDB and the in-memory state.
 * @param {('event'|'note'|'file')} type - The type of item.
 * @param {string} id - The ID of the item to delete.
 * @returns {Promise<object>} - The deleted item (for Undo).
 */
export async function deleteItem(type, id) {
    let storeName;
    let stateArray;

    switch (type) {
        case 'event': storeName = STORE_EVENTS; stateArray = appState.events; break;
        case 'note': storeName = STORE_NOTES; stateArray = appState.notes; break;
        case 'file': storeName = STORE_FILES; stateArray = appState.files; break;
        default: throw new Error(`Unknown item type: ${type}`);
    }

    const itemIndex = stateArray.findIndex(i => i.id === id);
    if (itemIndex === -1) return null;
    const deletedItem = stateArray[itemIndex];

    // 1. Persist to IndexedDB
    await executeTransaction(storeName, 'readwrite', (store) => store.delete(id));

    // 2. Update In-Memory State
    stateArray.splice(itemIndex, 1);

    // 3. Special handling for files: Revoke Blob URLs if they exist
    if (type === 'file' && deletedItem.data instanceof Blob && deletedItem.url) {
        URL.revokeObjectURL(deletedItem.url);
    }

    return deletedItem;
}

/**
 * Saves application settings to localStorage.
 * @param {object} settings - The settings object to save.
 */
export function saveSettings(settings) {
    Object.assign(appState.settings, settings);
    if (settings.theme) {
        localStorage.setItem('plannerTheme', settings.theme);
        document.body.setAttribute('data-theme', settings.theme);
    }
}

/**
 * Exports the full application state as a JSON Blob.
 * @returns {object} - The full application state object.
 */
export function exportState() {
    // Note: IndexedDB doesn't store URL.createObjectURL, so we skip file blobs for export.
    // In a real app, this would export file references/IDs that the server could restore.
    return {
        events: appState.events,
        notes: appState.notes.map(note => ({
            ...note,
            attachments: note.attachments.map(att => ({ ...att, blob: undefined })) // Remove file Blobs for cleaner JSON
        })),
        files: appState.files.map(file => ({
            ...file,
            data: undefined, // Exclude actual Blob/File data from the JSON export
            url: undefined
        })),
        settings: appState.settings
    };
}

/**
 * Imports a full application state JSON and overwrites local data.
 * @param {object} data - The parsed state object to import.
 * @returns {Promise<void>}
 */
export async function importState(data) {
    if (!data || !data.events || !data.notes || !data.files) {
        throw new Error("Invalid import file structure.");
    }

    // Clear and re-populate IndexedDB stores
    const storesToClear = [STORE_EVENTS, STORE_NOTES, STORE_FILES];
    for (const storeName of storesToClear) {
        await executeTransaction(storeName, 'readwrite', (store) => store.clear());
    }

    // Insert new data
    const insertData = async (storeName, items) => {
        const transaction = db.transaction(storeName, 'readwrite');
        const store = transaction.objectStore(storeName);
        for (const item of items) {
            // Note: Imported files will only have metadata (no Blob data), which is expected.
            store.put(item);
        }
        return new Promise((resolve, reject) => {
            transaction.oncomplete = resolve;
            transaction.onerror = reject;
        });
    };

    await Promise.all([
        insertData(STORE_EVENTS, data.events),
        insertData(STORE_NOTES, data.notes),
        insertData(STORE_FILES, data.files),
    ]);

    // Reload in-memory state and settings
    await loadInitialData();
    saveSettings(data.settings);
}

/**
 * Stores a file's metadata and its data (Blob/ArrayBuffer) in IndexedDB.
 * @param {File} file - The file object from input/drag-and-drop.
 * @returns {Promise<object>} - The saved file object.
 */
export async function saveFile(file) {
    const fileId = `f_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const fileSizeLimit = 500 * 1024; // 500 KB limit for direct Blob storage

    let fileRecord = {
        id: fileId,
        name: file.name,
        size: file.size,
        mimeType: file.type,
        createdAt: dayjs().toISOString(),
        url: null, // Placeholder for Blob URL
        blobKey: null, // Used to identify a large file placeholder if stored as metadata only
    };

    if (file.size <= fileSizeLimit) {
        // Small file: Store the Blob directly in IndexedDB for offline access
        fileRecord.data = file; // IndexedDB handles saving the File/Blob object
        fileRecord.url = URL.createObjectURL(file); // Create temporary URL for preview
        await saveItem('file', fileRecord);
    } else {
        // Large file: Store metadata only, create a temporary URL object for *this session only*
        console.warn(`File ${file.name} is large (${(file.size / 1024 / 1024).toFixed(2)}MB). Storing metadata only.`);
        fileRecord.blobKey = `large_placeholder_${fileId}`;

        // Create a temporary Blob URL for the current session. This URL is volatile.
        fileRecord.url = URL.createObjectURL(file);
        
        // Save metadata and temporary URL to state (will be lost on reload for large files)
        await saveItem('file', fileRecord);

        // NOTE: In a production app, the large file would be uploaded to a server here,
        // and fileRecord.url would be set to the server-hosted URL.
    }

    return fileRecord;
}