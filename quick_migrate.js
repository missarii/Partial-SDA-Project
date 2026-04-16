#!/usr/bin/env node

// Quick migration script for remaining files
import fs from 'fs/promises';

const files = ['therapy.js', 'social.js', 'support.js'];

for (const file of files) {
    const path = `./subservers/${file}`;
    console.log(`Processing ${file}...`);

    let content = await fs.readFile(path, 'utf8');

    // 1. Remove unused imports
    content = content.replace(/import path from ["']path["'];?\s*/g, '');
    content = content.replace(/import { fileURLToPath } from ["']url["'];?\s*/g, '');
    content = content.replace(/import fs from ["']fs\/promises["'];?\s*/g, '');

    // 2. Remove file path setup
    content = content.replace(/const __filename = fileURLToPath\(import\.meta\.url\);?\s*/g, '');
    content = content.replace(/const __dirname = path\.dirname\(__filename\);?\s*/g, '');
    content = content.replace(/const UPLOAD_DIR = path\.join\(__dirname.*?\);?\s*/g, '');
    content = content.replace(/await fs\.mkdir\(UPLOAD_DIR.*?\);?\s*/g, '');

    // 3. Replace multer.diskStorage with multer.memoryStorage
    content = content.replace(
        /const storage = multer\.diskStorage\({[\s\S]*?}\);/g,
        'const storage = multer.memoryStorage();'
    );

    // 4. Update photo upload logic to use Base64
    content = content.replace(
        /const newUrls = req\.files\.map\(f => `\/uploads\/\${f\.filename}`\);/g,
        `const base64Images = req.files.map(file => {
      const base64 = file.buffer.toString('base64');
      const mimeType = file.mimetype;
      return \`data:\${mimeType};base64,\${base64}\`;
    });`
    );

    content = content.replace(/doc\.photos = \[\.\.\.doc\.photos, \.\.\.newUrls\]/g, 'doc.photos = [...doc.photos, ...base64Images]');
    content = content.replace(/doc\.photo = `\/uploads\/\${file\.filename}`;/g, `const base64 = file.buffer.toString('base64');
    const mimeType = file.mimetype;
    doc.photo = \`data:\${mimeType};base64,\${base64}\`;`);

    // 5. Remove file deletion logic
    content = content.replace(/try { await fs\.unlink\(path\.join\(UPLOAD_DIR.*?\); } catch \(_\) { }/g, '');
    content = content.replace(/for \(const .*? of doc\.photos.*?\) {[\s\S]*?try { await fs\.unlink.*?} catch.*?}\s*}/g, '// Photos are stored in MongoDB, no file cleanup needed');

    await fs.writeFile(path, content, 'utf8');
    console.log(`✓ Updated ${file}`);
}

console.log('\nAll files updated!');
