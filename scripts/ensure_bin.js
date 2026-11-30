import fs from 'node:fs';
import path from 'node:path';

const binDir = path.resolve('node_modules/.bin');
if (!fs.existsSync(binDir)) {
  fs.mkdirSync(binDir, { recursive: true });
}

// Vite wrapper
const viteCmd = `@ECHO off
node "%~dp0\\..\\vite\\bin\\vite.js" %*
`;
fs.writeFileSync(path.join(binDir, 'vite.cmd'), viteCmd, 'utf8');

// TSX wrapper
const tsxCmd = `@ECHO off
node "%~dp0\\..\\tsx\\dist\\cli.mjs" %*
`;
fs.writeFileSync(path.join(binDir, 'tsx.cmd'), tsxCmd, 'utf8');

console.log('✅ Created .bin wrappers for vite and tsx in node_modules/.bin');
