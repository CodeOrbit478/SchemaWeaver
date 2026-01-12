/**
 * Migration script to organize sessions into named subfolders
 * Format: data/sessions/sessionname-dd-mm-yyyy/session.json
 */

const fs = require('fs').promises;
const path = require('path');

const SESSIONS_DIR = path.join(__dirname, 'data', 'sessions');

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
 * Migrate a single session file
 */
async function migrateSession(fileName) {
    const oldPath = path.join(SESSIONS_DIR, fileName);

    try {
        // Read session data
        const content = await fs.readFile(oldPath, 'utf-8');
        const sessionData = JSON.parse(content);

        // Generate folder name
        const folderName = generateFolderName(sessionData);
        const sessionFolder = path.join(SESSIONS_DIR, folderName);

        // Create folder
        await fs.mkdir(sessionFolder, { recursive: true });

        // New file path (keeping original filename inside folder)
        const newPath = path.join(sessionFolder, fileName);

        // Move file
        await fs.rename(oldPath, newPath);

        console.log(`✓ Migrated: ${fileName} → ${folderName}/${fileName}`);
        return { success: true, fileName, folderName };
    } catch (error) {
        console.error(`✗ Failed to migrate ${fileName}:`, error.message);
        return { success: false, fileName, error: error.message };
    }
}

/**
 * Main migration function
 */
async function migrateAllSessions() {
    console.log('Starting session migration...\n');

    try {
        // Read all files in sessions directory
        const files = await fs.readdir(SESSIONS_DIR);
        const sessionFiles = files.filter(file => file.endsWith('.json'));

        if (sessionFiles.length === 0) {
            console.log('No session files found to migrate.');
            return;
        }

        console.log(`Found ${sessionFiles.length} session file(s) to migrate.\n`);

        // Migrate each session
        const results = [];
        for (const file of sessionFiles) {
            const result = await migrateSession(file);
            results.push(result);
        }

        // Summary
        const successful = results.filter(r => r.success).length;
        const failed = results.filter(r => !r.success).length;

        console.log('\n' + '='.repeat(50));
        console.log(`Migration complete!`);
        console.log(`Successful: ${successful}`);
        console.log(`Failed: ${failed}`);
        console.log('='.repeat(50));

    } catch (error) {
        console.error('Migration failed:', error);
        process.exit(1);
    }
}

// Run migration
migrateAllSessions();