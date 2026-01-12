/**
 * Simple Node.js server for handling session storage
 */

const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const app = express();

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.static('.'));

// CORS middleware for development
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
        res.sendStatus(200);
    } else {
        next();
    }
});

const SESSIONS_DIR = path.join(__dirname, 'data', 'sessions');

/**
 * Ensure sessions directory exists
 */
async function ensureSessionsDir() {
    try {
        await fs.access(SESSIONS_DIR);
    } catch {
        await fs.mkdir(SESSIONS_DIR, { recursive: true });
    }
}

/**
 * Convert session name to a safe folder name
 */
function sanitizeFolderName(name) {
    return name
        .replace(/[^a-zA-Z0-9\s-]/g, '') // Remove special chars except spaces and hyphens
        .replace(/\s+/g, '-') // Replace spaces with hyphens
        .replace(/-+/g, '-') // Replace multiple hyphens with single hyphen
        .toLowerCase()
        .substring(0, 50); // Limit length
}

/**
 * Format date to dd-mm-yyyy
 */
function formatDate(dateString) {
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}-${month}-${year}`;
}

/**
 * Generate session folder name from session data
 */
function generateFolderName(sessionData) {
    const sanitizedName = sanitizeFolderName(sessionData.name || 'unnamed-session');
    const dateStr = formatDate(sessionData.createdAt || new Date().toISOString());
    return `${sanitizedName}-${dateStr}`;
}

/**
 * Get session file path - now includes subfolder
 */
function getSessionPath(sessionId, sessionData = null) {
    // If sessionData is provided, create path with subfolder
    if (sessionData) {
        const folderName = generateFolderName(sessionData);
        return path.join(SESSIONS_DIR, folderName, `${sessionId}.json`);
    }

    // Otherwise, just return the direct path (for backwards compatibility during migration)
    return path.join(SESSIONS_DIR, `${sessionId}.json`);
}

/**
 * Find session file in any subfolder
 */
async function findSessionFile(sessionId) {
    // First check if file exists in root (old structure)
    const rootPath = path.join(SESSIONS_DIR, `${sessionId}.json`);
    try {
        await fs.access(rootPath);
        return rootPath;
    } catch {}

    // Search in subfolders
    try {
        const entries = await fs.readdir(SESSIONS_DIR, { withFileTypes: true });
        const folders = entries.filter(entry => entry.isDirectory());

        for (const folder of folders) {
            const sessionPath = path.join(SESSIONS_DIR, folder.name, `${sessionId}.json`);
            try {
                await fs.access(sessionPath);
                return sessionPath;
            } catch {}
        }
    } catch {}

    return null;
}

/**
 * Get all sessions from subfolders
 */
app.get('/api/sessions', async (req, res) => {
    try {
        await ensureSessionsDir();
        const sessions = [];

        // Read all entries in sessions directory
        const entries = await fs.readdir(SESSIONS_DIR, { withFileTypes: true });

        // Process both old structure (files in root) and new structure (subfolders)
        for (const entry of entries) {
            if (entry.isDirectory()) {
                // New structure: read session files from subfolders
                const folderPath = path.join(SESSIONS_DIR, entry.name);
                try {
                    const files = await fs.readdir(folderPath);
                    const sessionFiles = files.filter(file => file.endsWith('.json'));

                    for (const file of sessionFiles) {
                        try {
                            const content = await fs.readFile(path.join(folderPath, file), 'utf-8');
                            sessions.push(JSON.parse(content));
                        } catch (error) {
                            console.error(`Error reading session file ${entry.name}/${file}:`, error);
                        }
                    }
                } catch (error) {
                    console.error(`Error reading folder ${entry.name}:`, error);
                }
            } else if (entry.name.endsWith('.json')) {
                // Old structure: session files in root (backwards compatibility)
                try {
                    const content = await fs.readFile(path.join(SESSIONS_DIR, entry.name), 'utf-8');
                    sessions.push(JSON.parse(content));
                } catch (error) {
                    console.error(`Error reading session file ${entry.name}:`, error);
                }
            }
        }

        // Filter out null sessions and sort by update time
        const validSessions = sessions
            .filter(session => session !== null)
            .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

        res.json(validSessions);
    } catch (error) {
        console.error('Error getting sessions:', error);
        res.status(500).json({ error: 'Failed to get sessions' });
    }
});

/**
 * Get a specific session
 */
app.get('/api/sessions/:sessionId', async (req, res) => {
    try {
        const sessionPath = await findSessionFile(req.params.sessionId);

        if (!sessionPath) {
            return res.status(404).json({ error: 'Session not found' });
        }

        const content = await fs.readFile(sessionPath, 'utf-8');
        const session = JSON.parse(content);
        res.json(session);
    } catch (error) {
        console.error('Error getting session:', error);
        res.status(500).json({ error: 'Failed to get session' });
    }
});

/**
 * Save or update a session
 */
app.put('/api/sessions/:sessionId', async (req, res) => {
    try {
        await ensureSessionsDir();
        const sessionData = req.body;

        // Ensure the session has the correct ID
        sessionData.id = req.params.sessionId;
        sessionData.updatedAt = new Date().toISOString();

        // Get the session path with subfolder
        const sessionPath = getSessionPath(req.params.sessionId, sessionData);
        const sessionFolder = path.dirname(sessionPath);

        // Create the session subfolder
        await fs.mkdir(sessionFolder, { recursive: true });

        await fs.writeFile(sessionPath, JSON.stringify(sessionData, null, 2));
        res.json({ success: true, message: 'Session saved' });
    } catch (error) {
        console.error('Error saving session:', error);
        res.status(500).json({ error: 'Failed to save session' });
    }
});

/**
 * Create a new session
 */
app.post('/api/sessions', async (req, res) => {
    try {
        await ensureSessionsDir();
        const sessionId = req.body.id || Date.now().toString();

        const sessionData = {
            ...req.body,
            id: sessionId,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        // Get the session path with subfolder
        const sessionPath = getSessionPath(sessionId, sessionData);
        const sessionFolder = path.dirname(sessionPath);

        // Create the session subfolder
        await fs.mkdir(sessionFolder, { recursive: true });

        await fs.writeFile(sessionPath, JSON.stringify(sessionData, null, 2));
        res.json({ success: true, sessionId, message: 'Session created' });
    } catch (error) {
        console.error('Error creating session:', error);
        res.status(500).json({ error: 'Failed to create session' });
    }
});

/**
 * Delete a session
 */
app.delete('/api/sessions/:sessionId', async (req, res) => {
    try {
        const sessionPath = await findSessionFile(req.params.sessionId);

        if (!sessionPath) {
            return res.status(404).json({ error: 'Session not found' });
        }

        // Delete the session file
        await fs.unlink(sessionPath);

        // Try to remove the parent folder if it's empty
        const sessionFolder = path.dirname(sessionPath);
        if (sessionFolder !== SESSIONS_DIR) {
            try {
                const folderContents = await fs.readdir(sessionFolder);
                if (folderContents.length === 0) {
                    await fs.rmdir(sessionFolder);
                }
            } catch (error) {
                // Ignore errors when trying to remove folder
            }
        }

        res.json({ success: true, message: 'Session deleted' });
    } catch (error) {
        console.error('Error deleting session:', error);
        res.status(500).json({ error: 'Failed to delete session' });
    }
});

/**
 * Health check endpoint
 */
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Sessions directory: ${SESSIONS_DIR}`);
});