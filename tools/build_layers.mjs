import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const WIDTH = 1536;
const HEIGHT = 1024;
const PIXELS = WIDTH * HEIGHT;
const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, '..', '..', '..');
const sourceDir = path.join(projectRoot, 'designs', 'collection_01_quiet_monumentality');
const outDir = path.resolve(here, '..', 'public', 'layers');

const sources = {
  H0: path.join(sourceDir, '01_sideboard.png'),
  HR: path.join(sourceDir, '01a_sideboard_round_split_handle.png'),
  HB: path.join(sourceDir, '01b_sideboard_bridge_handles.png'),
  INTERIOR: path.join(sourceDir, '05_sideboard_interior.png'),
};

const BODY_OPTIONS = {
  B01: { label: 'Орех натуральный', mode: 'source' },
  B02: { label: 'Дуб натуральный', target: [174, 133, 84], contrast: 0.58 },
  B03: { label: 'Эмаль белая', target: [222, 220, 214], contrast: 0.20, smooth: true },
  B04: { label: 'Эмаль оливковая', target: [91, 96, 67], contrast: 0.24, smooth: true },
  B05: { label: 'Эмаль черная', target: [30, 30, 29], contrast: 0.34, smooth: true },
};

const METAL_OPTIONS = {
  M01: { label: 'Нержавеющая сталь · шлифовка', target: [157, 159, 160], contrast: 0.78 },
  M02: { label: 'Нержавеющая сталь · полировка', target: [191, 193, 194], contrast: 1.32 },
  M03: { label: 'Нержавеющая сталь · Cloud', target: [161, 164, 164], contrast: 0.64, pattern: 'cloud', disabled: true, placeholder: true },
  M04: { label: 'Латунь · шлифовка', target: [177, 133, 65], contrast: 0.74 },
  M05: { label: 'Латунь · полировка', target: [204, 157, 75], contrast: 1.22 },
  M06: { label: 'Латунь · патина', mode: 'source' },
  M07: { label: 'Медь · шлифовка', target: [177, 88, 54], contrast: 0.78 },
  M08: { label: 'Медь · полировка', target: [207, 105, 63], contrast: 1.28 },
  M09: { label: 'Медь · патина', target: [109, 68, 49], contrast: 0.72, pattern: 'patina' },
};

const STONE_OPTIONS = {
  S01: { label: 'Мрамор белый · 20 мм', target: [215, 214, 208], contrast: 0.22 },
  S02: { label: 'Мрамор черный · 20 мм', mode: 'source' },
};

const PRESETS = [
  { id: 'P01', name: 'Signature Patina', body: 'B01', metal: 'M06', stone: 'S02', handleGeometry: 'HR', handleFinish: 'HF06' },
  { id: 'P02', name: 'Quiet Walnut', body: 'B01', metal: 'M04', stone: 'S02', handleGeometry: 'H0', handleFinish: 'HF00' },
  { id: 'P03', name: 'Formal Walnut', body: 'B01', metal: 'M05', stone: 'S01', handleGeometry: 'HB', handleFinish: 'HF05' },
  { id: 'P04', name: 'Light Oak Steel', body: 'B02', metal: 'M01', stone: 'S01', handleGeometry: 'HB', handleFinish: 'HF01' },
  { id: 'P05', name: 'Graphic Oak', body: 'B02', metal: 'M02', stone: 'S02', handleGeometry: 'H0', handleFinish: 'HF00' },
  { id: 'P06', name: 'Aged Copper Oak', body: 'B02', metal: 'M09', stone: 'S02', handleGeometry: 'HR', handleFinish: 'HF09' },
  { id: 'P07', name: 'White Copper', body: 'B03', metal: 'M08', stone: 'S01', handleGeometry: 'H0', handleFinish: 'HF00' },
  { id: 'P08', name: 'Monochrome Contrast', body: 'B03', metal: 'M02', stone: 'S02', handleGeometry: 'HB', handleFinish: 'HF02' },
  { id: 'P09', name: 'Olive Heritage', body: 'B04', metal: 'M06', stone: 'S02', handleGeometry: 'HR', handleFinish: 'HF06' },
  { id: 'P10', name: 'Olive Copper Line', body: 'B04', metal: 'M07', stone: 'S01', handleGeometry: 'HB', handleFinish: 'HF07' },
  { id: 'P11', name: 'Black Brass', body: 'B05', metal: 'M05', stone: 'S01', handleGeometry: 'HR', handleFinish: 'HF05' },
  { id: 'P12', name: 'Black Aged Copper', body: 'B05', metal: 'M09', stone: 'S02', handleGeometry: 'H0', handleFinish: 'HF00' },
];

function clamp(value, min = 0, max = 255) {
  return Math.max(min, Math.min(max, value));
}

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

async function readRgba(file) {
  const result = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (result.info.width !== WIDTH || result.info.height !== HEIGHT || result.info.channels !== 4) {
    throw new Error(`${file} must be ${WIDTH}x${HEIGHT} RGBA`);
  }
  return result.data;
}

function pointInPolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersects = ((yi > y) !== (yj > y))
      && (x < ((xj - xi) * (y - yi)) / ((yj - yi) || Number.EPSILON) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}

function polygonMask(polygons) {
  const mask = new Uint8Array(PIXELS);
  for (const polygon of polygons) {
    const xs = polygon.map(([x]) => x);
    const ys = polygon.map(([, y]) => y);
    const minX = Math.max(0, Math.floor(Math.min(...xs)));
    const maxX = Math.min(WIDTH - 1, Math.ceil(Math.max(...xs)));
    const minY = Math.max(0, Math.floor(Math.min(...ys)));
    const maxY = Math.min(HEIGHT - 1, Math.ceil(Math.max(...ys)));
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        if (pointInPolygon(x + 0.5, y + 0.5, polygon)) mask[y * WIDTH + x] = 255;
      }
    }
  }
  return mask;
}

