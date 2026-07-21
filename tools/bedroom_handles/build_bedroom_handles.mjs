import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const WIDTH = 1536;
const HEIGHT = 1024;
const PIXELS = WIDTH * HEIGHT;
const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, '..', '..', '..', '..');
const sourceDir = path.join(projectRoot, 'designs', 'collection_01_quiet_monumentality');
const generatedDir = path.join(projectRoot, 'work', 'imagegen', 'bedroom_interior_handles');
const outDir = path.join(projectRoot, 'work', 'bedroom_handle_registration');

const sources = {
  HR: path.join(sourceDir, '14_bedroom_interior.png'),
  H0: path.join(generatedDir, '14_bedroom_interior_H0_generated.png'),
  HB: path.join(generatedDir, '14_bedroom_interior_HB_generated.png'),
};

const METAL_OPTIONS = {
  HF01: { label: 'Нержавеющая сталь · шлифовка', target: [157, 159, 160], contrast: 0.78 },
  HF02: { label: 'Нержавеющая сталь · полировка', target: [191, 193, 194], contrast: 1.32 },
  HF03: { label: 'Нержавеющая сталь · Cloud', target: [161, 164, 164], contrast: 0.64, pattern: 'cloud', disabled: true, placeholder: true },
  HF04: { label: 'Латунь · шлифовка', target: [177, 133, 65], contrast: 0.74 },
  HF05: { label: 'Латунь · полировка', target: [204, 157, 75], contrast: 1.22 },
  HF06: { label: 'Латунь · патина', mode: 'source' },
  HF07: { label: 'Медь · шлифовка', target: [177, 88, 54], contrast: 0.78 },
  HF08: { label: 'Медь · полировка', target: [207, 105, 63], contrast: 1.28 },
  HF09: { label: 'Медь · патина', target: [109, 68, 49], contrast: 0.72, pattern: 'patina' },
};

const handleRegions = {
  HR: [
    { name: 'left', shape: { type: 'ellipse', cx: 307, cy: 566, rx: 20, ry: 22 }, roi: { x0: 280, y0: 540, x1: 336, y1: 594 } },
    { name: 'right', shape: { type: 'ellipse', cx: 1352, cy: 622, rx: 24, ry: 23 }, roi: { x0: 1322, y0: 596, x1: 1381, y1: 649 } },
  ],
  HB: [
    { name: 'left', shape: { type: 'rect', x: 276, y: 552, width: 69, height: 32 }, roi: { x0: 270, y0: 546, x1: 351, y1: 591 } },
    { name: 'right', shape: { type: 'rect', x: 1312, y: 607, width: 91, height: 32 }, roi: { x0: 1306, y0: 601, x1: 1409, y1: 646 } },
  ],
};

const correctionShapes = [
  { type: 'ellipse', cx: 307, cy: 566, rx: 25, ry: 27 },
  { type: 'ellipse', cx: 1352, cy: 622, rx: 29, ry: 28 },
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function clamp(value, min = 0, max = 255) {
  return Math.max(min, Math.min(max, value));
}

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function lumaAt(data, pixel) {
  const offset = pixel * 4;
  return data[offset] * 0.2126 + data[offset + 1] * 0.7152 + data[offset + 2] * 0.0722;
}

function rgbToHsv(r, g, b) {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const delta = max - min;
  let h = 0;
  if (delta) {
    if (max === rr) h = ((gg - bb) / delta) % 6;
    else if (max === gg) h = (bb - rr) / delta + 2;
    else h = (rr - gg) / delta + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  return [h, max ? delta / max : 0, max];
}

function brassGate(r, g, b) {
  const [h, s, v] = rgbToHsv(r, g, b);
  const luma = r * 0.2126 + g * 0.7152 + b * 0.0722;
  return luma >= 56 && luma <= 220 && s >= 0.16 && v >= 0.25
    && h >= 0.052 && h <= 0.175 && r - b >= 18 && g - b >= 4;
}

async function readRgba(file) {
  assert(fs.existsSync(file), `Missing input: ${file}`);
  const result = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert(result.info.width === WIDTH && result.info.height === HEIGHT && result.info.channels === 4, `${file} must be ${WIDTH}x${HEIGHT} RGBA`);
  return result.data;
}

function shapeMask(shape) {
  const mask = new Uint8Array(PIXELS);
  if (shape.type === 'ellipse') {
    const x0 = Math.max(0, Math.floor(shape.cx - shape.rx));
    const x1 = Math.min(WIDTH - 1, Math.ceil(shape.cx + shape.rx));
    const y0 = Math.max(0, Math.floor(shape.cy - shape.ry));
    const y1 = Math.min(HEIGHT - 1, Math.ceil(shape.cy + shape.ry));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const dx = (x + 0.5 - shape.cx) / shape.rx;
        const dy = (y + 0.5 - shape.cy) / shape.ry;
        if (dx * dx + dy * dy <= 1) mask[y * WIDTH + x] = 255;
      }
    }
    return mask;
  }
  assert(shape.type === 'rect', `Unsupported shape ${shape.type}`);
  const x0 = Math.max(0, Math.floor(shape.x));
  const x1 = Math.min(WIDTH, Math.ceil(shape.x + shape.width));
  const y0 = Math.max(0, Math.floor(shape.y));
  const y1 = Math.min(HEIGHT, Math.ceil(shape.y + shape.height));
  for (let y = y0; y < y1; y += 1) mask.fill(255, y * WIDTH + x0, y * WIDTH + x1);
  return mask;
}

