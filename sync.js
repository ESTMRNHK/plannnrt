/**
 * sync.js
 * Placeholder for server synchronization logic.
 */

import { appState, exportState, loadInitialData } from './storage.js';
import { updateSyncStatus, showSnackbar } from './ui.js';

let lastServerSync = dayjs().subtract(7, 'day').toISOString(); // Simulate old sync time

/**
 * Simulates a full data synchronization with a remote server.
 * This is a placeholder function to demonstrate the architecture.
 */
export async function syncToServerPlaceholder() {
    if (navigator.onLine === false) {
        updateSyncStatus('offline', 'Offline');
        showSnackbar('Cannot sync: you are currently offline.', null);
        return;
    }

    updateSyncStatus('syncing', 'Syncing...');

    // 1. Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 1500));

    // 2. Simulate fetching server data (dummy data for this demo)
    const serverData = {
        events: [
            // A server-side event that might conflict or be new
            { id: "e_server_conflict", type: "event", title: "Server Event (Conflicting)", date: dayjs().add(2, 'hour').toISOString(), duration: 30, priority: "high", tags: ["work"], recurrence: "none", description: "Server update wins.", attachments: [] }
        ],
        // ... (other data types)
    };

    // 3. Simple Conflict Resolution: Last-Write-Wins (based on updated time)
    // In a real application, a server would handle this. Here, we simulate a push/pull logic.

    const localData = exportState();

    // Find the conflict: server event exists locally
    const conflictEventId = "e_server_conflict";
    const localConflict = localData.events.find(e => e.id === conflictEventId);
    const serverConflict = serverData.events.find(e => e.id === conflictEventId);

    // Simulate merging and conflict resolution
    if (localConflict && serverConflict) {
        console.warn('Conflict detected on "e_server_conflict". Applying last-write-wins (Server wins).');
        // We'll replace the local one with the server one in the merged result
    }

    // --- MERGE LOGIC SIMULATION (Simplistic: server data replaces/merges with local) ---
    // For this placeholder, we'll just show the conflict resolution message
    // and pretend the server accepted all local changes.

    // 4. Simulate updating the server (sending localData)
    // In a real app, you'd send only the changed/dirty items.

    // 5. Simulate updating local data from server results (refresh local data)
    // For the demo, we won't fully re-import, but just update the status.

    lastServerSync = dayjs().toISOString();
    appState.settings.lastSync = lastServerSync;

    updateSyncStatus('online', `Last Sync: ${dayjs(lastServerSync).format('HH:mm')}`);
    showSnackbar('Synchronization complete.', null);
}

/**
 * Checks for online/offline status and updates the indicator.
 */
export function checkOfflineStatus() {
    if (navigator.onLine === false) {
        updateSyncStatus('offline', 'Offline');
    } else if (appState.settings.lastSync) {
        updateSyncStatus('online', `Last Sync: ${dayjs(appState.settings.lastSync).format('HH:mm')}`);
    } else {
        updateSyncStatus('online', 'Not Synced');
    }
}