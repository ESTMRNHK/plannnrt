/**
 * ui.js
 * Handles all UI interactions, DOM manipulation, modals, and theming.
 */

import { saveSettings } from './storage.js';

// DOM Elements
const sidebar = document.getElementById('sidebar');
const sidebarToggle = document.getElementById('sidebar-toggle');
const viewContainer = document.getElementById('view-container');
const navItems = document.querySelectorAll('.nav-item');
const themeToggle = document.getElementById('theme-toggle');
const themeSelector = document.getElementById('theme-selector');
const modalOverlay = document.getElementById('modal-overlay');
const modalTitle = document.getElementById('modal-title');
const modalCloseBtns = document.querySelectorAll('.close-modal');
const snackbar = document.getElementById('snackbar');
const snackbarUndoBtn = document.getElementById('snackbar-undo');

/**
 * Initializes all core UI event listeners.
 */
export function initializeUI() {
    setupNavigation();
    setupThemeToggle();
    setupModalEvents();
    setupKeyboardShortcuts();

    // Ensure initial theme is reflected in the toggle button
    updateThemeToggleIcon(document.body.getAttribute('data-theme'));
}

/**
 * Sets up listeners for navigation (sidebar and routing).
 */
function setupNavigation() {
    // Sidebar toggle for mobile
    sidebarToggle.addEventListener('click', () => {
        sidebar.classList.toggle('open');
        sidebarToggle.setAttribute('aria-expanded', sidebar.classList.contains('open'));
    });

    // Navigation and Routing
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const viewId = item.getAttribute('data-view');
            showView(viewId);
            if (window.innerWidth <= 768) {
                sidebar.classList.remove('open'); // Close sidebar on mobile after navigation
            }
            // Update URL hash
            window.location.hash = `#${viewId}`;
        });
    });

    // Handle initial hash on load
    const initialView = window.location.hash ? window.location.hash.substring(1) : 'dashboard';
    showView(initialView);
}

/**
 * Switches the active content view.
 * @param {string} viewId - The ID of the view to show (e.g., 'dashboard', 'calendar').
 */
export function showView(viewId) {
    // 1. Update Navigation Active State
    navItems.forEach(item => {
        item.classList.remove('active');
        if (item.getAttribute('data-view') === viewId) {
            item.classList.add('active');
        }
    });

    // 2. Switch View Section
    document.querySelectorAll('.view').forEach(view => {
        view.classList.add('hidden');
    });

    const activeView = document.getElementById(viewId);
    if (activeView) {
        activeView.classList.remove('hidden');
    } else {
        console.error(`View not found: #${viewId}`);
        document.getElementById('dashboard').classList.remove('hidden'); // Fallback
    }

    // Special logic for note editor (always hide it when switching views)
    document.getElementById('note-editor-panel')?.classList.add('hidden');
}

/**
 * Sets up listeners for theme switching.
 */
function setupThemeToggle() {
    const currentTheme = document.body.getAttribute('data-theme') || 'light';
    themeSelector.value = currentTheme;
    updateThemeToggleIcon(currentTheme);

    themeToggle.addEventListener('click', () => {
        const current = document.body.getAttribute('data-theme');
        const newTheme = current === 'light' ? 'dark' : 'light';
        setTheme(newTheme);
    });

    themeSelector.addEventListener('change', (e) => {
        setTheme(e.target.value);
    });
}

/**
 * Sets the application theme and saves the setting.
 * @param {('light'|'dark')} theme - The theme to set.
 */
export function setTheme(theme) {
    document.body.setAttribute('data-theme', theme);
    saveSettings({ theme });
    themeSelector.value = theme;
    updateThemeToggleIcon(theme);
}

/**
 * Updates the icon on the theme toggle button.
 * @param {('light'|'dark')} theme - The current theme.
 */
function updateThemeToggleIcon(theme) {
    const icon = themeToggle.querySelector('i');
    if (theme === 'dark') {
        icon.classList.remove('icon-moon');
        icon.classList.add('icon-sun');
    } else {
        icon.classList.remove('icon-sun');
        icon.classList.add('icon-moon');
    }
}

/**
 * Sets up modal display and close listeners.
 */
function setupModalEvents() {
    // Close modal on click outside or close button
    modalCloseBtns.forEach(btn => btn.addEventListener('click', hideModal));
    modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) {
            hideModal();
        }
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modalOverlay.classList.contains('visible')) {
            hideModal();
        }
    });
}

/**
 * Shows the main application modal.
 * @param {string} title - The title for the modal.
 * @param {boolean} showDelete - Whether to show the delete button.
 */
export function showModal(title, showDelete = false) {
    modalTitle.textContent = title;
    document.getElementById('item-delete-btn').classList.toggle('hidden', !showDelete);

    modalOverlay.classList.add('visible');
    document.body.style.overflow = 'hidden'; // Prevent body scroll
    modalOverlay.focus();
}

/**
 * Hides the main application modal.
 */
export function hideModal() {
    modalOverlay.classList.remove('visible');
    document.body.style.overflow = '';
}

/**
 * Displays a global snackbar notification, optionally with an undo button.
 * @param {string} message - The message to display.
 * @param {function | null} onUndo - Function to call when undo is clicked.
 */
let snackbarTimer = null;
export function showSnackbar(message, onUndo = null) {
    clearTimeout(snackbarTimer);
    snackbar.querySelector('span').textContent = message;

    snackbarUndoBtn.classList.add('hidden');
    snackbarUndoBtn.onclick = null; // Clear previous handler

    if (onUndo) {
        snackbarUndoBtn.classList.remove('hidden');
        snackbarUndoBtn.onclick = () => {
            onUndo();
            snackbar.classList.remove('show');
            clearTimeout(snackbarTimer);
        };
    }

    snackbar.classList.add('show');

    snackbarTimer = setTimeout(() => {
        snackbar.classList.remove('show');
    }, onUndo ? 8000 : 3000); // Longer duration if undo is available
}

/**
 * Sets up global keyboard shortcuts.
 */
function setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
        // Ctrl+F or Cmd+F for search (only if not in a focused input/textarea)
        if ((e.ctrlKey || e.metaKey) && e.key === 'f' && !e.target.matches('input, textarea')) {
            e.preventDefault();
            document.getElementById('global-search').focus();
        }
        // Alt+N for Quick Create
        if (e.altKey && e.key === 'n') {
            e.preventDefault();
            document.getElementById('quick-create-btn').click();
        }
    });
}

/**
 * Updates the sync status indicator.
 * @param {('offline'|'online'|'syncing')} status - The current sync status.
 * @param {string} message - The message to display.
 */
export function updateSyncStatus(status, message = null) {
    const indicator = document.getElementById('sync-status');
    indicator.textContent = message || status.charAt(0).toUpperCase() + status.slice(1);
    indicator.className = `sync-indicator ${status}`;
    indicator.setAttribute('aria-label', `Sync Status: ${message || status}`);
}

/**
 * Simple helper to render an attachment list item.
 * @param {object} file - The file metadata object.
 * @returns {string} HTML string.
 */
export function renderAttachmentListItem(file) {
    const sizeMB = (file.size / 1024 / 1024).toFixed(2);
    return `
        <li data-file-id="${file.id}">
            <span class="file-name">${file.name}</span>
            <span class="file-size">(${sizeMB} MB)</span>
            <button type="button" class="icon-button small delete-file" data-file-id="${file.id}" aria-label="Delete attachment"><i class="icon-delete"></i></button>
            <div class="progress-bar hidden"><div class="progress"></div></div>
        </li>
    `;
}