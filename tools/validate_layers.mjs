import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const WIDTH = 1536;
const HEIGHT = 1024;
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..', 'public', 'layers');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function collectAssetNodes(value, result = []) {
  if (!value || typeof value !== 'object') return result;
  if (typeof value.src === 'string' && value.src.endsWith('.png') && value.sha256) result.push(value);
  for (const child of Object.values(value)) collectAssetNodes(child, result);
  return result;
}

async function rgba(relativePath) {
  const result = await sharp(path.join(outDir, relativePath)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert(result.info.width === WIDTH && result.info.height === HEIGHT && result.info.channels === 4, `${relativePath} is not ${WIDTH}x${HEIGHT} RGBA`);
  return result.data;
}

function alphaStats(data) {
  let nonZero = 0;
  let minX = WIDTH;
  let minY = HEIGHT;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      if (!data[(y * WIDTH + x) * 4 + 3]) continue;
      nonZero += 1;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return { nonZero, bbox: [minX, minY, maxX, maxY] };
}

async function composite(configuration) {
  const layers = [
    { input: path.join(outDir, 'base.png') },
    { input: path.join(outDir, 'body', `${configuration.body}.png`) },
    { input: path.join(outDir, 'metal', `${configuration.metal}.png`) },
    { input: path.join(outDir, 'stone', `${configuration.stone}.png`) },
  ];
  if (configuration.handleGeometry !== 'H0') {
    layers.push({ input: path.join(outDir, 'handles', configuration.handleGeometry, `${configuration.handleFinish}.png`) });
  }
  return sharp(path.join(outDir, 'background.png')).composite(layers).ensureAlpha().raw().toBuffer();
}

async function compositeInterior(configuration) {
  const layers = [
    { input: path.join(outDir, 'interior', 'base.png') },
    { input: path.join(outDir, 'interior', 'body', `${configuration.body}.png`) },
    { input: path.join(outDir, 'interior', 'metal', `${configuration.metal}.png`) },
    { input: path.join(outDir, 'interior', 'stone', `${configuration.stone}.png`) },
  ];
  if (configuration.handleGeometry && configuration.handleGeometry !== 'H0') {
    layers.push({ input: path.join(outDir, 'interior', 'handles', configuration.handleGeometry, `${configuration.handleFinish}.png`) });
  }
  return sharp(path.join(outDir, 'interior', 'background.png')).composite(layers).ensureAlpha().raw().toBuffer();
}

function meanAbsoluteDifference(a, b, roi = { x0: 0, y0: 0, x1: WIDTH - 1, y1: HEIGHT - 1 }) {
  let sum = 0;
  let samples = 0;
  for (let y = roi.y0; y <= roi.y1; y += 1) {
    for (let x = roi.x0; x <= roi.x1; x += 1) {
      const p = (y * WIDTH + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        sum += Math.abs(a[p + c] - b[p + c]);
        samples += 1;
      }
    }
  }
  return sum / samples;
}

async function main() {
  const manifestPath = path.join(outDir, 'manifest.json');
  assert(fs.existsSync(manifestPath), 'manifest.json missing');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert(manifest.canvas.width === WIDTH && manifest.canvas.height === HEIGHT, 'Manifest canvas mismatch');
  assert(manifest.registration.mode === 'PIXEL_LOCKED', 'Registration must be PIXEL_LOCKED');
  assert(Object.keys(manifest.zones.BODY.options).length === 5, 'Expected 5 body options');
  assert(Object.keys(manifest.zones.METAL.options).length === 9, 'Expected 9 metal options');
  assert(Object.keys(manifest.zones.STONE.options).length === 2, 'Expected 2 stone options');
  assert(Object.keys(manifest.zones.HANDLE.geometries.HR.options).length === 9, 'Expected 9 HR finishes');
  assert(Object.keys(manifest.zones.HANDLE.geometries.HB.options).length === 9, 'Expected 9 HB finishes');
  assert(manifest.zones.HANDLE.geometries.H0.options.HF00.src === null, 'H0/HF00 must have null src');
  assert(manifest.scenes['SCN-INTERIOR-01']?.zoneSet === 'SCN-INTERIOR-01', 'Interior scene/zoneSet missing');
  assert(manifest.scenes['SCN-INTERIOR-01'].interiorHandleStatus === 'READY_PROJECTIVE_FRONT_PLANE_TRANSFER', 'Interior handle registration must be ready');
  assert(manifest.scenes['SCN-INTERIOR-01'].compositingOrder.includes('HANDLE'), 'Interior compositing order must include handles');
  assert(Object.keys(manifest.zonesByScene['SCN-INTERIOR-01'].BODY.options).length === 5, 'Interior expected 5 body options');
  assert(Object.keys(manifest.zonesByScene['SCN-INTERIOR-01'].METAL.options).length === 9, 'Interior expected 9 metal options');
  assert(Object.keys(manifest.zonesByScene['SCN-INTERIOR-01'].STONE.options).length === 2, 'Interior expected 2 stone options');
  assert(Object.keys(manifest.zonesByScene['SCN-INTERIOR-01'].HANDLE.geometries).join(',') === 'H0,HR,HB', 'Interior must expose H0/HR/HB geometry');
  assert(Object.keys(manifest.zonesByScene['SCN-INTERIOR-01'].HANDLE.geometries.HR.options).length === 9, 'Interior expected 9 HR finishes');
  assert(Object.keys(manifest.zonesByScene['SCN-INTERIOR-01'].HANDLE.geometries.HB.options).length === 9, 'Interior expected 9 HB finishes');
  const canonicalConfig = JSON.parse(fs.readFileSync(path.resolve(here, '..', 'public', 'config', 'config.json'), 'utf8'));
  const canonicalPresets = Object.entries(canonicalConfig.presets).map(([id, preset]) => ({ id, ...preset }));
  assert(JSON.stringify(manifest.presets) === JSON.stringify(canonicalPresets), 'Manifest P01-P12 differ from canonical public/config/config.json');

  const assets = collectAssetNodes(manifest);
  const unique = new Map(assets.map((asset) => [asset.src, asset]));
  for (const asset of unique.values()) {
    const file = path.join(outDir, asset.src);
    assert(fs.existsSync(file), `Missing ${asset.src}`);
    assert(sha256(fs.readFileSync(file)) === asset.sha256, `Checksum mismatch: ${asset.src}`);
    const metadata = await sharp(file).metadata();
    assert(metadata.width === asset.width && metadata.height === asset.height, `Dimension mismatch: ${asset.src}`);
    assert(metadata.hasAlpha, `RGBA alpha missing: ${asset.src}`);
  }

  const background = await rgba('background.png');
  const base = await rgba('base.png');
  assert(alphaStats(background).nonZero === WIDTH * HEIGHT, 'Background must be fully opaque');
  assert(alphaStats(base).nonZero > 1000, 'Base fixed-detail layer is unexpectedly empty');
  const interiorBackground = await rgba('interior/background.png');
  const interiorBase = await rgba('interior/base.png');
  assert(alphaStats(interiorBackground).nonZero === WIDTH * HEIGHT, 'Interior background must be fully opaque');
  assert(alphaStats(interiorBase).nonZero > 1000, 'Interior base fixed-detail layer is unexpectedly empty');

  for (const relative of ['body/B01.png', 'metal/M06.png', 'stone/S02.png']) {
    assert(alphaStats(await rgba(relative)).nonZero > 10000, `${relative} alpha coverage too small`);
  }
  const hrStats = alphaStats(await rgba('handles/HR/HF06.png'));
  const hbStats = alphaStats(await rgba('handles/HB/HF06.png'));
  assert(hrStats.nonZero > 9000 && hrStats.nonZero < 35000, `HR coverage suspicious: ${hrStats.nonZero}`);
  assert(hbStats.nonZero > 7000 && hbStats.nonZero < 35000, `HB coverage suspicious: ${hbStats.nonZero}`);
  assert(hrStats.bbox[0] >= 660 && hrStats.bbox[2] <= 830 && hrStats.bbox[1] >= 450 && hrStats.bbox[3] <= 640, `HR bbox suspicious: ${hrStats.bbox}`);
  assert(hbStats.bbox[0] >= 670 && hbStats.bbox[2] <= 810 && hbStats.bbox[1] >= 420 && hbStats.bbox[3] <= 630, `HB bbox suspicious: ${hbStats.bbox}`);
  const interiorHrStats = alphaStats(await rgba('interior/handles/HR/HF06.png'));
  const interiorHbStats = alphaStats(await rgba('interior/handles/HB/HF06.png'));
  assert(interiorHrStats.nonZero > 5500 && interiorHrStats.nonZero < 30000, `Interior HR coverage suspicious: ${interiorHrStats.nonZero}`);
  assert(interiorHbStats.nonZero > 4500 && interiorHbStats.nonZero < 30000, `Interior HB coverage suspicious: ${interiorHbStats.nonZero}`);
  assert(interiorHrStats.bbox[0] >= 800 && interiorHrStats.bbox[2] <= 980 && interiorHrStats.bbox[1] >= 560 && interiorHrStats.bbox[3] <= 780, `Interior HR bbox suspicious: ${interiorHrStats.bbox}`);
  assert(interiorHbStats.bbox[0] >= 800 && interiorHbStats.bbox[2] <= 980 && interiorHbStats.bbox[1] >= 540 && interiorHbStats.bbox[3] <= 800, `Interior HB bbox suspicious: ${interiorHbStats.bbox}`);

  const h0Composite = await composite({ body: 'B01', metal: 'M06', stone: 'S02', handleGeometry: 'H0', handleFinish: 'HF00' });
  const h0Difference = meanAbsoluteDifference(h0Composite, background);
  assert(h0Difference < 0.02, `Default H0 composition drifted: MAD ${h0Difference}`);
  const interiorH0Composite = await compositeInterior({ body: 'B01', metal: 'M06', stone: 'S02', handleGeometry: 'H0', handleFinish: 'HF00' });
  const interiorDifference = meanAbsoluteDifference(interiorH0Composite, interiorBackground);
  assert(interiorDifference < 0.02, `Default interior composition drifted: MAD ${interiorDifference}`);
  const interiorHrComposite = await compositeInterior({ body: 'B01', metal: 'M06', stone: 'S02', handleGeometry: 'HR', handleFinish: 'HF06' });
  const interiorHbComposite = await compositeInterior({ body: 'B01', metal: 'M06', stone: 'S02', handleGeometry: 'HB', handleFinish: 'HF06' });
  const interiorHandleRoi = { x0: 790, y0: 530, x1: 990, y1: 810 };
  const interiorHrDelta = meanAbsoluteDifference(interiorHrComposite, interiorH0Composite, interiorHandleRoi);
  const interiorHbDelta = meanAbsoluteDifference(interiorHbComposite, interiorH0Composite, interiorHandleRoi);
  assert(interiorHrDelta > 3, `Interior HR handle is not visibly present: MAD ${interiorHrDelta}`);
  assert(interiorHbDelta > 2, `Interior HB handle is not visibly present: MAD ${interiorHbDelta}`);

  const sourceDir = path.resolve(here, '..', '..', '..', 'designs', 'collection_01_quiet_monumentality');
  const hrSource = await sharp(path.join(sourceDir, '01a_sideboard_round_split_handle.png')).ensureAlpha().raw().toBuffer();
  const hbSource = await sharp(path.join(sourceDir, '01b_sideboard_bridge_handles.png')).ensureAlpha().raw().toBuffer();
  const hrComposite = await composite({ body: 'B01', metal: 'M06', stone: 'S02', handleGeometry: 'HR', handleFinish: 'HF06' });
  const hbComposite = await composite({ body: 'B01', metal: 'M06', stone: 'S02', handleGeometry: 'HB', handleFinish: 'HF06' });
  const handleRoi = { x0: 620, y0: 390, x1: 840, y1: 660 };
  const hrMad = meanAbsoluteDifference(hrComposite, hrSource, handleRoi);
  const hbMad = meanAbsoluteDifference(hbComposite, hbSource, handleRoi);
  assert(hrMad < 8.5, `HR source reconstruction MAD too high: ${hrMad}`);
  assert(hbMad < 8.5, `HB source reconstruction MAD too high: ${hbMad}`);

  const contact = await sharp(path.join(outDir, 'qa', 'contact_sheet.png')).metadata();
  assert(contact.width === 1536 && contact.height === 768, 'Contact sheet must be 1536x768');
  const interiorContact = await sharp(path.join(outDir, 'qa', 'interior_contact_sheet.png')).metadata();
  assert(interiorContact.width === 1536 && interiorContact.height === 682, 'Interior contact sheet must be 1536x682');
  for (const qaFile of ['P01_default.png', 'P11_black_brass.png', 'independent_M01_HF06.png', 'HB_sample.png', 'H0_sample.png', 'interior_HR_sample.png', 'interior_HB_sample.png', 'interior_H0_sample.png']) {
    const metadata = await sharp(path.join(outDir, 'qa', qaFile)).metadata();
    assert(metadata.width === WIDTH && metadata.height === HEIGHT, `${qaFile} must be full-size`);
  }

  process.stdout.write([
    `Validated ${unique.size} registered PNG assets`,
    `Canvas: ${WIDTH}x${HEIGHT} RGBA`,
    `Default H0 reconstruction MAD: ${h0Difference.toFixed(4)}`,
    `Default interior reconstruction MAD: ${interiorDifference.toFixed(4)}`,
    `HR bbox/coverage: ${hrStats.bbox.join(',')} / ${hrStats.nonZero}`,
    `HB bbox/coverage: ${hbStats.bbox.join(',')} / ${hbStats.nonZero}`,
    `Interior HR bbox/coverage: ${interiorHrStats.bbox.join(',')} / ${interiorHrStats.nonZero}`,
    `Interior HB bbox/coverage: ${interiorHbStats.bbox.join(',')} / ${interiorHbStats.nonZero}`,
    `Interior handle visibility MAD: HR ${interiorHrDelta.toFixed(3)}, HB ${interiorHbDelta.toFixed(3)}`,
    `Handle ROI reconstruction MAD: HR ${hrMad.toFixed(3)}, HB ${hbMad.toFixed(3)}`,
    'Manifest, dimensions, alpha, checksums and contact sheet: OK',
  ].join('\n') + '\n');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
