import fs from 'fs';
import sharp from 'sharp';

const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="120" fill="#2563eb" />
  <path d="M352 208v-40c0-53-43-96-96-96s-96 43-96 96v40c-26 0-48 22-48 48v160c0 26 22 48 48 48h192c26 0 48-22 48-48V256c0-26-22-48-48-48zm-96 156c-20 0-36-16-36-36s16-36 36-36 36 16 36 36-16 36-36 36zm64-156H192v-40c0-35 29-64 64-64s64 29 64 64v40z" fill="#ffffff"/>
</svg>`;

async function run() {
  fs.writeFileSync('public/icon.svg', svgContent);
  console.log('Created public/icon.svg');
  
  await sharp('public/icon.svg')
    .resize(512, 512)
    .png()
    .toFile('public/icon.png');
  console.log('Created public/icon.png');
}

run().catch(console.error);
