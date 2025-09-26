/**
 * editor.js
 * Implements the WYSIWYG rich text editor functionality using document.execCommand.
 */

import { triggerAutosave, deleteActiveNote, saveActiveNote } from './notes.js';
import { appState, saveFile } from './storage.js';
import { showSnackbar, renderAttachmentListItem } from './ui.js';
import { handleAttachmentDropzone, clearAttachmentList } from './app.js';

const noteEditorPanel = document.getElementById('notes'); // Parent container for the note view
let editorContent = null; // The div with contenteditable="true"
let activeNoteAttachments = []; // Holds file metadata objects for the current note

/**
 * Sanitizes HTML content to prevent XSS.
 * NOTE: This is a minimal, client-side approach. A production app MUST use a server-side
 * sanitizer (like DOMPurify on the server, or a full library in the browser).
 *
 * For this demo, we restrict allowed tags and attributes for demonstration.
 * We are using a simple DOM-based approach to filter known-bad elements.
 * @param {string} html - The raw HTML string.
 * @returns {string} - The sanitized HTML string.
 */
function sanitizeHtml(html) {
    if (!html) return '';

    // Create a temporary DOM element to parse the HTML
    const div = document.createElement('div');
    div.innerHTML = html;

    // Allowed tags and their allowed attributes (minimal set)
    const allowed = {
        'b': [], 'i': [], 'u': [], 'strong': [], 'em': [],
        'p': [], 'br': [],
        'h1': [], 'h2': [], 'h3': [],
        'ul': [], 'ol': [], 'li': [],
        'blockquote': [],
        'a': ['href', 'target'],
        'img': ['src', 'alt', 'width', 'height'],
        'iframe': ['src', 'width', 'height', 'frameborder', 'allowfullscreen'] // For embeds
    };

    // Whitelist for video embeds (YouTube, Vimeo)
    const allowedEmbedDomains = ['youtube.com', 'www.youtube.com', 'youtu.be', 'vimeo.com'];

    function walk(node) {
        if (node.nodeType === 1) { // Element node
            const tagName = node.tagName.toLowerCase();

            if (!allowed[tagName]) {
                // Remove disallowed tag, keep children (unwrap)
                while (node.firstChild) {
                    node.parentNode.insertBefore(node.firstChild, node);
                }
                node.parentNode.removeChild(node);
                return;
            }

            // Remove disallowed attributes
            Array.from(node.attributes).forEach(attr => {
                const attrName = attr.name.toLowerCase();
                if (!allowed[tagName].includes(attrName)) {
                    node.removeAttribute(attrName);
                }
            });

            // Special check for links and embeds
            if (tagName === 'a' && node.getAttribute('href') && !node.getAttribute('href').startsWith('http')) {
                node.removeAttribute('href'); // Only allow absolute links
            }

            if (tagName === 'iframe') {
                const src = node.getAttribute('src');
                if (!src || !allowedEmbedDomains.some(domain => src.includes(domain))) {
                    // Remove iframe if source is missing or not whitelisted
                    node.parentNode.removeChild(node);
                    return;
                }
            }

            // Recurse for children
            Array.from(node.childNodes).forEach(walk);
        }
    }

    walk(div);
    return div.innerHTML;
}

/**
 * Renders the full editor structure and initializes its functionality.
 */