function unionMasks(...masks) {
  const result = new Uint8Array(PIXELS);
  for (const mask of masks) for (let pixel = 0; pixel < PIXELS; pixel += 1) result[pixel] = Math.max(result[pixel], mask[pixel]);
  return result;
}

function subtractMask(base, subtract) {
  const result = new Uint8Array(PIXELS);
  for (let pixel = 0; pixel < PIXELS; pixel += 1) result[pixel] = Math.round(base[pixel] * (1 - subtract[pixel] / 255));
  return result;
}

function dilateMask(mask, radius) {
  const result = new Uint8Array(PIXELS);
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      let value = 0;
      for (let dy = -radius; dy <= radius && !value; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= HEIGHT) continue;
        for (let dx = -radius; dx <= radius; dx += 1) {
          const xx = x + dx;
          if (xx >= 0 && xx < WIDTH && mask[yy * WIDTH + xx]) {
            value = 255;
            break;
          }
        }
      }
      result[y * WIDTH + x] = value;
    }
  }
  return result;
}

async function featherMask(mask, sigma = 0.65) {
  return new Uint8Array(await sharp(Buffer.from(mask), { raw: { width: WIDTH, height: HEIGHT, channels: 1 } })
    .blur(sigma)
    .extractChannel(0)
    .raw()
    .toBuffer());
}

function differenceMagnitude(left, right) {
  const result = new Uint8Array(PIXELS);
  for (let pixel = 0; pixel < PIXELS; pixel += 1) {
    const offset = pixel * 4;
    result[pixel] = Math.max(
      Math.abs(left[offset] - right[offset]),
      Math.abs(left[offset + 1] - right[offset + 1]),
      Math.abs(left[offset + 2] - right[offset + 2]),
    );
  }
  return result;
}

function componentMask(binary, roi, minimumSize = 8, relativeMinimum = 0.02) {
  const roiWidth = roi.x1 - roi.x0 + 1;
  const roiHeight = roi.y1 - roi.y0 + 1;
  const visited = new Uint8Array(roiWidth * roiHeight);
  const components = [];
  for (let start = 0; start < visited.length; start += 1) {
    const x = start % roiWidth;
    const y = Math.floor(start / roiWidth);
    const sourcePixel = (y + roi.y0) * WIDTH + x + roi.x0;
    if (!binary[sourcePixel] || visited[start]) continue;
    const stack = [start];
    const pixels = [];
    visited[start] = 1;
    while (stack.length) {
      const current = stack.pop();
      pixels.push(current);
      const cx = current % roiWidth;
      const cy = Math.floor(current / roiWidth);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = cx + dx;
          const yy = cy + dy;
          if (xx < 0 || xx >= roiWidth || yy < 0 || yy >= roiHeight) continue;
          const next = yy * roiWidth + xx;
          const absolute = (yy + roi.y0) * WIDTH + xx + roi.x0;
          if (binary[absolute] && !visited[next]) {
            visited[next] = 1;
            stack.push(next);
          }
        }
      }
    }
    components.push(pixels);
  }
  components.sort((left, right) => right.length - left.length);
  const largest = components[0]?.length || 0;
  const selected = components.filter((component, index) => index < 8 && component.length >= Math.max(minimumSize, largest * relativeMinimum));
  const result = new Uint8Array(PIXELS);
  for (const component of selected) {
    for (const local of component) {
      const x = local % roiWidth;
      const y = Math.floor(local / roiWidth);
      result[(y + roi.y0) * WIDTH + x + roi.x0] = 255;
    }
  }
  return { mask: result, componentSizes: selected.map((component) => component.length) };
}

