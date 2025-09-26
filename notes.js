/**
 * notes.js
 * Handles the logic for the Notes view, including the list and editor integration.
 */

import { appState, saveItem, deleteItem } from './storage.js';
import { initializeEditor, getContent, setContent, focusEditor } from './editor.js';
import { showSnackbar } from './ui.js';

const notesListEl = document.getElementById('notes-list');
const noteEditorPanel = document.getElementById('note-editor-panel');
const newNoteBtn = document.getElementById('new-note-btn');

let activeNoteId = null;
let autoSaveTimer = null;

/**
 * Initializes the notes module.
 */
export function initializeNotes() {
    initializeEditor(); // Set up the WYSIWYG editor
    newNoteBtn.addEventListener('click', () => createNewNote());
    notesListEl.addEventListener('click', handleNoteListClick);
    renderNotesList();
}

/**
 * Renders the list of notes from appState.
 */
export function renderNotesList() {
    notesListEl.innerHTML = '';

    if (appState.notes.length === 0) {
        notesListEl.innerHTML = '<li class="empty-state">No notes yet. Start by creating a new one!</li>';
        return;
    }

    appState.notes
        .sort((a, b) => dayjs(b.updatedAt).valueOf() - dayjs(a.updatedAt).valueOf()) // Sort by latest update
        .forEach(note => {
            const li = document.createElement('li');
            li.setAttribute('data-note-id', note.id);
            li.setAttribute('tabindex', '0');
            li.classList.toggle('selected', note.id === activeNoteId);
            li.innerHTML = `
                <span class="note-title">${note.title || 'Untitled Note'}</span>
                <span class="note-date">${dayjs(note.updatedAt).format('MMM D, YYYY HH:mm')}</span>
            `;
            notesListEl.appendChild(li);
        });

    // Update Dashboard summary
    const recentNotesList = document.getElementById('dashboard-recent-notes');
    if (recentNotesList) {
        const recent = appState.notes.slice(0, 5); // Get top 5 recent notes
        recentNotesList.innerHTML = recent.map(n => `
            <li data-note-id="${n.id}" onclick="window.location.hash='#notes'; document.querySelector('[data-note-id=\'${n.id}\']').click();">
                ${n.title || 'Untitled Note'}
            </li>
        `).join('') || '<li>No recent notes.</li>';
    }
}

/**
 * Handles clicks on the notes list to select and display a note.
 * @param {Event} e
 */
function handleNoteListClick(e) {
    const li = e.target.closest('li[data-note-id]');
    if (!li) return;

    const noteId = li.getAttribute('data-note-id');
    const note = appState.notes.find(n => n.id === noteId);
    if (note) {
        openNote(note);
    }
}

/**
 * Opens the editor for a specific note.
 * @param {object} note - The note object.
 */
function openNote(note) {
    activeNoteId = note.id;

    // Update selected item in list
    document.querySelectorAll('#notes-list li').forEach(li => li.classList.remove('selected'));
    document.querySelector(`li[data-note-id="${note.id}"]`)?.classList.add('selected');

    // Populate editor
    document.getElementById('note-title-input').value = note.title || '';
    document.getElementById('note-tags-input').value = (note.tags || []).join(', ');
    setContent(note.content || '');

    // Show editor panel
    noteEditorPanel.classList.remove('hidden');
    focusEditor();

    // Reset autosave timer for the new active note
    resetAutosave();
}

/**
 * Creates and opens a new, empty note.
 */
function createNewNote() {
    const newNote = {
        id: `n_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        title: 'Untitled Note',
        content: '',
        tags: [],
        attachments: [],
        createdAt: dayjs().toISOString(),
        updatedAt: dayjs().toISOString(),
        versionHistory: []
    };
    // Save immediately to generate ID and add to list
    saveItem('note', newNote).then(() => {
        renderNotesList();
        openNote(newNote);
        showSnackbar('New note created.');
    });
}

/**
 * Deletes the currently active note.
 */
export async function deleteActiveNote() {
    if (!activeNoteId) return;

    const note = appState.notes.find(n => n.id === activeNoteId);
    if (!note) return;

    if (confirm(`Are you sure you want to delete the note: "${note.title}"?`)) {
        try {
            const deletedNote = await deleteItem('note', activeNoteId);
            activeNoteId = null;
            noteEditorPanel.classList.add('hidden');
            renderNotesList();
            resetAutosave();

            showSnackbar(`Note "${deletedNote.title}" deleted.`, () => {
                // Undo functionality
                saveItem('note', deletedNote).then(() => {
                    showSnackbar(`Deletion of "${deletedNote.title}" undone.`);
                    renderNotesList();
                    openNote(deletedNote);
                });
            });

        } catch (error) {
            console.error('Failed to delete note:', error);
            showSnackbar('Error deleting note.', null);
        }
    }
}

/**
 * Basic autosave functionality for the active note.
 */
export function triggerAutosave() {
    if (!activeNoteId) return;

    // Debounce: clear any pending autosave and set a new one
    clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(async () => {
        await saveActiveNote(false); // Do not show snackbar for autosave
    }, 2000); // 2 seconds debounce
}

/**
 * Saves the active note's content and metadata.
 * @param {boolean} showSuccess - Whether to show a success snackbar.
 */
export async function saveActiveNote(showSuccess = true) {
    if (!activeNoteId) return;

    const note = appState.notes.find(n => n.id === activeNoteId);
    if (!note) return;

    // Get content from the editor
    const newContent = getContent();
    const newTitle = document.getElementById('note-title-input').value.trim() || 'Untitled Note';
    const newTags = document.getElementById('note-tags-input').value.split(',').map(tag => tag.trim()).filter(tag => tag);

    if (note.content === newContent && note.title === newTitle && JSON.stringify(note.tags) === JSON.stringify(newTags)) {
        // No change, skip save
        if (showSuccess) showSnackbar(`Note "${newTitle}" is already up-to-date.`);
        return;
    }

    // Check for version history (basic: save a version if content changed substantially)
    if (note.content !== newContent && note.content.length > 500 && note.versionHistory.length < 10) {
        // In a real app, this would save a snapshot/diff. Here, we just log the time.
        note.versionHistory.push(dayjs().toISOString());
        showSnackbar('New note version created.');
    }

    // Update note object
    note.title = newTitle;
    note.content = newContent;
    note.tags = newTags;

    try {
        await saveItem('note', note);
        if (showSuccess) showSnackbar(`Note "${newTitle}" saved.`);
        renderNotesList(); // Update title/date in the list
    } catch (error) {
        console.error('Failed to save note:', error);
        showSnackbar('Error saving note.', null);
    }
}

/**
 * Resets the autosave timer.
 */
function resetAutosave() {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = null;
}