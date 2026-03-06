#!/usr/bin/env node
// Generate simple PNG icons for the Chrome extension
// Creates minimal valid PNG files with a zap/lightning bolt design

const fs = require('fs');
const path = require('path');

function createPNG(size) {
  // Create a simple PNG with a colored background and basic shape
  // Using raw PNG encoding (no external dependencies)
  
  const width = size;
  const height = size;
  
  // RGBA pixel data
  const pixels = Buffer.alloc(width * height * 4);
  
  // Background color: #6366f1 (indigo-500)
  const bgR = 99, bgG = 102, bgB = 241, bgA = 255;
  // Foreground color: #fbbf24 (amber-400) for the zap
  const fgR = 251, fgG = 191, fgB = 36, fgA = 255;
  
  // Fill background
  for (let i = 0; i < width * height; i++) {
    const offset = i * 4;
    pixels[offset] = bgR;
    pixels[offset + 1] = bgG;
    pixels[offset + 2] = bgB;
    pixels[offset + 3] = bgA;
  }
  
  // Draw a simple lightning bolt shape (normalized coordinates)
  // The bolt goes from top-center-right down to bottom-center-left
  const boltPoints = [
    // Top triangle
    { x: 0.55, y: 0.1 },
    { x: 0.3, y: 0.5 },
    { x: 0.5, y: 0.5 },
    // Bottom triangle  
    { x: 0.45, y: 0.9 },
    { x: 0.7, y: 0.5 },
    { x: 0.5, y: 0.5 },
  ];
  
  function pointInTriangle(px, py, x1, y1, x2, y2, x3, y3) {
    const d1 = (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2);
    const d2 = (px - x3) * (y2 - y3) - (x2 - x3) * (py - y3);
    const d3 = (px - x1) * (y3 - y1) - (x3 - x1) * (py - y1);
    const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
    const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
    return !(hasNeg && hasPos);
  }
  
  // Round corners by adding padding
  const pad = Math.max(1, Math.floor(size * 0.15));
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      const ny = y / height;
      const offset = (y * width + x) * 4;
      
      // Round corners
      const cornerRadius = size * 0.2;
      const isInCorner = (
        (x < cornerRadius && y < cornerRadius && Math.hypot(x - cornerRadius, y - cornerRadius) > cornerRadius) ||
        (x >= width - cornerRadius && y < cornerRadius && Math.hypot(x - (width - cornerRadius), y - cornerRadius) > cornerRadius) ||
        (x < cornerRadius && y >= height - cornerRadius && Math.hypot(x - cornerRadius, y - (height - cornerRadius)) > cornerRadius) ||
        (x >= width - cornerRadius && y >= height - cornerRadius && Math.hypot(x - (width - cornerRadius), y - (height - cornerRadius)) > cornerRadius)
      );
      
      if (isInCorner) {
        pixels[offset + 3] = 0; // transparent
        continue;
      }
      
      // Check if pixel is in the lightning bolt (two triangles)
      const inTop = pointInTriangle(nx, ny, 0.55, 0.12, 0.28, 0.52, 0.52, 0.52);
      const inBottom = pointInTriangle(nx, ny, 0.45, 0.88, 0.72, 0.48, 0.48, 0.48);
      
      if (inTop || inBottom) {
        pixels[offset] = fgR;
        pixels[offset + 1] = fgG;
        pixels[offset + 2] = fgB;
        pixels[offset + 3] = fgA;
      }
    }
  }
  
  return encodePNG(width, height, pixels);
}

function encodePNG(width, height, pixels) {
  const zlib = require('zlib');
  
  // Add filter byte (0 = None) before each row
  const rawData = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    rawData[y * (width * 4 + 1)] = 0; // filter: None
    pixels.copy(rawData, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  
  const compressed = zlib.deflateSync(rawData);
  
  // Build PNG file
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const typeBuffer = Buffer.from(type);
    const crcData = Buffer.concat([typeBuffer, data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(crcData) >>> 0);
    return Buffer.concat([len, typeBuffer, data, crc]);
  }
  
  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  
  const idat = compressed;
  const iend = Buffer.alloc(0);
  
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', iend),
  ]);
}

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
    }
  }
  return crc ^ 0xFFFFFFFF;
}

// Generate icons
const iconsDir = path.resolve(__dirname, '..', 'icons');
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

for (const size of [16, 48, 128]) {
  const png = createPNG(size);
  const filePath = path.join(iconsDir, `icon${size}.png`);
  fs.writeFileSync(filePath, png);
  console.log(`✅ Generated ${filePath} (${png.length} bytes)`);
}

console.log('\n✅ All icons generated!');