async function materialMask(source, handleless, regions) {
  const difference = differenceMagnitude(source, handleless);
  const regionalMasks = [];
  const componentSizes = {};
  for (const region of regions) {
    const shape = shapeMask(region.shape);
    const candidates = new Uint8Array(PIXELS);
    for (let pixel = 0; pixel < PIXELS; pixel += 1) {
      if (!shape[pixel] || difference[pixel] < 7) continue;
      const offset = pixel * 4;
      if (brassGate(source[offset], source[offset + 1], source[offset + 2])) candidates[pixel] = 255;
    }
    const selected = componentMask(candidates, region.roi);
    componentSizes[region.name] = selected.componentSizes;
    regionalMasks.push(selected.mask);
  }
  const merged = unionMasks(...regionalMasks);
  return { mask: await featherMask(dilateMask(merged, 1), 0.55), componentSizes };
}

function median(values) {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)] || 0;
}

async function shadowMask(source, handleless, material, regions) {
  const materialHard = new Uint8Array(material.map((value) => (value >= 96 ? 255 : 0)));
  const neighborhood = dilateMask(materialHard, 10);
  const result = new Uint8Array(PIXELS);
  for (const region of regions) {
    const samples = [];
    for (let y = region.roi.y0; y <= region.roi.y1; y += 1) {
      for (let x = region.roi.x0; x <= region.roi.x1; x += 1) {
        const pixel = y * WIDTH + x;
        if (neighborhood[pixel]) continue;
        samples.push(lumaAt(handleless, pixel) - lumaAt(source, pixel));
      }
    }
    const baseline = median(samples);
    for (let y = region.roi.y0; y <= region.roi.y1; y += 1) {
      for (let x = region.roi.x0; x <= region.roi.x1; x += 1) {
        const pixel = y * WIDTH + x;
        if (!neighborhood[pixel] || material[pixel]) continue;
        const darkening = lumaAt(handleless, pixel) - lumaAt(source, pixel) - baseline;
        const strength = clamp((darkening - 2.5) / 42, 0, 0.58);
        result[pixel] = Math.round(strength * 255);
      }
    }
  }
  return featherMask(result, 1.3);
}

function averageLuma(source, mask) {
  let sum = 0;
  let weight = 0;
  for (let pixel = 0; pixel < PIXELS; pixel += 1) {
    if (!mask[pixel]) continue;
    sum += lumaAt(source, pixel) * mask[pixel];
    weight += mask[pixel];
  }
  return sum / Math.max(1, weight);
}

function patternAt(x, y, type) {
  const wave = (Math.sin(x * 0.041 + y * 0.011) + Math.sin(y * 0.057 - x * 0.008) + Math.sin((x + y) * 0.019)) / 3;
  if (type === 'cloud') return 1 + wave * 0.085;
  if (type === 'patina') return 1 + wave * 0.105;
  return 1;
}

function makeHandleLayer(source, material, shadow, option, average) {
  const output = Buffer.alloc(PIXELS * 4);
  for (let pixel = 0; pixel < PIXELS; pixel += 1) {
    if (!material[pixel] && !shadow[pixel]) continue;
    const offset = pixel * 4;
    const materialAlpha = material[pixel] / 255;
    const shadowAlpha = shadow[pixel] / 255 * (1 - materialAlpha);
    const totalAlpha = materialAlpha + shadowAlpha;
    if (!totalAlpha) continue;
    let materialRgb;
    if (option.mode === 'source') {
      materialRgb = [source[offset], source[offset + 1], source[offset + 2]];
    } else {
      let shade = Math.pow(clamp(lumaAt(source, pixel) / average, 0.30, 2.2), option.contrast ?? 0.75);
      const x = pixel % WIDTH;
      const y = Math.floor(pixel / WIDTH);
      shade *= patternAt(x, y, option.pattern);
      materialRgb = option.target.map((channel) => clamp(channel * shade));
      if (option.pattern === 'patina') {
        const patina = (patternAt(x + 83, y - 47, 'patina') - 0.90) * 26;
        materialRgb[1] = clamp(materialRgb[1] + patina * 0.45);
        materialRgb[2] = clamp(materialRgb[2] - patina * 0.15);
      }
    }
    const shadowRgb = [13, 10, 8];
    output[offset] = Math.round((materialRgb[0] * materialAlpha + shadowRgb[0] * shadowAlpha) / totalAlpha);
    output[offset + 1] = Math.round((materialRgb[1] * materialAlpha + shadowRgb[1] * shadowAlpha) / totalAlpha);
    output[offset + 2] = Math.round((materialRgb[2] * materialAlpha + shadowRgb[2] * shadowAlpha) / totalAlpha);
    output[offset + 3] = Math.round(totalAlpha * 255);
  }
  return output;
}