function ellipseMask(cx, cy, rx, ry) {
  const mask = new Uint8Array(PIXELS);
  const minX = Math.max(0, Math.floor(cx - rx));
  const maxX = Math.min(WIDTH - 1, Math.ceil(cx + rx));
  const minY = Math.max(0, Math.floor(cy - ry));
  const maxY = Math.min(HEIGHT - 1, Math.ceil(cy + ry));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) mask[y * WIDTH + x] = 255;
    }
  }
  return mask;
}

async function featherMask(mask, sigma = 0.65) {
  return sharp(Buffer.from(mask), { raw: { width: WIDTH, height: HEIGHT, channels: 1 } })
    .blur(sigma)
    .extractChannel(0)
    .raw()
    .toBuffer();
}

function unionMasks(...masks) {
  const result = new Uint8Array(PIXELS);
  for (let i = 0; i < PIXELS; i += 1) {
    let value = 0;
    for (const mask of masks) value = Math.max(value, mask[i]);
    result[i] = value;
  }
  return result;
}

function subtractMask(base, subtract) {
  const result = new Uint8Array(PIXELS);
  for (let i = 0; i < PIXELS; i += 1) result[i] = Math.round(base[i] * (1 - subtract[i] / 255));
  return result;
}

function dilateMask(mask, radius) {
  const result = new Uint8Array(PIXELS);
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      let value = 0;
      for (let dy = -radius; dy <= radius && value === 0; dy += 1) {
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

function sourceDifference(a, b) {
  const diff = new Uint8Array(PIXELS);
  for (let i = 0; i < PIXELS; i += 1) {
    const p = i * 4;
    diff[i] = Math.max(
      Math.abs(a[p] - b[p]),
      Math.abs(a[p + 1] - b[p + 1]),
      Math.abs(a[p + 2] - b[p + 2]),
    );
  }
  return diff;
}

function connectedDifferenceMask(diff, roi, componentCount) {
  const threshold = 16;
  const { x0, y0, x1, y1 } = roi;
  const roiWidth = x1 - x0 + 1;
  const roiHeight = y1 - y0 + 1;
  const binary = new Uint8Array(roiWidth * roiHeight);
  for (let y = 0; y < roiHeight; y += 1) {
    for (let x = 0; x < roiWidth; x += 1) {
      binary[y * roiWidth + x] = diff[(y + y0) * WIDTH + x + x0] >= threshold ? 1 : 0;
    }
  }

  const visited = new Uint8Array(binary.length);
  const components = [];
  for (let start = 0; start < binary.length; start += 1) {
    if (!binary[start] || visited[start]) continue;
    const stack = [start];
    const pixels = [];
    visited[start] = 1;
    while (stack.length) {
      const current = stack.pop();
      pixels.push(current);
      const x = current % roiWidth;
      const y = Math.floor(current / roiWidth);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || xx >= roiWidth || yy < 0 || yy >= roiHeight) continue;
          const next = yy * roiWidth + xx;
          if (binary[next] && !visited[next]) {
            visited[next] = 1;
            stack.push(next);
          }
        }
      }
    }
    components.push(pixels);
  }
  components.sort((left, right) => right.length - left.length);
  if (components.length < componentCount || components[componentCount - 1].length < 1000) {
    throw new Error('Handle difference components were not found reliably');
  }

  const seed = new Uint8Array(PIXELS);
  for (const component of components.slice(0, componentCount)) {
    for (const local of component) {
      const x = local % roiWidth;
      const y = Math.floor(local / roiWidth);
      seed[(y + y0) * WIDTH + x + x0] = 255;
    }
  }
  const gate = dilateMask(seed, 4);
  const alpha = new Uint8Array(PIXELS);
  for (let i = 0; i < PIXELS; i += 1) {
    if (!gate[i]) continue;
    const normalized = clamp((diff[i] - 2.5) / 10.5, 0, 1);
    const smooth = normalized * normalized * (3 - 2 * normalized);
    alpha[i] = Math.round(smooth * 255);
  }
  return { mask: alpha, threshold, selectedComponentSizes: components.slice(0, componentCount).map((c) => c.length) };
}

function luma(data, pixel) {
  const p = pixel * 4;
  return data[p] * 0.2126 + data[p + 1] * 0.7152 + data[p + 2] * 0.0722;
}

function averageLuma(data, mask) {
  let sum = 0;
  let weight = 0;
  for (let i = 0; i < PIXELS; i += 1) {
    if (!mask[i]) continue;
    sum += luma(data, i) * mask[i];
    weight += mask[i];
  }
  return sum / Math.max(1, weight);
}

function patternAt(x, y, type) {
  const wave = (
    Math.sin(x * 0.041 + y * 0.011)
    + Math.sin(y * 0.057 - x * 0.008)
    + Math.sin((x + y) * 0.019)
  ) / 3;
  if (type === 'cloud') return 1 + wave * 0.085;
  if (type === 'patina') return 1 + wave * 0.105;
  return 1;
}

