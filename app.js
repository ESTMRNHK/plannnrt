/**
 * app.js
 * Main application entry point, state management, and core utilities.
 */

import * as Storage from './modules/storage.js';
import * as UI from './modules/ui.js';
import * as Calendar from './modules/calendar.js';
import * as Notes from './modules/notes.js';
import * as Editor from './modules/editor.js';
import * as Sync from './modules/sync.js';

// Global state reference (imported from storage.js)
const appState = Storage.appState;
let currentFormSaveHandler = null; // Stores the function to call on form submit

/**
 * Initializes the entire application.
 */
async function init() {
    // 1. Load data from storage first
    await Storage.loadInitialData();

    // 2. Initialize modules
    UI.initializeUI();
    Calendar.initializeCalendar();
    Notes.initializeNotes();

    // 3. Setup global listeners
    setupGlobalListeners();

    // 4. Initial state updates
    Calendar.renderCalendar();
    Notes.renderNotesList();
    Sync.checkOfflineStatus(); // Initial sync status check
    updateDashboard();

    UI.showSnackbar('Welcome to My Planner! Data loaded from local storage.', null);
}

/**
 * Sets up global event listeners (search, quick create, import/export).
 */
function setupGlobalListeners() {
    // Quick Create Button
    document.getElementById('quick-create-btn').addEventListener('click', () => {
        const form = document.getElementById('item-form');
        resetForm(form);
        clearAttachmentList('item-attachment-list');
        attachFormSubmit('event', Calendar.handleEventSave);
        handleAttachmentDropzone('item');
        UI.showModal('New Event or Task', false);
    });

    // Global Search
    document.getElementById('global-search').addEventListener('input', handleGlobalSearch);

    // Import/Export and Sync
    document.getElementById('export-data').addEventListener('click', handleExportData);
    document.getElementById('import-data').addEventListener('click', () => document.getElementById('import-file').click());
    document.getElementById('import-file').addEventListener('change', handleImportData);
    document.getElementById('sync-server-placeholder').addEventListener('click', Sync.syncToServerPlaceholder);

    // Offline Status Listeners
    window.addEventListener('online', Sync.checkOfflineStatus);
    window.addEventListener('offline', Sync.checkOfflineStatus);
}

/**
 * Updates the Dashboard summary cards.
 */
function updateDashboard() {
    const today = dayjs().startOf('day');
    const endOfWeek = dayjs().endOf('week');

    // Upcoming Today
    const todayCount = appState.events.filter(event => dayjs(event.date).isSame(today, 'day')).length;
    document.getElementById('dashboard-today-count').textContent = `${todayCount} Events/Tasks`;

    // High Priority This Week
    const priorityCount = appState.events.filter(event =>
        event.priority === 'high' && dayjs(event.date).isBetween(today, endOfWeek, 'day', '[]')
    ).length;
    document.getElementById('dashboard-priority-count').textContent = `${priorityCount} Items`;

    // Storage Used (Placeholder calculation - actual IndexedDB size is complex)
    const totalItems = appState.events.length + appState.notes.length + appState.files.length;
    const placeholderSizeMB = (totalItems * 0.05).toFixed(2); // ~50KB per item average
    document.getElementById('dashboard-storage-used').textContent = `${placeholderSizeMB} MB`;
}

/**
 * Attaches the correct save handler to the modal form.
 * @param {('event'|'note')} type - The type of item being saved.
 * @param {function} handler - The save function from the relevant module (e.g., Calendar.handleEventSave).
 */
export function attachFormSubmit(type, handler) {
    const form = document.getElementById('item-form');
    // Remove previous listener
    if (currentFormSaveHandler) {
        form.removeEventListener('submit', currentFormSaveHandler);
    }
    // Set new handler
    currentFormSaveHandler = handler;
    form.addEventListener('submit', currentFormSaveHandler);

    // Set item type for internal logic
    document.getElementById('item-form').setAttribute('data-item-type', type);
}

/**
 * Clears and resets a form's input values.
 * @param {HTMLFormElement} form - The form element to reset.
 */
export function resetForm(form) {
    form.reset();
    // Clear item-specific attachments list (if any)
    const attachmentList = document.getElementById('item-attachment-list');
    if (attachmentList) attachmentList.innerHTML = '';
    // Also remove any data-item-id
    form.removeAttribute('data-item-id');
}

/**
 * Populates a form with data from an existing item.
 * @param {HTMLFormElement} form - The form element.
 * @param {object} item - The item data.
 */
