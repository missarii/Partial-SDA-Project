// Migration script to update all remaining subservers
// This script updates: employment.js, social.js, support.js, therapy.js, transport.js

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filesToUpdate = [
    'employment.js',
    'social.js',
    'support.js',
    'therapy.js',
    'transport.js'
];

async function updateFile(filename) {
    const filepath = path.join(__dirname, 'subservers', filename);
    console.log(`Updating ${filename}...`);

    let content = await fs.readFile(filepath, 'utf8');

    // Remove unused imports
    content = content.replace(
        /import path from "path";\s*\nimport { fileURLToPath } from "url";\s*\nimport fs from "fs\/promises";\s*/g,
        ''
    );

    // Replace file system storage with memory storage
    content = content.replace(
        /\/\/ ---------- FILE.*?----------\s*\nconst __filename.*?\nconst __dirname.*?\nconst UPLOAD_DIR.*?\nawait fs\.mkdir.*?\n\s*const storage = multer\.diskStorage\({[\s\S]*?}\);\s*const upload = multer\({ storage }\);/g,
        `// ---------- MULTER (Memory Storage for MongoDB) ----------
const storage = multer.memoryStorage();
const upload = multer({ 
  storage,
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit per file
});`
    );

    // Update photo upload to use Base64
    content = content.replace(
        /const urls = \(req\.files \|\| \[\]\)\.map\(f => `\/uploads\/\${f\.filename}`\);[\s\S]*?doc\.photos\.push\(\.\.\.urls\);/g,
        `// Convert uploaded files to Base64 and store in MongoDB
    const base64Images = (req.files || []).map(file => {
      const base64 = file.buffer.toString('base64');
      const mimeType = file.mimetype;
      return \`data:\${mimeType};base64,\${base64}\`;
    });
    
    doc.photos.push(...base64Images);`
    );

    // Remove file deletion logic
    content = content.replace(
        /\/\/ remove photo files[\s\S]*?for \(const p of doc\.photos.*?\) {[\s\S]*?try { await fs\.unlink.*?} catch.*?}\s*}/g,
        '// Photos are stored in MongoDB, no file cleanup needed'
    );

    content = content.replace(
        /\/\/ Delete physical file[\s\S]*?const filename = path\.basename\(photoUrl\);[\s\S]*?const full = path\.join\(UPLOAD_DIR.*?\);[\s\S]*?try { await fs\.unlink.*?} catch.*?}/g,
        ''
    );

    content = content.replace(
        /try { await fs\.unlink\(path\.join\(UPLOAD_DIR.*?\)\); } catch \(_\) { }/g,
        ''
    );

    await fs.writeFile(filepath, content, 'utf8');
    console.log(`✓ Updated ${filename}`);
}

async function main() {
    console.log('Starting migration...\n');

    for (const file of filesToUpdate) {
        try {
            await updateFile(file);
        } catch (error) {
            console.error(`Error updating ${file}:`, error.message);
        }
    }

    console.log('\nMigration complete!');
}

main().catch(console.error);