function makeLayer(source, mask, option, average, smoothSource = null) {
  const output = Buffer.alloc(PIXELS * 4);
  const lumaSource = option.smooth && smoothSource ? smoothSource : source;
  for (let i = 0; i < PIXELS; i += 1) {
    const alpha = mask[i];
    if (!alpha) continue;
    const p = i * 4;
    if (option.mode === 'source') {
      output[p] = source[p];
      output[p + 1] = source[p + 1];
      output[p + 2] = source[p + 2];
    } else {
      const relative = clamp(luma(lumaSource, i) / average, 0.28, 2.25);
      let shade = Math.pow(relative, option.contrast ?? 0.75);
      const x = i % WIDTH;
      const y = Math.floor(i / WIDTH);
      shade *= patternAt(x, y, option.pattern);
      const target = option.target;
      output[p] = Math.round(clamp(target[0] * shade));
      output[p + 1] = Math.round(clamp(target[1] * shade));
      output[p + 2] = Math.round(clamp(target[2] * shade));
      if (option.pattern === 'patina') {
        const patina = (patternAt(x + 83, y - 47, 'patina') - 0.90) * 26;
        output[p + 1] = Math.round(clamp(output[p + 1] + patina * 0.45));
        output[p + 2] = Math.round(clamp(output[p + 2] - patina * 0.15));
      }
    }
    output[p + 3] = alpha;
  }
  return output;
}

async function makeHandleShadowMask(source, registeredBase, fullMask, materialMask) {
  const shadow = new Uint8Array(PIXELS);
  for (let i = 0; i < PIXELS; i += 1) {
    if (!fullMask[i]) continue;
    const darkening = luma(registeredBase, i) - luma(source, i);
    const strength = clamp((darkening - 8) / 55, 0, 0.62);
    shadow[i] = Math.round(fullMask[i] * strength * (1 - materialMask[i] / 255));
  }
  return featherMask(shadow, 2.0);
}

function makeHandleLayer(source, materialMask, shadowMask, option, average) {
  const transformed = makeLayer(source, materialMask, option, average);
  const output = Buffer.alloc(PIXELS * 4);
  for (let i = 0; i < PIXELS; i += 1) {
    if (!shadowMask[i] && !materialMask[i]) continue;
    const p = i * 4;
    const materialAlpha = materialMask[i] / 255;
    const shadowAlpha = (shadowMask[i] / 255) * (1 - materialAlpha);
    const totalAlpha = materialAlpha + shadowAlpha;
    if (totalAlpha <= 0) continue;
    const materialRgb = option.mode === 'source'
      ? [source[p], source[p + 1], source[p + 2]]
      : [transformed[p], transformed[p + 1], transformed[p + 2]];
    const shadowRgb = [13, 10, 8];
    output[p] = Math.round((materialRgb[0] * materialAlpha + shadowRgb[0] * shadowAlpha) / totalAlpha);
    output[p + 1] = Math.round((materialRgb[1] * materialAlpha + shadowRgb[1] * shadowAlpha) / totalAlpha);
    output[p + 2] = Math.round((materialRgb[2] * materialAlpha + shadowRgb[2] * shadowAlpha) / totalAlpha);
    output[p + 3] = Math.round(totalAlpha * 255);
  }
  return output;
}

function solveLinearSystem(matrix, values) {
  const size = values.length;
  const rows = matrix.map((row, index) => [...row, values[index]]);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    }
    if (Math.abs(rows[pivot][column]) < 1e-10) throw new Error('Degenerate homography correspondence');
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    const divisor = rows[column][column];
    for (let entry = column; entry <= size; entry += 1) rows[column][entry] /= divisor;
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = rows[row][column];
      if (!factor) continue;
      for (let entry = column; entry <= size; entry += 1) rows[row][entry] -= factor * rows[column][entry];
    }
  }
  return rows.map((row) => row[size]);
}

function homographyFromQuads(source, target) {
  const matrix = [];
  const values = [];
  for (let index = 0; index < 4; index += 1) {
    const [x, y] = source[index];
    const [u, v] = target[index];
    matrix.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    values.push(u);
    matrix.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    values.push(v);
  }
  const coefficients = solveLinearSystem(matrix, values);
  return [
    coefficients[0], coefficients[1], coefficients[2],
    coefficients[3], coefficients[4], coefficients[5],
    coefficients[6], coefficients[7], 1,
  ];
}

function invertMatrix3(matrix) {
  const [a, b, c, d, e, f, g, h, i] = matrix;
  const A = e * i - f * h;
  const B = c * h - b * i;
  const C = b * f - c * e;
  const D = f * g - d * i;
  const E = a * i - c * g;
  const F = c * d - a * f;
  const G = d * h - e * g;
  const H = b * g - a * h;
  const I = a * e - b * d;
  const determinant = a * A + b * D + c * G;
  if (Math.abs(determinant) < 1e-10) throw new Error('Non-invertible homography');
  return [A, B, C, D, E, F, G, H, I].map((value) => value / determinant);
}

function projectPoint(matrix, x, y) {
  const denominator = matrix[6] * x + matrix[7] * y + matrix[8];
  return [
    (matrix[0] * x + matrix[1] * y + matrix[2]) / denominator,
    (matrix[3] * x + matrix[4] * y + matrix[5]) / denominator,
  ];
}

