/**
 * calendar.js
 * Handles the logic and rendering for the calendar view.
 */

import { appState, saveItem, deleteItem } from './storage.js';
import { showModal, hideModal, showSnackbar } from './ui.js';
import { attachFormSubmit, resetForm, populateForm, clearAttachmentList, handleAttachmentDropzone, prepareEventData } from './app.js';

const calendarGrid = document.getElementById('calendar-grid');
const currentMonthYearDisplay = document.getElementById('current-month-year');
const prevMonthBtn = document.getElementById('prev-month');
const nextMonthBtn = document.getElementById('next-month');
const viewSwitcher = document.querySelector('.view-switcher');

let currentView = 'month'; // 'month', 'week', 'day'
let currentDay = dayjs();

/**
 * Initializes calendar controls and renders the initial view.
 */
export function initializeCalendar() {
    dayjs.locale(dayjs.locales.en); // Ensure English locale for weekday names

    // Controls
    prevMonthBtn.addEventListener('click', () => changeMonth(-1));
    nextMonthBtn.addEventListener('click', () => changeMonth(1));
    viewSwitcher.addEventListener('click', handleViewSwitch);

    // Initial render
    renderCalendar();
}

/**
 * Changes the displayed month and re-renders the calendar.
 * @param {number} delta - -1 for previous month, 1 for next month.
 */
function changeMonth(delta) {
    currentDay = currentDay.add(delta, 'month');
    renderCalendar();
}

/**
 * Handles clicks on the view switcher buttons.
 * @param {Event} e
 */
function handleViewSwitch(e) {
    const button = e.target.closest('button');
    if (!button || !button.dataset.view) return;

    // Update active button style
    viewSwitcher.querySelectorAll('button').forEach(btn => btn.classList.remove('active'));
    button.classList.add('active');

    currentView = button.dataset.view;
    renderCalendar();
}

/**
 * Renders the calendar based on the current view and month.
 */
export function renderCalendar() {
    const startOfMonth = currentDay.startOf('month');
    const endOfMonth = currentDay.endOf('month');
    const allEvents = appState.events;
    
    // Clear the grid
    calendarGrid.innerHTML = '';
    
    // Update month title
    currentMonthYearDisplay.textContent = currentDay.format('MMMM YYYY');

    // Headers (Sun-Sat)
    const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    weekDays.forEach(day => {
        const header = document.createElement('div');
        header.className = 'calendar-day-header';
        header.textContent = day;
        calendarGrid.appendChild(header);
    });

    // Determine grid start/end points
    const startDay = startOfMonth.startOf('week');
    const endDay = endOfMonth.endOf('week');

    let date = startDay;
    const today = dayjs();

    // Loop through days
    while (date.isBefore(endDay) || date.isSame(endDay, 'day')) {
        const dayElement = document.createElement('div');
        dayElement.className = 'calendar-day';
        dayElement.setAttribute('role', 'gridcell');

        const dateStr = date.format('YYYY-MM-DD');
        dayElement.setAttribute('data-date', dateStr);

        // Add CSS classes for visual state
        if (date.month() !== currentDay.month()) {
            dayElement.classList.add('inactive-month');
        }
        if (date.isSame(today, 'day')) {
            dayElement.classList.add('today');
        }

        // Add day number
        const dayNumber = document.createElement('span');
        dayNumber.className = 'calendar-day-number';
        dayNumber.textContent = date.date();
        dayElement.appendChild(dayNumber);

        // Filter events for this day
        const eventsForDay = allEvents.filter(event => {
            // Check recurrence logic (basic implementation)
            const eventDate = dayjs(event.date);

            if (event.recurrence === 'daily') {
                return date.isSameOrAfter(eventDate, 'day');
            }
            if (event.recurrence === 'weekly') {
                return date.isSameOrAfter(eventDate, 'day') && date.day() === eventDate.day();
            }
            if (event.recurrence === 'monthly') {
                return date.isSameOrAfter(eventDate, 'day') && date.date() === eventDate.date();
            }

            // Single event
            return eventDate.isSame(date, 'day');
        }).sort((a, b) => dayjs(a.date).valueOf() - dayjs(b.date).valueOf()); // Sort by time

        // Render events
        eventsForDay.forEach(event => {
            const eventEl = document.createElement('div');
            eventEl.className = `calendar-event event-task ${event.type}`;
            eventEl.textContent = `${dayjs(event.date).format('HH:mm')} - ${event.title}`;
            eventEl.setAttribute('data-id', event.id);
            eventEl.setAttribute('tabindex', '0');
            eventEl.setAttribute('aria-label', `Event: ${event.title} at ${dayjs(event.date).format('h:mm A')}`);
            eventEl.addEventListener('click', (e) => {
                e.stopPropagation();
                editItem('event', event.id);
            });
            dayElement.appendChild(eventEl);
        });

        // Click handler for quick create (only on current month/active days)
        if (date.month() === currentDay.month()) {
            dayElement.addEventListener('click', () => {
                quickCreateItem(dateStr);
            });
        }

        calendarGrid.appendChild(dayElement);

        date = date.add(1, 'day');
    }

    // Adjust grid layout for current view
    if (currentView === 'month') {
        // Calculate number of weeks (rows)
        const numDays = date.diff(startDay, 'day');
        const numRows = (numDays / 7) + 1;
        calendarGrid.style.gridTemplateRows = `repeat(${numRows}, auto) 1fr`; // Auto for headers, 1fr for days
    } else {
        // Simple day/week view not fully implemented but would involve different grid logic
        // For now, only month view is functional.
        console.warn(`Calendar view "${currentView}" is not fully implemented. Displaying Month view.`);
    }
}

