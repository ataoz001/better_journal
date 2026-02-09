// ── State ──

let entries = [];
let currentEntryId = null;
let saveTimeout = null;

// Font size controls
const DEFAULT_FONT_SIZE = 15;
const FONT_STEP = 1;
const MIN_FONT_SIZE = 10;
const MAX_FONT_SIZE = 32;
let currentFontSize = DEFAULT_FONT_SIZE;
let shiftAlone = false;
let lastShiftTapTime = 0;

// ── DOM ──

const landingView  = document.getElementById('landing');
const editorView   = document.getElementById('editor');
const entriesList  = document.getElementById('entries-list');
const newBtn       = document.getElementById('new-btn');
const backBtn      = document.getElementById('back-btn');
const deleteBtn    = document.getElementById('delete-btn');
const textarea     = document.getElementById('editor-textarea');
const rendered     = document.getElementById('editor-rendered');

// ── Init ──

loadEntries();

// ── Event Listeners ──

newBtn.addEventListener('click', createEntry);
backBtn.addEventListener('click', goHome);
deleteBtn.addEventListener('click', deleteEntry);
textarea.addEventListener('input', onInput);
textarea.addEventListener('scroll', syncScroll);
document.addEventListener('keydown', handleKeydown);
document.addEventListener('keyup', handleKeyup);

// ── API ──

async function loadEntries() {
    try {
        const res = await fetch('/api/entries');
        entries = await res.json();
        renderEntries();
    } catch (e) {
        console.error('Failed to load entries:', e);
    }
}

async function createEntry() {
    try {
        const res = await fetch('/api/entries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: '' })
        });
        const entry = await res.json();
        entries.unshift(entry);
        openEditor(entry.id);
    } catch (e) {
        console.error('Failed to create entry:', e);
    }
}