// Reprojects a registered RGBA overlay from the product front plane into the
// interior front plane. Sampling is premultiplied-alpha bilinear so the thin
// metal edges and cast shadows stay clean instead of picking up a dark halo.
function warpPerspectiveRgba(source, homography) {
  const output = Buffer.alloc(PIXELS * 4);
  const inverse = invertMatrix3(homography);
  let minSourceX = WIDTH;
  let minSourceY = HEIGHT;
  let maxSourceX = -1;
  let maxSourceY = -1;
  for (let pixel = 0; pixel < PIXELS; pixel += 1) {
    if (!source[pixel * 4 + 3]) continue;
    const x = pixel % WIDTH;
    const y = Math.floor(pixel / WIDTH);
    minSourceX = Math.min(minSourceX, x);
    minSourceY = Math.min(minSourceY, y);
    maxSourceX = Math.max(maxSourceX, x);
    maxSourceY = Math.max(maxSourceY, y);
  }
  if (maxSourceX < minSourceX || maxSourceY < minSourceY) return output;
  const corners = [
    projectPoint(homography, minSourceX, minSourceY),
    projectPoint(homography, maxSourceX, minSourceY),
    projectPoint(homography, maxSourceX, maxSourceY),
    projectPoint(homography, minSourceX, maxSourceY),
  ];
  const minX = Math.max(0, Math.floor(Math.min(...corners.map(([x]) => x))) - 3);
  const maxX = Math.min(WIDTH - 1, Math.ceil(Math.max(...corners.map(([x]) => x))) + 3);
  const minY = Math.max(0, Math.floor(Math.min(...corners.map(([, y]) => y))) - 3);
  const maxY = Math.min(HEIGHT - 1, Math.ceil(Math.max(...corners.map(([, y]) => y))) + 3);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const [sourceX, sourceY] = projectPoint(inverse, x + 0.5, y + 0.5);
      if (sourceX < 0 || sourceY < 0 || sourceX >= WIDTH - 1 || sourceY >= HEIGHT - 1) continue;
      const x0 = Math.floor(sourceX);
      const y0 = Math.floor(sourceY);
      const tx = sourceX - x0;
      const ty = sourceY - y0;
      const samples = [
        [x0, y0, (1 - tx) * (1 - ty)],
        [x0 + 1, y0, tx * (1 - ty)],
        [x0, y0 + 1, (1 - tx) * ty],
        [x0 + 1, y0 + 1, tx * ty],
      ];
      let alpha = 0;
      let red = 0;
      let green = 0;
      let blue = 0;
      for (const [sampleX, sampleY, weight] of samples) {
        const sourceOffset = (sampleY * WIDTH + sampleX) * 4;
        const sampleAlpha = source[sourceOffset + 3] / 255;
        const weightedAlpha = sampleAlpha * weight;
        alpha += weightedAlpha;
        red += source[sourceOffset] * weightedAlpha;
        green += source[sourceOffset + 1] * weightedAlpha;
        blue += source[sourceOffset + 2] * weightedAlpha;
      }
      if (alpha <= 0.001) continue;
      const targetOffset = (y * WIDTH + x) * 4;
      output[targetOffset] = Math.round(clamp(red / alpha));
      output[targetOffset + 1] = Math.round(clamp(green / alpha));
      output[targetOffset + 2] = Math.round(clamp(blue / alpha));
      output[targetOffset + 3] = Math.round(clamp(alpha * 255));
    }
  }
  return output;
}

function colorOverlay(mask, color, opacity = 0.56) {
  const output = Buffer.alloc(PIXELS * 4);
  for (let i = 0; i < PIXELS; i += 1) {
    if (!mask[i]) continue;
    const p = i * 4;
    output[p] = color[0];
    output[p + 1] = color[1];
    output[p + 2] = color[2];
    output[p + 3] = Math.round(mask[i] * opacity);
  }
  return output;
}

async function writePng(relativePath, rgba) {
  const target = path.join(outDir, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await sharp(rgba, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } })
    .png({ compressionLevel: 9, adaptiveFiltering: false, palette: false })
    .toFile(target);
  return target;
}

async function writeMask(relativePath, mask) {
  const rgba = Buffer.alloc(PIXELS * 4);
  for (let i = 0; i < PIXELS; i += 1) {
    const p = i * 4;
    rgba[p] = 255;
    rgba[p + 1] = 255;
    rgba[p + 2] = 255;
    rgba[p + 3] = mask[i];
  }
  return writePng(relativePath, rgba);
}

async function assetNode(relativePath, extra = {}) {
  const data = fs.readFileSync(path.join(outDir, relativePath));
  return { src: relativePath.replaceAll('\\', '/'), width: WIDTH, height: HEIGHT, sha256: sha256(data), ...extra };
}

async function composePreset(preset) {
  const { body, metal, stone, handleGeometry, handleFinish } = preset;
  const layers = [
    { input: path.join(outDir, 'base.png') },
    { input: path.join(outDir, 'body', `${body}.png`) },
    { input: path.join(outDir, 'metal', `${metal}.png`) },
    { input: path.join(outDir, 'stone', `${stone}.png`) },
  ];
  if (handleGeometry !== 'H0') layers.push({ input: path.join(outDir, 'handles', handleGeometry, `${handleFinish}.png`) });
  return sharp(path.join(outDir, 'background.png')).composite(layers).png().toBuffer();
}

async function composeInterior(configuration) {
  const layers = [
    { input: path.join(outDir, 'interior', 'base.png') },
    { input: path.join(outDir, 'interior', 'body', `${configuration.body}.png`) },
    { input: path.join(outDir, 'interior', 'metal', `${configuration.metal}.png`) },
    { input: path.join(outDir, 'interior', 'stone', `${configuration.stone}.png`) },
  ];
  if (configuration.handleGeometry !== 'H0') {
    layers.push({ input: path.join(outDir, 'interior', 'handles', configuration.handleGeometry, `${configuration.handleFinish}.png`) });
  }
  return sharp(path.join(outDir, 'interior', 'background.png')).composite(layers).png().toBuffer();
}

async function buildContactSheet() {
  const tileWidth = 384;
  const tileHeight = 256;
  const composites = [];
  for (let index = 0; index < PRESETS.length; index += 1) {
    const preset = PRESETS[index];
    const { id, body, metal, stone, handleGeometry, handleFinish } = preset;
    const rendered = await composePreset(preset);
    const label = `${id}  ${body} / ${metal} / ${stone} / ${handleGeometry}${handleGeometry === 'H0' ? '' : ` / ${handleFinish}`}`;
    const labelSvg = Buffer.from(`<svg width="${tileWidth}" height="${tileHeight}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="214" width="384" height="42" fill="#111" fill-opacity="0.82"/><text x="18" y="240" font-family="Arial, sans-serif" font-size="17" fill="#fff">${label}</text></svg>`);
    const tile = await sharp(rendered)
      .resize(tileWidth, tileHeight, { fit: 'fill' })
      .composite([{ input: labelSvg }])
      .png()
      .toBuffer();
    composites.push({ input: tile, left: (index % 4) * tileWidth, top: Math.floor(index / 4) * tileHeight });
  }
  const target = path.join(outDir, 'qa', 'contact_sheet.png');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await sharp({ create: { width: 1536, height: 768, channels: 4, background: '#171513' } })
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toFile(target);
}