/**
 * Opens the modal to create a new event/task for a specific date.
 * @param {string} dateStr - YYYY-MM-DD string.
 */
function quickCreateItem(dateStr) {
    const form = document.getElementById('item-form');
    resetForm(form);
    clearAttachmentList('item-attachment-list');

    // Pre-populate date field
    document.getElementById('item-date').value = dateStr;
    document.getElementById('item-time').value = dayjs().format('HH:mm');

    attachFormSubmit('event', handleEventSave);
    handleAttachmentDropzone('item'); // Re-enable file handling for the new item

    showModal('New Event or Task', false);
}

/**
 * Handles the logic for saving or updating an event/task.
 * @param {Event} e - The form submit event.
 * @param {string | null} existingId - The ID of the item if editing.
 */
export async function handleEventSave(e, existingId = null) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const itemData = prepareEventData(formData, existingId);

    try {
        await saveItem('event', itemData);
        hideModal();
        showSnackbar(existingId ? `Event "${itemData.title}" updated.` : `Event "${itemData.title}" created.`);
        renderCalendar();
    } catch (error) {
        console.error('Failed to save event:', error);
        showSnackbar('Error saving item.', null);
    }
}

/**
 * Handles the deletion of an event/task.
 * @param {string} id - The ID of the item to delete.
 * @param {string} title - The title of the item for the confirmation message.
 */
export async function handleEventDelete(id, title) {
    if (confirm(`Are you sure you want to delete the item: "${title}"?`)) {
        try {
            const deletedItem = await deleteItem('event', id);
            hideModal();
            renderCalendar();
            showSnackbar(`Event "${title}" deleted.`, () => {
                // Undo functionality
                saveItem('event', deletedItem).then(() => {
                    showSnackbar(`Deletion of "${title}" undone.`);
                    renderCalendar();
                });
            });
        } catch (error) {
            console.error('Failed to delete event:', error);
            showSnackbar('Error deleting item.', null);
        }
    }
}

/**
 * Opens the modal to edit an existing item.
 * @param {string} type - 'event' or 'task'
 * @param {string} id - The item ID.
 */
export function editItem(type, id) {
    const item = appState.events.find(i => i.id === id);
    if (!item) {
        showSnackbar('Item not found.', null);
        return;
    }

    const form = document.getElementById('item-form');
    resetForm(form);
    clearAttachmentList('item-attachment-list');

    // Populate form fields
    populateForm(form, item);
    // Separate date and time for inputs
    if (item.date) {
        const dateTime = dayjs(item.date);
        document.getElementById('item-date').value = dateTime.format('YYYY-MM-DD');
        document.getElementById('item-time').value = dateTime.format('HH:mm');
    }
    // Tags
    if (item.tags && Array.isArray(item.tags)) {
        document.getElementById('item-tags').value = item.tags.join(', ');
    }
    // Attachments
    item.attachments.forEach(file => {
        // Need to find the full file object from appState.files to get its URL/Blob info for the list
        const fullFile = appState.files.find(f => f.id === file.id);
        if (fullFile) {
            // This is a simplified way to re-render the list items in the modal.
            // In a real app, the file list would be managed more robustly.
            const list = document.getElementById('item-attachment-list');
            list.innerHTML += `<li data-file-id="${fullFile.id}">
                                    <span class="file-name">${fullFile.name}</span>
                                    <button type="button" class="icon-button small delete-file" data-file-id="${fullFile.id}" aria-label="Remove from item"><i class="icon-close"></i></button>
                                </li>`;
        }
    });

    // Re-attach save handler with existing ID
    attachFormSubmit('event', (e) => handleEventSave(e, id));
    handleAttachmentDropzone('item'); // Re-enable file handling

    // Add delete handler
    const deleteBtn = document.getElementById('item-delete-btn');
    deleteBtn.onclick = () => handleEventDelete(id, item.title);

    showModal(`Edit ${item.type.charAt(0).toUpperCase() + item.type.slice(1)}`, true);
}