function rgbaPatch(source, mask) {
  const output = Buffer.alloc(PIXELS * 4);
  for (let pixel = 0; pixel < PIXELS; pixel += 1) {
    if (!mask[pixel]) continue;
    const offset = pixel * 4;
    output[offset] = source[offset];
    output[offset + 1] = source[offset + 1];
    output[offset + 2] = source[offset + 2];
    output[offset + 3] = mask[pixel];
  }
  return output;
}

function maskRgba(mask) {
  const output = Buffer.alloc(PIXELS * 4);
  for (let pixel = 0; pixel < PIXELS; pixel += 1) {
    if (!mask[pixel]) continue;
    const offset = pixel * 4;
    output[offset] = 255;
    output[offset + 1] = 255;
    output[offset + 2] = 255;
    output[offset + 3] = mask[pixel];
  }
  return output;
}

async function writeRgba(relative, rgba) {
  const target = path.join(outDir, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await sharp(rgba, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } })
    .png({ compressionLevel: 9, adaptiveFiltering: false, palette: false })
    .toFile(target);
  return target;
}

async function assetNode(relative, extra = {}) {
  const file = path.join(outDir, relative);
  const data = fs.readFileSync(file);
  return { src: relative.replaceAll('\\', '/'), width: WIDTH, height: HEIGHT, sha256: sha256(data), ...extra };
}

function alphaStats(rgba) {
  let nonZero = 0;
  let minX = WIDTH;
  let minY = HEIGHT;
  let maxX = -1;
  let maxY = -1;
  for (let pixel = 0; pixel < PIXELS; pixel += 1) {
    if (!rgba[pixel * 4 + 3]) continue;
    const x = pixel % WIDTH;
    const y = Math.floor(pixel / WIDTH);
    nonZero += 1;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { nonZero, bbox: [minX, minY, maxX, maxY] };
}

function differenceStats(left, right, rois = [{ x0: 0, y0: 0, x1: WIDTH - 1, y1: HEIGHT - 1 }]) {
  let sum = 0;
  let samples = 0;
  let max = 0;
  for (const roi of rois) {
    for (let y = roi.y0; y <= roi.y1; y += 1) {
      for (let x = roi.x0; x <= roi.x1; x += 1) {
        const offset = (y * WIDTH + x) * 4;
        for (let channel = 0; channel < 3; channel += 1) {
          const difference = Math.abs(left[offset + channel] - right[offset + channel]);
          sum += difference;
          samples += 1;
          max = Math.max(max, difference);
        }
      }
    }
  }
  return { mad: sum / samples, max };
}

async function composite(background, layers) {
  return sharp(background, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } })
    .composite(layers.map((input) => ({ input, raw: { width: WIDTH, height: HEIGHT, channels: 4 } })))
    .ensureAlpha()
    .raw()
    .toBuffer();
}

async function contactSheet(items) {
  const tileWidth = 512;
  const tileHeight = 341;
  const tiles = [];
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const label = Buffer.from(`<svg width="${tileWidth}" height="${tileHeight}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="299" width="512" height="42" fill="#111" fill-opacity="0.82"/><text x="18" y="325" font-family="Arial, sans-serif" font-size="17" fill="#fff">${item.label}</text></svg>`);
    const tile = await sharp(item.input, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } })
      .resize(tileWidth, tileHeight, { fit: 'fill' })
      .composite([{ input: label }])
      .png()
      .toBuffer();
    tiles.push({ input: tile, left: index * tileWidth, top: 0 });
  }
  const target = path.join(outDir, 'qa', 'contact_sheet.png');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await sharp({ create: { width: 1536, height: 341, channels: 4, background: '#171513' } })
    .composite(tiles)
    .png({ compressionLevel: 9 })
    .toFile(target);
}