async function buildInteriorContactSheet() {
  const configurations = [
    PRESETS.find((preset) => preset.id === 'P01'),
    PRESETS.find((preset) => preset.id === 'P04'),
    PRESETS.find((preset) => preset.id === 'P05'),
    PRESETS.find((preset) => preset.id === 'P07'),
    PRESETS.find((preset) => preset.id === 'P09'),
    PRESETS.find((preset) => preset.id === 'P11'),
  ];
  const tileWidth = 512;
  const tileHeight = 341;
  const composites = [];
  for (let index = 0; index < configurations.length; index += 1) {
    const configuration = configurations[index];
    const rendered = await composeInterior(configuration);
    const label = `${configuration.id}  ${configuration.body} / ${configuration.metal} / ${configuration.stone} / ${configuration.handleGeometry}${configuration.handleGeometry === 'H0' ? '' : ` / ${configuration.handleFinish}`}`;
    const labelSvg = Buffer.from(`<svg width="${tileWidth}" height="${tileHeight}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="299" width="512" height="42" fill="#111" fill-opacity="0.82"/><text x="18" y="325" font-family="Arial, sans-serif" font-size="17" fill="#fff">${label}</text></svg>`);
    const tile = await sharp(rendered)
      .resize(tileWidth, tileHeight, { fit: 'fill' })
      .composite([{ input: labelSvg }])
      .png()
      .toBuffer();
    composites.push({ input: tile, left: (index % 3) * tileWidth, top: Math.floor(index / 3) * tileHeight });
  }
  await sharp({ create: { width: 1536, height: 682, channels: 4, background: '#171513' } })
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toFile(path.join(outDir, 'qa', 'interior_contact_sheet.png'));
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const h0 = await readRgba(sources.H0);
  const hr = await readRgba(sources.HR);
  const hb = await readRgba(sources.HB);
  const interior = await readRgba(sources.INTERIOR);
  const smoothH0 = await sharp(h0, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } })
    .blur(4)
    .raw()
    .toBuffer();
  const smoothInterior = await sharp(interior, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } })
    .blur(4)
    .raw()
    .toBuffer();

  // Pixel-locked manual zone masks follow the exact visible face polygons of
  // the canonical H0 render. Seams/reveals intentionally stay in BASE.
  const bodyHard = polygonMask([
    [[147, 332], [270, 336], [270, 712], [147, 707]],
    [[501, 345], [733, 352], [733, 760], [501, 744]],
    [[736, 353], [989, 361], [989, 785], [736, 760]],
    [[992, 362], [1343, 375], [1343, 833], [992, 785]],
    [[1346, 375], [1423, 352], [1423, 739], [1343, 833]],
  ]);
  const metalHard = polygonMask([
    [[283, 337], [497, 344], [497, 746], [283, 723]],
    [[227, 707], [1343, 832], [1266, 880], [227, 763]],
    [[1266, 826], [1343, 832], [1266, 880]],
  ]);
  const stoneHard = polygonMask([
    [[147, 317], [278, 306], [1423, 339], [1423, 352], [1344, 375], [147, 330]],
  ]);
  const productHard = polygonMask([
    [[147, 317], [278, 306], [1423, 339], [1423, 739], [1343, 833], [1266, 880], [227, 763], [227, 713], [147, 707]],
  ]);

  const bodyMask = await featherMask(bodyHard);
  const metalMask = await featherMask(metalHard);
  const stoneMask = await featherMask(stoneHard);
  const variableMask = unionMasks(bodyMask, metalMask, stoneMask);
  const baseMask = subtractMask(await featherMask(productHard, 0.8), variableMask);

  const hrDiff = sourceDifference(h0, hr);
  const hbDiff = sourceDifference(h0, hb);
  const handleRoi = { x0: 620, y0: 390, x1: 840, y1: 660 };
  const hrExtract = connectedDifferenceMask(hrDiff, handleRoi, 1);
  const hbExtract = connectedDifferenceMask(hbDiff, handleRoi, 2);
  const hrMask = await featherMask(hrExtract.mask, 0.55);
  const hbMask = await featherMask(hbExtract.mask, 0.55);
  // Difference masks include the physically useful cast shadows. Finish
  // recolouring is restricted to the actual metal silhouettes so those
  // shadows and surrounding walnut never become brass/steel/copper halos.
  const hrMaterialMask = await featherMask(ellipseMask(734.5, 535, 61.5, 64.5), 0.8);
  const hbMaterialMask = await featherMask(polygonMask([
    [[692, 442], [698, 439], [708, 442], [710, 448], [710, 599], [706, 606], [697, 606], [692, 600]],
    [[753, 442], [759, 439], [769, 442], [771, 448], [771, 600], [767, 607], [758, 607], [753, 601]],
  ]), 0.8);
  const hrShadowMask = await makeHandleShadowMask(hr, h0, hrMask, hrMaterialMask);
  const hbShadowMask = await makeHandleShadowMask(hb, h0, hbMask, hbMaterialMask);

  await writePng('background.png', h0);
  await writePng('base.png', makeLayer(h0, baseMask, { mode: 'source' }, 1));

  const bodyAverage = averageLuma(h0, bodyMask);
  for (const [code, option] of Object.entries(BODY_OPTIONS)) {
    await writePng(`body/${code}.png`, makeLayer(h0, bodyMask, option, bodyAverage, smoothH0));
  }

  const metalAverage = averageLuma(h0, metalMask);
  for (const [code, option] of Object.entries(METAL_OPTIONS)) {
    await writePng(`metal/${code}.png`, makeLayer(h0, metalMask, option, metalAverage));
  }

  const stoneAverage = averageLuma(h0, stoneMask);
  for (const [code, option] of Object.entries(STONE_OPTIONS)) {
    await writePng(`stone/${code}.png`, makeLayer(h0, stoneMask, option, stoneAverage));
  }

  // The interior beauty render is a second pixel-locked scene. Body, metal,
  // stone and handle overlays are all registered to this one backplate.
  const interiorBodyHard = polygonMask([
    [[423, 488], [518, 492], [518, 779], [423, 775]],
    [[694, 500], [876, 507], [876, 835], [694, 812]],
    [[880, 508], [1078, 516], [1078, 867], [880, 836]],
    [[1082, 517], [1371, 530], [1371, 904], [1082, 867]],
    [[1374, 530], [1438, 509], [1438, 859], [1371, 904]],
  ]);
  const interiorMetalHard = polygonMask([
    [[529, 492], [690, 498], [690, 812], [529, 792]],
    [[485, 778], [1371, 904], [1306, 941], [485, 829]],
    [[1306, 898], [1371, 904], [1306, 941]],
  ]);
  const interiorStoneHard = polygonMask([
    [[423, 477], [526, 467], [1438, 502], [1438, 512], [1372, 531], [423, 486]],
  ]);
  const interiorProductHard = polygonMask([
    [[423, 477], [526, 467], [1438, 502], [1438, 859], [1371, 904], [1306, 941], [485, 829], [485, 784], [423, 775]],
  ]);
  const interiorBodyMask = await featherMask(interiorBodyHard);
  const interiorMetalMask = await featherMask(interiorMetalHard);
  const interiorStoneMask = await featherMask(interiorStoneHard);
  const interiorVariableMask = unionMasks(interiorBodyMask, interiorMetalMask, interiorStoneMask);
  const interiorBaseMask = subtractMask(await featherMask(interiorProductHard, 0.8), interiorVariableMask);

  await writePng('interior/background.png', interior);
  await writePng('interior/base.png', makeLayer(interior, interiorBaseMask, { mode: 'source' }, 1));
  const interiorBodyAverage = averageLuma(interior, interiorBodyMask);
  const interiorMetalAverage = averageLuma(interior, interiorMetalMask);
  const interiorStoneAverage = averageLuma(interior, interiorStoneMask);
  for (const [code, option] of Object.entries(BODY_OPTIONS)) {
    await writePng(`interior/body/${code}.png`, makeLayer(interior, interiorBodyMask, option, interiorBodyAverage, smoothInterior));
  }
  for (const [code, option] of Object.entries(METAL_OPTIONS)) {
    await writePng(`interior/metal/${code}.png`, makeLayer(interior, interiorMetalMask, option, interiorMetalAverage));
  }
  for (const [code, option] of Object.entries(STONE_OPTIONS)) {
    await writePng(`interior/stone/${code}.png`, makeLayer(interior, interiorStoneMask, option, interiorStoneAverage));
  }
  await writeMask('qa/masks/interior_body.png', interiorBodyMask);
  await writeMask('qa/masks/interior_metal.png', interiorMetalMask);
  await writeMask('qa/masks/interior_stone.png', interiorStoneMask);

  const handleSources = {
    HR: { source: hr, mask: hrMask, materialMask: hrMaterialMask, shadowMask: hrShadowMask },
    HB: { source: hb, mask: hbMask, materialMask: hbMaterialMask, shadowMask: hbShadowMask },
  };
  // Both renders depict the same planar five-field front. Four locked front-
  // face corners define a deterministic projective registration. This keeps
  // geometry and finish independent while preserving the photographed handle
  // highlights and their local cast shadows.
  const productToInterior = homographyFromQuads(
    [[147, 332], [1343, 375], [1343, 833], [147, 707]],
    [[423, 488], [1371, 530], [1371, 904], [423, 775]],
  );
  for (const [geometry, handleData] of Object.entries(handleSources)) {
    const average = averageLuma(handleData.source, handleData.materialMask);
    for (const [metalCode, option] of Object.entries(METAL_OPTIONS)) {
      const finishCode = metalCode.replace('M', 'HF');
      const productHandle = makeHandleLayer(handleData.source, handleData.materialMask, handleData.shadowMask, option, average);
      await writePng(
        `handles/${geometry}/${finishCode}.png`,
        productHandle,
      );
      await writePng(
        `interior/handles/${geometry}/${finishCode}.png`,
        warpPerspectiveRgba(productHandle, productToInterior),
      );
    }
  }

  await writeMask('qa/masks/body.png', bodyMask);
  await writeMask('qa/masks/metal.png', metalMask);
  await writeMask('qa/masks/stone.png', stoneMask);
  await writeMask('qa/masks/handle_HR.png', hrMask);
  await writeMask('qa/masks/handle_HB.png', hbMask);
  await writeMask('qa/masks/handle_HR_material.png', hrMaterialMask);
  await writeMask('qa/masks/handle_HB_material.png', hbMaterialMask);
  await writeMask('qa/masks/handle_HR_shadow.png', hrShadowMask);
  await writeMask('qa/masks/handle_HB_shadow.png', hbShadowMask);

  const maskOverlay = await sharp(h0, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } })
    .composite([
      { input: colorOverlay(bodyMask, [221, 80, 68]), raw: { width: WIDTH, height: HEIGHT, channels: 4 } },
      { input: colorOverlay(metalMask, [60, 130, 246]), raw: { width: WIDTH, height: HEIGHT, channels: 4 } },
      { input: colorOverlay(stoneMask, [47, 190, 125]), raw: { width: WIDTH, height: HEIGHT, channels: 4 } },
      { input: colorOverlay(unionMasks(hrMask, hbMask), [255, 199, 52], 0.72), raw: { width: WIDTH, height: HEIGHT, channels: 4 } },
    ])
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.mkdirSync(path.join(outDir, 'qa'), { recursive: true });
  fs.writeFileSync(path.join(outDir, 'qa', 'masks_overlay.png'), maskOverlay);

  await buildContactSheet();
  await buildInteriorContactSheet();
  const fullSizeQa = {
    'qa/P01_default.png': PRESETS.find((preset) => preset.id === 'P01'),
    'qa/P11_black_brass.png': PRESETS.find((preset) => preset.id === 'P11'),
    'qa/independent_M01_HF06.png': { body: 'B04', metal: 'M01', stone: 'S02', handleGeometry: 'HR', handleFinish: 'HF06' },
    'qa/HB_sample.png': PRESETS.find((preset) => preset.id === 'P03'),
    'qa/H0_sample.png': PRESETS.find((preset) => preset.id === 'P02'),
  };
  for (const [relative, configuration] of Object.entries(fullSizeQa)) {
    fs.writeFileSync(path.join(outDir, relative), await composePreset(configuration));
  }
  const fullSizeInteriorQa = {
    'qa/interior_HR_sample.png': PRESETS.find((preset) => preset.id === 'P01'),
    'qa/interior_HB_sample.png': PRESETS.find((preset) => preset.id === 'P03'),
    'qa/interior_H0_sample.png': PRESETS.find((preset) => preset.id === 'P02'),
  };
  for (const [relative, configuration] of Object.entries(fullSizeInteriorQa)) {
    fs.writeFileSync(path.join(outDir, relative), await composeInterior(configuration));
  }

  const bodyNodes = {};
  for (const [code, option] of Object.entries(BODY_OPTIONS)) {
    bodyNodes[code] = await assetNode(`body/${code}.png`, { code, label: option.label, enabled: true });
  }
  const metalNodes = {};
  for (const [code, option] of Object.entries(METAL_OPTIONS)) {
    metalNodes[code] = await assetNode(`metal/${code}.png`, {
      code,
      label: option.label,
      enabled: !option.disabled,
      disabled: Boolean(option.disabled),
      placeholder: Boolean(option.placeholder),
    });
  }
  const stoneNodes = {};
  for (const [code, option] of Object.entries(STONE_OPTIONS)) {
    stoneNodes[code] = await assetNode(`stone/${code}.png`, { code, label: option.label, enabled: true, thicknessMm: 20 });
  }
  const interiorBodyNodes = {};
  for (const [code, option] of Object.entries(BODY_OPTIONS)) {
    interiorBodyNodes[code] = await assetNode(`interior/body/${code}.png`, { code, label: option.label, enabled: true });
  }
  const interiorMetalNodes = {};
  for (const [code, option] of Object.entries(METAL_OPTIONS)) {
    interiorMetalNodes[code] = await assetNode(`interior/metal/${code}.png`, {
      code,
      label: option.label,
      enabled: !option.disabled,
      disabled: Boolean(option.disabled),
      placeholder: Boolean(option.placeholder),
    });
  }
  const interiorStoneNodes = {};
  for (const [code, option] of Object.entries(STONE_OPTIONS)) {
    interiorStoneNodes[code] = await assetNode(`interior/stone/${code}.png`, { code, label: option.label, enabled: true, thicknessMm: 20 });
  }
  const handleGeometries = {
    H0: { label: 'Push-to-open / без ручек', options: { HF00: { code: 'HF00', label: 'Нет видимой ручки', src: null, enabled: true } } },
  };
  for (const geometry of ['HR', 'HB']) {
    const options = {};
    for (const [metalCode, metalOption] of Object.entries(METAL_OPTIONS)) {
      const finishCode = metalCode.replace('M', 'HF');
      options[finishCode] = await assetNode(`handles/${geometry}/${finishCode}.png`, {
        code: finishCode,
        label: metalOption.label,
        enabled: !metalOption.disabled,
        disabled: Boolean(metalOption.disabled),
        placeholder: Boolean(metalOption.placeholder),
      });
    }
    handleGeometries[geometry] = {
      label: geometry === 'HR' ? 'Круглая split-pair' : 'Парные скобы',
      options,
      extraction: {
        source: path.basename(sources[geometry]),
        roi: handleRoi,
        threshold: geometry === 'HR' ? hrExtract.threshold : hbExtract.threshold,
        selectedComponentSizes: geometry === 'HR' ? hrExtract.selectedComponentSizes : hbExtract.selectedComponentSizes,
      },
    };
  }
  const interiorHandleGeometries = {
    H0: { ...handleGeometries.H0 },
  };
  for (const geometry of ['HR', 'HB']) {
    const options = {};
    for (const [metalCode, metalOption] of Object.entries(METAL_OPTIONS)) {
      const finishCode = metalCode.replace('M', 'HF');
      options[finishCode] = await assetNode(`interior/handles/${geometry}/${finishCode}.png`, {
        code: finishCode,
        label: metalOption.label,
        enabled: !metalOption.disabled,
        disabled: Boolean(metalOption.disabled),
        placeholder: Boolean(metalOption.placeholder),
      });
    }
    interiorHandleGeometries[geometry] = {
      label: handleGeometries[geometry].label,
      options,
      registration: {
        mode: 'PROJECTIVE_FRONT_PLANE_TRANSFER',
        sourceScene: 'SCN-PRODUCT-01',
        sourceQuad: [[147, 332], [1343, 375], [1343, 833], [147, 707]],
        targetQuad: [[423, 488], [1371, 530], [1371, 904], [423, 775]],
      },
    };
  }

  const qa = {};
  for (const relative of [
    'qa/contact_sheet.png',
    'qa/masks_overlay.png',
    'qa/masks/body.png',
    'qa/masks/metal.png',
    'qa/masks/stone.png',
    'qa/masks/handle_HR.png',
    'qa/masks/handle_HB.png',
    'qa/masks/handle_HR_material.png',
    'qa/masks/handle_HB_material.png',
    'qa/masks/handle_HR_shadow.png',
    'qa/masks/handle_HB_shadow.png',
    'qa/masks/interior_body.png',
    'qa/masks/interior_metal.png',
    'qa/masks/interior_stone.png',
    'qa/interior_contact_sheet.png',
    ...Object.keys(fullSizeQa),
    ...Object.keys(fullSizeInteriorQa),
  ]) {
    const info = await sharp(path.join(outDir, relative)).metadata();
    const data = fs.readFileSync(path.join(outDir, relative));
    qa[path.basename(relative, '.png')] = {
      src: relative,
      width: info.width,
      height: info.height,
      sha256: sha256(data),
    };
  }

  const manifest = {
    schemaVersion: '1.0.0',
    generatorVersion: '1.0.0',
    productId: 'AUR-SID-01-R1',
    status: 'VISUAL_PILOT_NOT_FOR_PRODUCTION_DIMENSIONS',
    canvas: { width: WIDTH, height: HEIGHT, colorSpace: 'sRGB', format: 'PNG_RGBA' },
    registration: { mode: 'PIXEL_LOCKED', x: 0, y: 0, scale: 1, rotationDeg: 0 },
    sourceHashes: Object.fromEntries(Object.entries(sources).map(([key, file]) => [key, { file: path.basename(file), sha256: sha256(fs.readFileSync(file)) }])),
    assets: {
      background: await assetNode('background.png', { role: 'registered H0 photographic backplate and fallback' }),
      base: await assetNode('base.png', { role: 'fixed seams, reveals and carcass edges' }),
    },
    interiorAssets: {
      background: await assetNode('interior/background.png', { role: 'registered interior H0 beauty backplate' }),
      base: await assetNode('interior/base.png', { role: 'fixed interior-scene seams, reveals and carcass edges' }),
    },
    base: { src: 'background.png', fixedOverlay: 'base.png' },
    order: ['base', 'fixed', 'body', 'metal', 'stone', 'handles'],
    scenes: {
      'SCN-PRODUCT-01': {
        background: 'assets.background',
        base: 'assets.base',
        zoneSet: 'SCN-PRODUCT-01',
        compositingOrder: ['background', 'base', 'BODY', 'METAL', 'STONE', 'HANDLE'],
      },
      'SCN-INTERIOR-01': {
        background: 'interiorAssets.background',
        base: 'interiorAssets.base',
        zoneSet: 'SCN-INTERIOR-01',
        compositingOrder: ['background', 'base', 'BODY', 'METAL', 'STONE', 'HANDLE'],
        interiorHandleStatus: 'READY_PROJECTIVE_FRONT_PLANE_TRANSFER',
        supportedHandleGeometry: ['H0', 'HR', 'HB'],
      },
    },
    zones: {
      BODY: { options: bodyNodes, mask: 'qa/masks/body.png' },
      METAL: { options: metalNodes, mask: 'qa/masks/metal.png' },
      STONE: { options: stoneNodes, mask: 'qa/masks/stone.png' },
      HANDLE: { geometries: handleGeometries },
    },
    zonesByScene: {
      'SCN-PRODUCT-01': {
        BODY: { options: bodyNodes, mask: 'qa/masks/body.png' },
        METAL: { options: metalNodes, mask: 'qa/masks/metal.png' },
        STONE: { options: stoneNodes, mask: 'qa/masks/stone.png' },
        HANDLE: { geometries: handleGeometries },
      },
      'SCN-INTERIOR-01': {
        BODY: { options: interiorBodyNodes, mask: 'qa/masks/interior_body.png' },
        METAL: { options: interiorMetalNodes, mask: 'qa/masks/interior_metal.png' },
        STONE: { options: interiorStoneNodes, mask: 'qa/masks/interior_stone.png' },
        HANDLE: {
          status: 'READY',
          geometries: interiorHandleGeometries,
        },
      },
    },
    groups: {
      body: bodyNodes,
      metal: metalNodes,
      stone: stoneNodes,
      handles: handleGeometries,
    },
    defaults: { body: 'B01', metal: 'M06', stone: 'S02', handleGeometry: 'HR', handleFinish: 'HF06' },
    presets: PRESETS,
    qa,
    deterministicBuild: {
      aiGeneratedVariants: false,
      randomSeed: null,
      note: 'All layers are deterministic transforms of pixel-registered canonical renders; product handle geometry comes from localized connected source differences and is registered into the interior by a locked front-plane homography.',
    },
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  process.stdout.write([
    `Built deterministic layers in ${outDir}`,
    `Canvas: ${WIDTH}x${HEIGHT} RGBA`,
    `Body: ${Object.keys(BODY_OPTIONS).length}`,
    `Metal: ${Object.keys(METAL_OPTIONS).length}`,
    `Stone: ${Object.keys(STONE_OPTIONS).length}`,
    `Handles: HR ${Object.keys(METAL_OPTIONS).length}, HB ${Object.keys(METAL_OPTIONS).length}, H0`,
    `HR components: ${hrExtract.selectedComponentSizes.join(', ')}`,
    `HB components: ${hbExtract.selectedComponentSizes.join(', ')}`,
  ].join('\n') + '\n');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