async function saveEntry() {
    if (!currentEntryId) return;
    const entry = entries.find(e => e.id === currentEntryId);
    if (!entry) return;

    entry.content = textarea.value;
    entry.updated = new Date().toISOString();

    try {
        await fetch(`/api/entries/${currentEntryId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: entry.content })
        });
    } catch (e) {
        console.error('Failed to save entry:', e);
    }
}

async function deleteEntry() {
    if (!currentEntryId) return;
    try {
        await fetch(`/api/entries/${currentEntryId}`, { method: 'DELETE' });
        entries = entries.filter(e => e.id !== currentEntryId);
        currentEntryId = null;
        goHome();
    } catch (e) {
        console.error('Failed to delete entry:', e);
    }
}

// ── Views ──

function openEditor(id) {
    currentEntryId = id;
    const entry = entries.find(e => e.id === id);
    if (!entry) return;

    textarea.value = entry.content;
    updateHighlight();

    landingView.classList.remove('active');
    editorView.classList.remove('active', 'fade-in');
    void editorView.offsetWidth;
    editorView.classList.add('active', 'fade-in');

    setTimeout(() => {
        textarea.focus();
        textarea.selectionStart = textarea.selectionEnd = textarea.value.length;
    }, 80);
}

async function goHome() {
    if (currentEntryId) {
        await saveEntry();

        // Remove empty entries
        const entry = entries.find(e => e.id === currentEntryId);
        if (entry && !entry.content.trim()) {
            try {
                await fetch(`/api/entries/${currentEntryId}`, { method: 'DELETE' });
            } catch (e) { /* ignore */ }
            entries = entries.filter(e => e.id !== currentEntryId);
        }
    }

    currentEntryId = null;

    editorView.classList.remove('active', 'fade-in');
    landingView.classList.remove('active', 'fade-in');
    void landingView.offsetWidth;
    landingView.classList.add('active', 'fade-in');

    renderEntries();
}

// ── Input handling ──

function onInput() {
    updateHighlight();
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(saveEntry, 800);
}

function syncScroll() {
    rendered.scrollTop = textarea.scrollTop;
    rendered.scrollLeft = textarea.scrollLeft;
}

function handleKeydown(e) {
    const inEditor = editorView.classList.contains('active');

    // Track if Shift is pressed alone (for double-tap detection)
    if (e.key === 'Shift') {
        shiftAlone = true;
    } else if (e.shiftKey) {
        shiftAlone = false;
    }

    // Escape → go home
    if (e.key === 'Escape' && inEditor) {
        goHome();
    }

    // Shift + ArrowUp → increase font size
    if (e.shiftKey && e.key === 'ArrowUp' && inEditor) {
        e.preventDefault();
        shiftAlone = false;
        changeFontSize(FONT_STEP);
    }

    // Shift + ArrowDown → decrease font size
    if (e.shiftKey && e.key === 'ArrowDown' && inEditor) {
        e.preventDefault();
        shiftAlone = false;
        changeFontSize(-FONT_STEP);
    }

    // Tab → insert spaces
    if (e.key === 'Tab' && inEditor) {
        e.preventDefault();
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        textarea.value = textarea.value.substring(0, start) + '    ' + textarea.value.substring(end);
        textarea.selectionStart = textarea.selectionEnd = start + 4;
        onInput();
    }
}

function handleKeyup(e) {
    // Double-tap Shift → reset font size
    if (e.key === 'Shift' && shiftAlone) {
        const now = Date.now();
        if (now - lastShiftTapTime < 400) {
            currentFontSize = DEFAULT_FONT_SIZE;
            applyFontSize();
            lastShiftTapTime = 0;
        } else {
            lastShiftTapTime = now;
        }
    }
    shiftAlone = false;
}

function changeFontSize(delta) {
    currentFontSize = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, currentFontSize + delta));
    applyFontSize();
}

function applyFontSize() {
    textarea.style.fontSize = currentFontSize + 'px';
    rendered.style.fontSize = currentFontSize + 'px';
}

// ── Markdown highlighting ──

function updateHighlight() {
    const raw = textarea.value;
    let highlighted = highlightMarkdown(raw);

    // Ensure trailing newline renders in the div
    if (raw.endsWith('\n') || raw === '') {
        highlighted += '\n';
    }

    rendered.innerHTML = highlighted;
}

function highlightMarkdown(raw) {
    // Escape HTML entities first
    let text = raw
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    return text.split('\n').map(processLine).join('\n');
}

function processLine(line) {
    // Heading: # through ######
    const headingMatch = line.match(/^(#{1,6})\s(.*)/);
    if (headingMatch) {
        const level = headingMatch[1].length;
        return `<span class="md-sym">${headingMatch[1]} </span><span class="md-h md-h${level}">${applyInline(headingMatch[2])}</span>`;
    }

    // Blockquote (> becomes &gt; after escaping)
    const bqMatch = line.match(/^(&gt;)\s?(.*)/);
    if (bqMatch) {
        return `<span class="md-sym">${bqMatch[1]} </span><span class="md-bq">${applyInline(bqMatch[2])}</span>`;
    }

    // Horizontal rule (---, ***, ___)
    if (/^[-*_]{3,}\s*$/.test(line)) {
        return `<span class="md-hr">${line}</span>`;
    }

    // Unordered list
    const ulMatch = line.match(/^(\s*)([-*+])\s(.*)/);
    if (ulMatch) {
        return `${ulMatch[1]}<span class="md-sym">${ulMatch[2]} </span>${applyInline(ulMatch[3])}`;
    }

    // Ordered list
    const olMatch = line.match(/^(\s*)(\d+\.)\s(.*)/);
    if (olMatch) {
        return `${olMatch[1]}<span class="md-sym">${olMatch[2]} </span>${applyInline(olMatch[3])}`;
    }

    return applyInline(line);
}

function applyInline(text) {
    // Inline code: `code`
    text = text.replace(/`([^`]+)`/g,
        '<span class="md-sym">`</span><span class="md-code">$1</span><span class="md-sym">`</span>');

    // Bold: **text** or __text__
    text = text.replace(/\*\*(.+?)\*\*/g,
        '<span class="md-sym">**</span><span class="md-bold">$1</span><span class="md-sym">**</span>');
    text = text.replace(/__(.+?)__/g,
        '<span class="md-sym">__</span><span class="md-bold">$1</span><span class="md-sym">__</span>');

    // Strikethrough: ~~text~~
    text = text.replace(/~~(.+?)~~/g,
        '<span class="md-sym">~~</span><span class="md-strike">$1</span><span class="md-sym">~~</span>');

    // Italic: *text* or _text_ (not inside bold markers)
    text = text.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g,
        '<span class="md-sym">*</span><span class="md-italic">$1</span><span class="md-sym">*</span>');
    text = text.replace(/(?<!_)_(?!_)(.+?)(?<!_)_(?!_)/g,
        '<span class="md-sym">_</span><span class="md-italic">$1</span><span class="md-sym">_</span>');

    // Links: [text](url)
    text = text.replace(/(\[)(.+?)(\]\()(.+?)(\))/g,
        '<span class="md-sym">$1</span><span class="md-link">$2</span><span class="md-sym">$3$4$5</span>');

    return text;
}

// ── Entries list rendering ──

function getTitle(content) {
    if (!content || !content.trim()) return 'untitled';
    const firstLine = content.trim().split('\n')[0];
    return firstLine.replace(/^#+\s*/, '').substring(0, 60).trim() || 'untitled';
}

function formatDate(iso) {
    const d = new Date(iso);
    const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
    return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function renderEntries() {
    if (entries.length === 0) {
        entriesList.innerHTML = '<div class="empty-state">no entries yet</div>';
        return;
    }

    entriesList.innerHTML = entries.map(entry => `
        <button class="entry-item" data-id="${entry.id}">
            ${escapeHtml(getTitle(entry.content))}
            <div class="entry-date">${formatDate(entry.created)}</div>
        </button>
    `).join('');

    entriesList.querySelectorAll('.entry-item').forEach(el => {
        el.addEventListener('click', () => openEditor(el.dataset.id));
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