async function main() {
  const resolvedOut = path.resolve(outDir);
  assert(path.basename(resolvedOut) === 'bedroom_handle_registration', `Unsafe output path: ${resolvedOut}`);
  assert(path.basename(path.dirname(resolvedOut)) === 'work', `Output must stay under project work/: ${resolvedOut}`);
  fs.rmSync(resolvedOut, { recursive: true, force: true });
  fs.mkdirSync(resolvedOut, { recursive: true });

  const HR = await readRgba(sources.HR);
  const H0 = await readRgba(sources.H0);
  const HB = await readRgba(sources.HB);
  const correctionMask = await featherMask(unionMasks(...correctionShapes.map(shapeMask)), 2.1);
  const correctionLayer = rgbaPatch(H0, correctionMask);
  await writeRgba('base/base_correction_H0.png', correctionLayer);
  await writeRgba('masks/correction_mask.png', maskRgba(correctionMask));

  const geometryData = {};
  for (const [geometry, source] of [['HR', HR], ['HB', HB]]) {
    const material = await materialMask(source, H0, handleRegions[geometry]);
    const shadow = await shadowMask(source, H0, material.mask, handleRegions[geometry]);
    geometryData[geometry] = { source, material: material.mask, shadow, componentSizes: material.componentSizes };
    await writeRgba(`masks/${geometry}_material.png`, maskRgba(material.mask));
    await writeRgba(`masks/${geometry}_shadow.png`, maskRgba(shadow));
    const average = averageLuma(source, material.mask);
    for (const [finish, option] of Object.entries(METAL_OPTIONS)) {
      await writeRgba(`handles/${geometry}/${finish}.png`, makeHandleLayer(source, material.mask, shadow, option, average));
    }
  }

  // The shared METAL pass is built from the canonical HR scene; exclude the
  // original HR material plus a two-pixel safety rim before metal recolouring.
  const handleExclusion = await featherMask(dilateMask(new Uint8Array(geometryData.HR.material.map((value) => value >= 72 ? 255 : 0)), 2), 0.45);
  await writeRgba('masks/metal_handle_exclusion.png', maskRgba(handleExclusion));

  const h0Composite = await composite(HR, [correctionLayer]);
  const hrLayer = await readRgba(path.join(outDir, 'handles', 'HR', 'HF06.png'));
  const hbLayer = await readRgba(path.join(outDir, 'handles', 'HB', 'HF06.png'));
  const hrComposite = await composite(HR, [correctionLayer, hrLayer]);
  const hbComposite = await composite(HR, [correctionLayer, hbLayer]);
  await writeRgba('qa/H0_composite.png', h0Composite);
  await writeRgba('qa/HR_HF06_composite.png', hrComposite);
  await writeRgba('qa/HB_HF06_composite.png', hbComposite);
  await contactSheet([
    { label: 'H0 · без видимой ручки', input: h0Composite },
    { label: 'HR · круглая · HF06', input: hrComposite },
    { label: 'HB · скоба · HF06', input: hbComposite },
  ]);

  const handleRois = [...handleRegions.HR.map((item) => item.roi), ...handleRegions.HB.map((item) => item.roi)];
  const analysis = {
    sourceFrameDrift: {
      HR_vs_H0_global: differenceStats(HR, H0),
      HB_vs_H0_global: differenceStats(HB, H0),
      HR_vs_H0_handleRois: differenceStats(HR, H0, handleRois),
      HB_vs_H0_handleRois: differenceStats(HB, H0, handleRois),
      note: 'Global generated-frame drift is intentionally rejected; only feathered handle ROIs are consumed.',
    },
    masks: {
      correction: alphaStats(correctionLayer),
      HR: { material: alphaStats(maskRgba(geometryData.HR.material)), shadow: alphaStats(maskRgba(geometryData.HR.shadow)), components: geometryData.HR.componentSizes },
      HB: { material: alphaStats(maskRgba(geometryData.HB.material)), shadow: alphaStats(maskRgba(geometryData.HB.shadow)), components: geometryData.HB.componentSizes },
      metalExclusion: alphaStats(maskRgba(handleExclusion)),
    },
    reconstruction: {
      H0_vs_generated_inHandleRois: differenceStats(h0Composite, H0, handleRois),
      HR_HF06_vs_canonical_inHandleRois: differenceStats(hrComposite, HR, handleRois),
      HB_HF06_vs_generated_inHandleRois: differenceStats(hbComposite, HB, handleRois),
    },
  };
  fs.writeFileSync(path.join(outDir, 'analysis.json'), `${JSON.stringify(analysis, null, 2)}\n`, 'utf8');

  const geometries = {
    H0: { label: 'Push-to-open / без видимой ручки', options: { HF00: { code: 'HF00', label: 'Без видимой ручки', src: null, enabled: true } } },
  };
  for (const geometry of ['HR', 'HB']) {
    const options = {};
    for (const [finish, option] of Object.entries(METAL_OPTIONS)) {
      options[finish] = await assetNode(`handles/${geometry}/${finish}.png`, {
        code: finish,
        label: option.label,
        enabled: !option.disabled,
        disabled: Boolean(option.disabled),
        placeholder: Boolean(option.placeholder),
      });
    }
    geometries[geometry] = { label: geometry === 'HR' ? 'Круглая split-pair' : 'Скоба', options };
  }
  const manifest = {
    schemaVersion: '1.0.0',
    sceneId: 'SCN-INTERIOR-BEDROOM-01',
    productId: 'AUR-BST-01',
    status: 'READY_LOCALIZED_ROI_REGISTRATION',
    canvas: { width: WIDTH, height: HEIGHT, colorSpace: 'sRGB', format: 'PNG_RGBA' },
    sourceHashes: Object.fromEntries(Object.entries(sources).map(([key, file]) => [key, { file: path.basename(file), sha256: sha256(fs.readFileSync(file)) }])),
    assets: {
      baseCorrectionH0: await assetNode('base/base_correction_H0.png', { role: 'Localized H0 correction over canonical HR backplate; composite before material layers' }),
      metalHandleExclusion: await assetNode('masks/metal_handle_exclusion.png', { role: 'Subtract from shared METAL ID mask before layer generation' }),
    },
    compositingOrder: ['background', 'baseCorrectionH0', 'BODY', 'METAL', 'STONE', 'UPHOLSTERY', 'HANDLE'],
    handle: { status: 'READY', geometries },
    integration: {
      background: 'Keep canonical 14_bedroom_interior.png; do not use generated full frames as backplates.',
      base: 'Composite base/base_correction_H0.png above background and below all material layers.',
      metalMask: 'Subtract alpha of masks/metal_handle_exclusion.png from the scene METAL mask before generating METAL options.',
      handle: 'Composite selected HR/HB finish above material layers; H0 has no overlay.',
    },
    deterministicBuild: {
      aiGeneratedFullFramesPublished: false,
      note: 'The two generated variants are used only as localized registration sources. Every published layer is deterministically rebuilt and constrained to locked drawer-handle ROIs.',
    },
    qa: {
      contactSheet: await assetNode('qa/contact_sheet.png'),
      H0: await assetNode('qa/H0_composite.png'),
      HR: await assetNode('qa/HR_HF06_composite.png'),
      HB: await assetNode('qa/HB_HF06_composite.png'),
    },
  };
  fs.writeFileSync(path.join(outDir, 'manifest.fragment.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  process.stdout.write([
    `Built bedroom handle registration bundle in ${outDir}`,
    `Correction: ${analysis.masks.correction.bbox.join(',')} / ${analysis.masks.correction.nonZero} px`,
    `HR material: ${analysis.masks.HR.material.bbox.join(',')} / ${analysis.masks.HR.material.nonZero} px`,
    `HB material: ${analysis.masks.HB.material.bbox.join(',')} / ${analysis.masks.HB.material.nonZero} px`,
    `H0 ROI MAD: ${analysis.reconstruction.H0_vs_generated_inHandleRois.mad.toFixed(3)}`,
    `HR ROI MAD: ${analysis.reconstruction.HR_HF06_vs_canonical_inHandleRois.mad.toFixed(3)}`,
    `HB ROI MAD: ${analysis.reconstruction.HB_HF06_vs_generated_inHandleRois.mad.toFixed(3)}`,
  ].join('\n') + '\n');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
