const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const ENTRIES_DIR = path.join(__dirname, 'entries');

// Ensure entries directory exists
if (!fs.existsSync(ENTRIES_DIR)) {
    fs.mkdirSync(ENTRIES_DIR);
}

app.use(express.json());
app.use(express.static(__dirname));

// GET all entries
app.get('/api/entries', (req, res) => {
    const files = fs.readdirSync(ENTRIES_DIR).filter(f => f.endsWith('.md'));

    const entries = files.map(f => {
        const id = path.basename(f, '.md');
        const filePath = path.join(ENTRIES_DIR, f);
        const content = fs.readFileSync(filePath, 'utf-8');
        const stats = fs.statSync(filePath);
        return {
            id,
            content,
            created: new Date(parseInt(id)).toISOString(),
            updated: stats.mtime.toISOString()
        };
    });

    // Newest first
    entries.sort((a, b) => parseInt(b.id) - parseInt(a.id));
    res.json(entries);
});

// POST — create new entry
app.post('/api/entries', (req, res) => {
    const id = Date.now().toString();
    const filePath = path.join(ENTRIES_DIR, `${id}.md`);
    fs.writeFileSync(filePath, req.body.content || '', 'utf-8');
    res.json({
        id,
        content: req.body.content || '',
        created: new Date(parseInt(id)).toISOString(),
        updated: new Date().toISOString()
    });
});

// PUT — update entry
app.put('/api/entries/:id', (req, res) => {
    const filePath = path.join(ENTRIES_DIR, `${req.params.id}.md`);
    if (!fs.existsSync(filePath)) {
        return res.status(404).json({ error: 'not found' });
    }
    fs.writeFileSync(filePath, req.body.content || '', 'utf-8');
    res.json({ success: true });
});

// DELETE — remove entry
app.delete('/api/entries/:id', (req, res) => {
    const filePath = path.join(ENTRIES_DIR, `${req.params.id}.md`);
    if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
    }
    res.json({ success: true });
});

app.listen(PORT, () => {
    console.log(`\n  writer is running at http://localhost:${PORT}\n`);
});

