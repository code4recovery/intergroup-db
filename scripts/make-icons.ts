// Draws the app icon (the database icon) and writes every size the app uses:
//   app/icon.svg        favicon for modern browsers: no background, dark on light tabs and light on dark tabs
//   app/favicon.ico     favicon for older browsers (16, 32, 48 px): dark on a white tile
//   app/apple-icon.png  home screen icon on iPhone and iPad (180 px, square: iOS rounds the corners)
//   public/email-icon.png  shown at the top of emails (96 px, displayed at 48)
// Run with `npm run icons` after changing the drawing or the colors.
import fs from "node:fs";
import sharp from "sharp";

const INK = "#1c1917"; // stone-900, the text color in light mode
const PAPER = "#fafaf9"; // stone-50, the text color in dark mode

// Paths match components/database-icon.tsx.
const SHAPES = `<ellipse cx="12" cy="5" rx="8" ry="3"/>
    <path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/>
    <path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/>`;

/** The icon alone, in the browser's text color for light or dark mode. */
const bare = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <style>g { stroke: ${INK} } @media (prefers-color-scheme: dark) { g { stroke: ${PAPER} } }</style>
  <g fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    ${SHAPES}
  </g>
</svg>
`;

/** The icon in dark ink on a white tile; `radius` 0 makes a full square. */
function tile(radius: number) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${radius}" fill="#ffffff"/>
  <g transform="translate(14 14) scale(1.5)" fill="none" stroke="${INK}" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">
    ${SHAPES}
  </g>
</svg>
`;
}

const png = (svg: string, size: number) => sharp(Buffer.from(svg), { density: 72 * (size / 64) * 4 }).resize(size, size).png().toBuffer();

/** An ICO file holding PNG images (supported by every browser since IE Vista). */
function ico(images: { size: number; data: Buffer }[]) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(size, e);
    header.writeUInt8(size, e + 1);
    header.writeUInt16LE(1, e + 4); // color planes
    header.writeUInt16LE(32, e + 6); // bits per pixel
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.data)]);
}

async function main() {
  const rounded = tile(14);
  fs.writeFileSync("app/icon.svg", bare);
  fs.writeFileSync("app/favicon.ico", ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(rounded, size) })))));
  fs.writeFileSync("app/apple-icon.png", await png(tile(0), 180));
  fs.mkdirSync("public", { recursive: true });
  fs.writeFileSync("public/email-icon.png", await png(rounded, 96));
  console.log("Wrote app/icon.svg, app/favicon.ico, app/apple-icon.png and public/email-icon.png");
}

main();