export function populateForm(form, item) {
    form.setAttribute('data-item-id', item.id);
    for (const [key, value] of Object.entries(item)) {
        const input = form.querySelector(`[name="${key}"]`);
        if (input) {
            input.value = value;
        }
    }
}

/**
 * Gathers and formats event/task data from the modal form.
 * @param {FormData} formData - The raw form data.
 * @param {string | null} existingId - The ID if editing.
 * @returns {object} The formatted item data.
 */
export function prepareEventData(formData, existingId = null) {
    const formObject = Object.fromEntries(formData.entries());

    // Combine date and time into a single ISO string (UTC preferred)
    const datePart = formObject.date;
    const timePart = formObject.time || '00:00'; // Default to midnight if no time
    const dateTimeISO = dayjs(`${datePart}T${timePart}`).toISOString();

    const itemId = existingId || `e_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const currentItem = appState.events.find(i => i.id === existingId) || { attachments: [] };

    return {
        id: itemId,
        type: formObject.type,
        title: formObject.title,
        date: dateTimeISO,
        duration: parseInt(formObject.duration) || 60,
        priority: formObject.priority,
        tags: formObject.tags.split(',').map(tag => tag.trim()).filter(tag => tag),
        recurrence: formObject.recurrence,
        description: formObject.description,
        // Preserve existing attachments for edit, new ones are added via handleFileUpload
        attachments: currentItem.attachments
    };
}


// ----------------------------------------------------------------
// Global Utilities (Search, Files, Import/Export)
// ----------------------------------------------------------------

/**
 * Performs a full-text search and filters the app state.
 * NOTE: For a small app, this in-memory search is acceptable.
 * @param {Event} e - The input event.
 */
function handleGlobalSearch(e) {
    const query = e.target.value.toLowerCase().trim();
    const resultsContainer = document.getElementById('view-container');

    if (query.length < 2 && query.length !== 0) return;

    // A real implementation would show a dedicated search results view.
    // For this demo, we'll just log matches.

    if (query === "") {
        // Show the current view again
        UI.showView(window.location.hash.substring(1) || 'dashboard');
        return;
    }

    // Combine all searchable fields
    const allItems = [
        ...appState.events.map(i => ({ type: i.type, title: i.title, content: i.description, tags: i.tags, date: i.date, id: i.id })),
        ...appState.notes.map(i => ({ type: 'note', title: i.title, content: i.content, tags: i.tags, date: i.updatedAt, id: i.id }))
    ];

    const results = allItems.filter(item => {
        const titleMatch = item.title.toLowerCase().includes(query);
        const contentMatch = item.content.toLowerCase().includes(query);
        const tagMatch = item.tags.some(tag => tag.toLowerCase().includes(query));
        return titleMatch || contentMatch || tagMatch;
    });

    console.log(`Search Results for "${query}":`, results);
    // Placeholder UI: Show a temporary results list (requires a dedicated results section in index.html)
    // resultsContainer.innerHTML = '<h2>Search Results</h2>' + results.map(r => `<p>(${r.type}) ${r.title}</p>`).join('');

    // For the final demo, we will simply log and show a snackbar (as the UI implementation for a results page is lengthy)
    UI.showSnackbar(`Found ${results.length} matches. Check console for details.`, null);
}

/**
 * Handles the drag-and-drop/browse upload area for both event/task and notes.
 * @param {('item'|'note')} context - The context of the upload.
 */
export function handleAttachmentDropzone(context) {
    const dropzoneId = context === 'item' ? 'item-attachment-dropzone' : 'note-attachment-dropzone';
    const fileInputId = context === 'item' ? 'item-file-upload' : 'note-file-upload';
    const dropzone = document.getElementById(dropzoneId);
    const fileInput = document.getElementById(fileInputId);
    
    // Clear previous event listeners to prevent duplicates
    dropzone.removeEventListener('dragover', preventDefaults);
    dropzone.removeEventListener('drop', handleDrop);
    dropzone.removeEventListener('click', triggerFileInput);
    fileInput.removeEventListener('change', handleFileInputChange);

    // Re-attach core drag handlers
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropzone.addEventListener(eventName, preventDefaults, false);
    });
    dropzone.addEventListener('drop', handleDrop, false);
    dropzone.addEventListener('click', triggerFileInput);
    fileInput.addEventListener('change', handleFileInputChange);

    /** Prevents default drag behavior. */
    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'dragenter' || e.type === 'dragover') {
            dropzone.classList.add('active'); // Visual feedback
        } else if (e.type === 'dragleave' || e.type === 'drop') {
            dropzone.classList.remove('active');
        }
    }

    /** Triggers the hidden file input when dropzone is clicked. */
    function triggerFileInput() {
        fileInput.click();
    }

    /** Handles the drop event. */
    function handleDrop(e) {
        preventDefaults(e); // Removes the active class
        const dt = e.dataTransfer;
        const files = dt.files;
        handleFiles(files);
    }

    /** Handles file selection via browse button. */
    function handleFileInputChange(e) {
        handleFiles(e.target.files);
        e.target.value = null; // Clear input for next selection
    }

    /** Processes the array of files. */
    async function handleFiles(files) {
        if (files.length === 0) return;

        for (const file of files) {
            // Context-specific file handling
            if (context === 'item') {
                await handleEventAttachment(file);
            } else if (context === 'note') {
                await Editor.handleFileUpload(file);
            }
        }
    }
}

/**
 * Handles an attachment for the Event/Task modal.
 * This is a two-step process: save the file, then link it to the form (which saves to event state on form submit).
 * @param {File} file - The file object.
 */
async function handleEventAttachment(file) {
    // 1. Save the file globally
    const fileRecord = await Storage.saveFile(file);

    // 2. Add placeholder to the form's attachment list (UI only)
    const list = document.getElementById('item-attachment-list');
    list.insertAdjacentHTML('beforeend', UI.renderAttachmentListItem(fileRecord));

    // 3. Add a temporary data attribute to the form to track this file's ID until submit
    // Note: This is an architectural simplification. A better approach is managing a temporary state array.
    const form = document.getElementById('item-form');
    let tempIds = JSON.parse(form.getAttribute('data-temp-files') || '[]');
    tempIds.push(fileRecord.id);
    form.setAttribute('data-temp-files', JSON.stringify(tempIds));

    // 4. Attach deletion listener to the new list item
    list.querySelector(`[data-file-id="${fileRecord.id}"] .delete-file`).addEventListener('click', (e) => {
        e.stopPropagation();
        const li = e.target.closest('li');
        const fileId = li.dataset.fileId;
        
        // Remove from UI
        li.remove();

        // Remove from temp tracking list (prevents linking it to the event/task)
        let currentTempIds = JSON.parse(form.getAttribute('data-temp-files') || '[]');
        form.setAttribute('data-temp-files', JSON.stringify(currentTempIds.filter(id => id !== fileId)));

        // NOTE: The file is still in appState.files/IndexedDB until deleted from the Files view.
        UI.showSnackbar('File removed from item (still accessible in Files view).', null);
    });
}

/**
 * Clears the file list in a given container.
 * @param {string} listId - The ID of the UL element.
 */
export function clearAttachmentList(listId) {
    const list = document.getElementById(listId);
    if (list) list.innerHTML = '';
}


/**
 * Exports the entire application state to a JSON file.
 */
function handleExportData() {
    try {
        const state = Storage.exportState();
        const jsonString = JSON.stringify(state, null, 2);
        const blob = new Blob([jsonString], { type: 'application/json' });

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `my-planner-backup-${dayjs().format('YYYYMMDDHHmmss')}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        UI.showSnackbar('Application data exported successfully.', null);
    } catch (error) {
        console.error('Export failed:', error);
        UI.showSnackbar('Failed to export data.', null);
    }
}

/**
 * Imports application state from a selected JSON file.
 * @param {Event} e - The file input change event.
 */
function handleImportData(e) {
    const file = e.target.files[0];
    if (!file) return;

    if (!confirm('WARNING: Importing will OVERWRITE all current data. Are you sure you want to proceed?')) {
        e.target.value = null; // Clear the file input
        return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
        try {
            const data = JSON.parse(event.target.result);
            await Storage.importState(data);
            UI.hideModal();
            UI.showSnackbar('Data imported successfully. App state refreshed.', null);

            // Re-render all views after import
            Calendar.renderCalendar();
            Notes.renderNotesList();
            updateDashboard();
        } catch (error) {
            console.error('Import failed:', error);
            UI.showSnackbar(`Import failed: ${error.message || 'Invalid JSON format.'}`, null);
        } finally {
            e.target.value = null; // Clear the file input
        }
    };
    reader.onerror = () => {
        UI.showSnackbar('Error reading file.', null);
    };

    reader.readAsText(file);
}

// Start the application
document.addEventListener('DOMContentLoaded', init);