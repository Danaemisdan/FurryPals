import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const distDir = path.resolve('dist');
const iconsDir = path.join(distDir, 'icons');
const ortDir = path.join(distDir, 'ort');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(iconsDir, { recursive: true });
fs.mkdirSync(ortDir, { recursive: true });

// Copy static HTML/manifest files
fs.copyFileSync('src/manifest.json', path.join(distDir, 'manifest.json'));
fs.copyFileSync('src/demo.html', path.join(distDir, 'demo.html'));
fs.copyFileSync('src/chat-input.html', path.join(distDir, 'chat-input.html'));
fs.copyFileSync('src/ai/offscreen.html', path.join(distDir, 'offscreen.html'));

// Copy pdf.js worker locally
fs.copyFileSync(
  'node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
  path.join(distDir, 'pdf.worker.min.mjs')
);

// Copy ONNX Runtime Web WASM + MJS runtimes (supports WebGPU jsep & WASM asyncify)
for (const fname of fs.readdirSync('node_modules/onnxruntime-web/dist')) {
  if (/^ort-wasm-simd-threaded.*\.(mjs|wasm)$/.test(fname)) {
    fs.copyFileSync(
      path.join('node_modules/onnxruntime-web/dist', fname),
      path.join(ortDir, fname)
    );
  }
}

function makePng(size) {
  const pixels = Buffer.alloc(size * size * 4, 0);
  const cx = size / 2;
  const cy = size / 2;
  const rBg = size * 0.46;

  function setPixel(x, y, r, g, b, a) {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    pixels[idx] = r;
    pixels[idx + 1] = g;
    pixels[idx + 2] = b;
    pixels[idx + 3] = a;
  }

  function fillCircle(px, py, rad, r, g, b) {
    for (let y = Math.floor(py - rad - 1); y <= Math.ceil(py + rad + 1); y++) {
      for (let x = Math.floor(px - rad - 1); x <= Math.ceil(px + rad + 1); x++) {
        const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
        if (d <= rad) {
          setPixel(x, y, r, g, b, 255);
        } else if (d < rad + 1) {
          const alpha = Math.round((1 - (d - rad)) * 255);
          const idx = (y * size + x) * 4;
          if (idx >= 0 && idx + 3 < pixels.length && pixels[idx + 3] === 0) {
            setPixel(x, y, r, g, b, alpha);
          }
        }
      }
    }
  }

  fillCircle(cx, cy, rBg, 31, 32, 42);
  fillCircle(cx, cy + size * 0.1, size * 0.18, 255, 114, 148);
  fillCircle(cx - size * 0.2, cy - size * 0.08, size * 0.075, 255, 165, 188);
  fillCircle(cx - size * 0.07, cy - size * 0.18, size * 0.075, 255, 165, 188);
  fillCircle(cx + size * 0.07, cy - size * 0.18, size * 0.075, 255, 165, 188);
  fillCircle(cx + size * 0.2, cy - size * 0.08, size * 0.075, 255, 165, 188);

  const raw = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    pixels.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4);
  }

  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw);

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

for (const sz of [16, 48, 128]) {
  fs.writeFileSync(path.join(iconsDir, `icon${sz}.png`), makePng(sz));
}

const watch = process.argv.includes('--watch');
const ctx = await esbuild.context({
  entryPoints: {
    content: 'src/content.js',
    background: 'src/background.js',
    demo: 'src/demo.js',
    offscreen: 'src/ai/offscreen.js',
    'chat-input': 'src/chat-input.js'
  },
  outdir: 'dist',
  bundle: true,
  format: 'iife',
  target: ['chrome120'],
  minify: false,
  sourcemap: false
});

const webCtx = await esbuild.context({
  entryPoints: {
    app: 'website/src/main.js',
    'jobs-app': 'website/src/jobs-main.js',
    'portal-autofill': 'src/shared/ats-portal-autofill.js'
  },
  outdir: 'website',
  bundle: true,
  format: 'iife',
  target: ['chrome120'],
  minify: false,
  sourcemap: false
});

if (watch) {
  await Promise.all([ctx.watch(), webCtx.watch()]);
  console.log('Watching src/ -> dist/ & website/ ...');
} else {
  await Promise.all([ctx.rebuild(), webCtx.rebuild()]);
  await Promise.all([ctx.dispose(), webCtx.dispose()]);
  console.log('Built Pawply extension into dist/ and website bundle into website/app.js');
}
