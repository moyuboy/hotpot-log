import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('E:/hot-pot/tools/qr/package.json');
const QRCode = require('qrcode');
const url = fs.readFileSync('E:/hot-pot/public-url.txt', 'utf8').trim();
await QRCode.toFile('E:/hot-pot/screenshots/public-qrcode.png', url, { width: 640, margin: 3, color: { dark: '#C8281E', light: '#FAF6F0' } });
console.log('QR_URL=' + url);
