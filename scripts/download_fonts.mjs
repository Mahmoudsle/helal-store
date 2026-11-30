import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fontsDir = path.resolve(__dirname, '../public/fonts');

if (!fs.existsSync(fontsDir)) {
  fs.mkdirSync(fontsDir, { recursive: true });
}

const cssUrl = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&family=Tajawal:wght@400;500;700;800;900&family=JetBrains+Mono:wght@400;500;600;700&display=swap';

async function main() {
  console.log('Fetching Google Fonts stylesheet...');
  const res = await fetch(cssUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
  });
  let cssText = await res.text();

  const urlRegex = /url\((https:\/\/fonts\.gstatic\.com\/[^\)]+)\)/g;
  let match;
  const urls = [];
  while ((match = urlRegex.exec(cssText)) !== null) {
    urls.push(match[1]);
  }

  console.log(`Found ${urls.length} font files to download.`);

  for (let i = 0; i < urls.length; i++) {
    const fontUrl = urls[i];
    const urlParts = fontUrl.split('/');
    const originalFileName = urlParts[urlParts.length - 1];
    const localFileName = `font_${i}_${originalFileName}`;
    const localFilePath = path.join(fontsDir, localFileName);

    if (!fs.existsSync(localFilePath)) {
      console.log(`Downloading [${i + 1}/${urls.length}]: ${localFileName}...`);
      const fontRes = await fetch(fontUrl);
      const buffer = Buffer.from(await fontRes.arrayBuffer());
      fs.writeFileSync(localFilePath, buffer);
    }

    cssText = cssText.replaceAll(fontUrl, `/fonts/${localFileName}`);
  }

  const outputCssPath = path.join(fontsDir, 'fonts.css');
  fs.writeFileSync(outputCssPath, cssText, 'utf8');
  console.log(`Successfully generated offline fonts.css at ${outputCssPath}`);
}

main().catch(console.error);
