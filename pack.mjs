// After `vite build`: puts the finished site into one .zip beside its folder, for hosts that take an upload (Cloudflare
// Pages, itch.io, Netlify). Written by hand so that nothing more needs installing, and with forward slashes in the
// names, which Windows' own "compress" does not promise and web hosts insist on.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../05_上線版本/', import.meta.url));
const SITE = path.join(OUT, '網站檔案');
const ZIP = path.join(OUT, 'taiwan-butterfly-park.zip');

const files = fs.readdirSync(SITE, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.join(f.parentPath, f.name)).sort();
const now = new Date();
const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
const body = [], list = [];
let at = 0;
for (const f of files) {
  const name = Buffer.from(path.relative(SITE, f).split(path.sep).join('/'));
  const raw = fs.readFileSync(f), data = zlib.deflateRawSync(raw, { level: 9 });
  const h = Buffer.alloc(26); // the part that both headers share: version, UTF-8 names, deflate, time, crc, sizes, name
  h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(time, 6); h.writeUInt16LE(date, 8);
  h.writeUInt32LE(zlib.crc32(raw), 10); h.writeUInt32LE(data.length, 14); h.writeUInt32LE(raw.length, 18); h.writeUInt16LE(name.length, 22);
  body.push(Buffer.from('PK\x03\x04'), h, name, data);
  const tail = Buffer.alloc(14); // comment, disk, attributes (none), where the file starts
  tail.writeUInt32LE(at, 10);
  list.push(Buffer.from('PK\x01\x02\x14\x00'), h, tail, name);
  at += 4 + 26 + name.length + data.length;
}
const dir = Buffer.concat(list), end = Buffer.alloc(18);
end.writeUInt16LE(files.length, 4); end.writeUInt16LE(files.length, 6); end.writeUInt32LE(dir.length, 8); end.writeUInt32LE(at, 12);
fs.writeFileSync(ZIP, Buffer.concat([...body, dir, Buffer.from('PK\x05\x06'), end]));
const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
const sizes = files.map((f) => fs.statSync(f).size);
console.log(`\n上線版本做好了：05_上線版本/網站檔案（${files.length} 個檔案，共 ${mb(sizes.reduce((a, b) => a + b, 0))}，最大的 ${mb(Math.max(...sizes))}）`);
console.log(`壓縮檔：05_上線版本/taiwan-butterfly-park.zip（${mb(fs.statSync(ZIP).size)}）\n`);