export function initializeEditor() {
    noteEditorPanel.innerHTML = `
        <div class="editor-header">
            <input type="text" id="note-title-input" placeholder="Note Title" value="Untitled Note" aria-label="Note Title">
            <input type="text" id="note-tags-input" placeholder="Tags (comma-separated)" aria-label="Note Tags">
        </div>
        <div class="editor-toolbar">
            <button type="button" data-command="bold" aria-label="Bold"><i class="icon-bold">B</i></button>
            <button type="button" data-command="italic" aria-label="Italic"><i class="icon-italic">I</i></button>
            <button type="button" data-command="insertunorderedlist" aria-label="Unordered List"><i class="icon-list">UL</i></button>
            <button type="button" data-command="formatBlock" data-value="H2" aria-label="Heading 2">H2</button>
            <button type="button" id="insert-link-btn" aria-label="Insert Link"><i class="icon-link">🔗</i></button>
            <button type="button" id="insert-image-btn" aria-label="Insert Image"><i class="icon-image">🖼️</i></button>
            <button type="button" id="insert-video-btn" aria-label="Embed Video"><i class="icon-video">🎬</i></button>
            <button type="button" data-command="undo" aria-label="Undo"><i class="icon-undo">↩</i></button>
            <button type="button" data-command="redo" aria-label="Redo"><i class="icon-redo">↪</i></button>
            <button type="button" id="note-save-btn" class="button primary small">Save</button>
            <button type="button" id="note-delete-btn" class="button danger small"><i class="icon-delete"></i> Delete</button>
        </div>
        <div id="editor-content" class="editor-content" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Rich Text Editor Area"></div>
        
        <div class="form-group attachment-area">
            <label>Note Attachments</label>
            <div id="note-attachment-dropzone" class="dropzone" role="button" tabindex="0" aria-label="Drag and drop files here or click to upload">
                <i class="icon-upload"></i>
                <p>Drag files here or **click to browse**</p>
            </div>
            <input type="file" id="note-file-upload" multiple class="editor-hidden-input" aria-hidden="true">
            <ul id="note-attachment-list" class="attachment-list">
                </ul>
        </div>
    `;

    editorContent = document.getElementById('editor-content');
    setupEditorListeners();
    handleAttachmentDropzone('note'); // Initialize dropzone for notes
}

/**
 * Sets up all editor-related event listeners.
 */
function setupEditorListeners() {
    const toolbar = document.querySelector('.editor-toolbar');

    // 1. execCommand for Toolbar buttons
    toolbar.addEventListener('click', (e) => {
        const button = e.target.closest('button[data-command]');
        if (!button) return;

        e.preventDefault();
        const command = button.dataset.command;
        const value = button.dataset.value;

        // Focus the editor before executing
        focusEditor();
        document.execCommand(command, false, value);
        triggerAutosave();
    });

    // 2. Input/Content Change listeners
    document.getElementById('note-title-input').addEventListener('input', triggerAutosave);
    document.getElementById('note-tags-input').addEventListener('input', triggerAutosave);
    editorContent.addEventListener('input', triggerAutosave);

    // 3. Special button handlers
    document.getElementById('insert-link-btn').addEventListener('click', insertLink);
    document.getElementById('insert-image-btn').addEventListener('click', insertImage);
    document.getElementById('insert-video-btn').addEventListener('click', insertVideoEmbed);
    document.getElementById('note-save-btn').addEventListener('click', () => saveActiveNote(true));
    document.getElementById('note-delete-btn').addEventListener('click', deleteActiveNote);

    // 4. Handle paste events for images/text
    editorContent.addEventListener('paste', handlePaste);

    // 5. Handle attachment removal from the note's list
    document.getElementById('note-attachment-list').addEventListener('click', handleNoteAttachmentRemove);
}

/**
 * Focuses the content editable area.
 */
export function focusEditor() {
    editorContent.focus();
}

/**
 * Gets the sanitized HTML content from the editor.
 * @returns {string}
 */
export function getContent() {
    return sanitizeHtml(editorContent.innerHTML);
}

/**
 * Sets the content of the editor.
 * @param {string} html - The HTML string to set.
 */
export function setContent(html) {
    editorContent.innerHTML = html;
}

/**
 * Handles the removal of an attachment from the current note (not the entire app).
 * @param {Event} e
 */
