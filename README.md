# My Planner: A Personal Schedule and Notes Manager

My Planner is a modern, responsive, and offline-first Single Page Application (SPA) designed for managing personal schedules (events/tasks) and rich-text notes. It is built entirely with **Vanilla JavaScript (ES6 Modules)**, modern **CSS (Flexbox/Grid, variables)**, and **Semantic HTML5** for maximum performance and accessibility.

## ✨ Features

### Core Management
* **Schedule Items:** Create, view, edit, delete events and tasks with date/time, duration, recurrence, tags, priority, and attachments.
* **Rich Notes:** Create, view, edit, delete notes with **WYSIWYG** support (bold, lists, headings, links), inline images, video embeds (YouTube/Vimeo), and file attachments.
* **Attachments:** Drag-and-drop upload for multiple files (images, PDFs, documents). Preview and download capabilities.
* **Persistence:** Data is stored locally using **IndexedDB** for an offline-first experience.

### User Interface & Interactivity
* **Modern UI:** Responsive grid layout, light/dark theming (via CSS variables), and smooth CSS transitions.
* **Navigation:** Left sidebar (Dashboard, Calendar, Notes, Files, Settings) and top bar (Search, Profile).
* **Calendar View:** Month/Week/Day views with quick creation by clicking empty slots.
* **Search & Filter:** Global search and filtering by tag, priority, type, or date.
* **Interactivity:** Drag-and-drop support for reordering and moving items.
* **Data Integrity:** Basic **Undo/Redo** functionality for recent actions. **Autosave** for notes.

### Technical & Utility
* **Data Backup:** Export and import of full application state as a JSON file.
* **Offline First:** Works fully offline; includes a simulated "Sync to Server" feature.
* **Accessibility:** Semantic HTML, keyboard navigation, and ARIA labels.

## 🚀 How to Run Locally

1.  **Clone or Download:** Get the source code files.
2.  **Open `index.html`:** Simply open the `index.html` file in any modern web browser (Chrome, Firefox, Edge, Safari). No build step or local server is strictly required as all code is client-side.
3.  **(Recommended):** Use a simple static web server (like VS Code's Live Server or `python3 -m http.server`) to properly handle module imports and prevent potential CORS/caching issues.

## ⚠️ Known Limitations and Extension Points

1.  **File Storage:** Small attachments ($\leq 500 KB$) are stored as **Blob data within IndexedDB**. Larger files are referenced by a placeholder and a URL object (which is temporary and won't persist across sessions/reloads) – a real-world application would require a dedicated file server (S3, Cloud Storage).
2.  **Rich Text Editor:** The WYSIWYG editor is a basic implementation using `document.execCommand`. For a production app, a dedicated, full-featured library (like TipTap or Slate) is recommended.
3.  **Server Sync (`sync.js`):** The provided sync logic is a **placeholder**. It simulates network delay and a basic "last-write-wins" conflict resolution. To productionize, this module would be integrated with a real REST or GraphQL API for user authentication and data persistence.
4.  **Recurrence:** Basic recurrence is supported (daily/weekly/monthly), but advanced recurrence logic (e.g., "every Nth Tuesday of the month") is not implemented.

## ⌨️ Accessibility & Keyboard Manifest

| Feature | Keyboard Shortcut / ARIA Attribute | Description |
| :--- | :--- | :--- |
| **Global Search** | `Ctrl + F` (simulated focus) / `aria-label="Global Search"` | Quickly focus the search input. |
| **New Item** | `Alt + N` (simulated) / `aria-label="Quick Create New Item"` | Open the quick-create modal. |
| **Sidebar Toggle** | `aria-expanded`, `aria-controls` | Controls visibility and announces state for screen readers. |
| **Form Fields** | `tabindex`, `aria-required`, `aria-describedby` | Ensures proper focus order, identifies required fields, and links error messages. |
| **Modal Close** | `Escape` key | Closes any active modal or panel. |
| **Theming** | CSS Variables, `@media (prefers-color-scheme)` | Ensures high contrast and respects system preference. |
| **Drag & Drop** | `aria-grabbed`, `aria-dropeffect` | Provides state for assistive technologies during drag operations (limited). |
| **Semantic Markup** | `<nav>`, `<main>`, `<aside>`, `<header>`, `<footer>`, `<button>`, `<a>` | Uses correct HTML elements for roles. |