function handleNoteAttachmentRemove(e) {
    const removeBtn = e.target.closest('.delete-file');
    if (!removeBtn) return;

    const fileId = removeBtn.dataset.fileId;
    const note = appState.notes.find(n => n.id === appState.activeNoteId);

    if (note) {
        // Filter out the file from the note's attachment array
        note.attachments = note.attachments.filter(att => att.id !== fileId);
        removeBtn.closest('li').remove();
        saveActiveNote(false); // Autosave the note with the updated attachment list
        showSnackbar('Attachment removed from note.');
    }
}

/**
 * Prompts user for a URL and inserts a link at the current selection.
 */
function insertLink() {
    const url = prompt('Enter the link URL:');
    if (url) {
        focusEditor();
        document.execCommand('createLink', false, url);
        triggerAutosave();
    }
}

/**
 * Inserts an image prompt to select from uploaded files or new upload.
 * NOTE: For this demo, we use a prompt to simulate image insertion.
 */
function insertImage() {
    const src = prompt('Enter image URL or drag a file to the dropzone:');
    if (src) {
        focusEditor();
        document.execCommand('insertImage', false, src);
        triggerAutosave();
    }
    // A more complex implementation would involve a modal for selecting an existing file or uploading a new one.
}

/**
 * Prompts user for a YouTube/Vimeo URL and inserts an iframe embed.
 */
function insertVideoEmbed() {
    const url = prompt('Enter YouTube or Vimeo URL for embedding:');
    if (!url) return;

    let embedHtml = '';
    const youtubeMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|v\/)|youtu\.be\/)([^&?]+)/);
    const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);

    if (youtubeMatch) {
        const videoId = youtubeMatch[1];
        embedHtml = `<iframe width="560" height="315" src="https://www.youtube.com/embed/${videoId}" frameborder="0" allowfullscreen></iframe>`;
    } else if (vimeoMatch) {
        const videoId = vimeoMatch[1];
        embedHtml = `<iframe width="560" height="315" src="https://player.vimeo.com/video/${videoId}" frameborder="0" allowfullscreen></iframe>`;
    } else {
        showSnackbar('Invalid YouTube or Vimeo URL.');
        return;
    }

    focusEditor();
    // Insert the HTML content
    document.execCommand('insertHTML', false, embedHtml);
    triggerAutosave();
}

/**
 * Handles paste events, specifically for images.
 * @param {ClipboardEvent} e
 */
function handlePaste(e) {
    // Check for pasted images (file objects)
    const items = e.clipboardData?.items;
    if (items) {
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.indexOf("image") !== -1) {
                const file = items[i].getAsFile();
                handleFileUpload(file);
                e.preventDefault(); // Prevent default paste handling for the image
                return;
            }
        }
    }

    // Basic XSS protection on paste
    e.preventDefault();
    let text = e.clipboardData.getData('text/plain');

    // Insert as plain text (best for security)
    document.execCommand('insertText', false, text);
    triggerAutosave();
}

/**
 * Attaches an uploaded file to the active note, updates state, and renders the list item.
 * @param {File} file - The file object to handle.
 */
export async function handleFileUpload(file) {
    const activeNote = appState.notes.find(n => n.id === appState.activeNoteId);
    if (!activeNote) {
        showSnackbar('Error: No active note selected to attach the file.');
        return;
    }

    try {
        // Save the file to the global files store (handles IndexedDB save)
        const fileRecord = await saveFile(file);

        // Link the file record to the current note's attachments
        // Store only the ID, name, size, type (metadata) on the note for cleaner state
        activeNote.attachments.push({
            id: fileRecord.id,
            name: fileRecord.name,
            size: fileRecord.size,
            mimeType: fileRecord.mimeType
        });

        // Update UI
        const list = document.getElementById('note-attachment-list');
        list.insertAdjacentHTML('beforeend', renderAttachmentListItem(fileRecord));
        
        // Final save of the note with the new attachment link
        await saveActiveNote(false);
        showSnackbar(`File "${file.name}" attached and saved.`);

    } catch (error) {
        console.error('File upload failed:', error);
        showSnackbar('File upload failed. See console for details.', null);
    }
}