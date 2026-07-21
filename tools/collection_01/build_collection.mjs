import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

import {
  BODY_OPTIONS,
  CATALOG_ORDER,
  INTERIOR_SCENES,
  LIBRARIES,
  METAL_OPTIONS,
  PRODUCTS,
  STONE_OPTIONS,
  UPHOLSTERY_OPTIONS,
} from './products.config.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, '..', '..', '..', '..');
const sourceDir = path.join(projectRoot, 'designs', 'collection_01_quiet_monumentality');
const idMapDir = path.join(projectRoot, 'work', 'imagegen', 'material_id');
const outDir = path.resolve(here, '..', '..', 'public', 'collections', 'collection_01');

const VERSION = '2.1.0';
const QA_COLORS = {
  BODY: [221, 80, 68],
  METAL: [60, 130, 246],
  STONE: [47, 190, 125],
  UPHOLSTERY: [169, 85, 247],
  HANDLE: [255, 199, 52],
};

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function clamp(value, min = 0, max = 255) {
  return Math.max(min, Math.min(max, value));
}

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function relativeAsset(file) {
  return path.relative(outDir, file).replaceAll('\\', '/');
}

function safeResetOutput() {
  const parent = path.basename(path.dirname(outDir));
  assert(path.basename(outDir) === 'collection_01' && parent === 'collections', `Refusing to reset unsafe output: ${outDir}`);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
}

async function readRgba(file) {
  const result = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: result.data, width: result.info.width, height: result.info.height, channels: result.info.channels };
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

function rasterShape(shape, width, height) {
  const pixels = width * height;
  const mask = new Uint8Array(pixels);
  if (shape.type === 'rect') {
    const x0 = Math.max(0, Math.floor(shape.x));
    const y0 = Math.max(0, Math.floor(shape.y));
    const x1 = Math.min(width, Math.ceil(shape.x + shape.width));
    const y1 = Math.min(height, Math.ceil(shape.y + shape.height));
    for (let y = y0; y < y1; y += 1) mask.fill(255, y * width + x0, y * width + x1);
    return mask;
  }
  if (shape.type === 'ellipse') {
    const x0 = Math.max(0, Math.floor(shape.cx - shape.rx));
    const x1 = Math.min(width - 1, Math.ceil(shape.cx + shape.rx));
    const y0 = Math.max(0, Math.floor(shape.cy - shape.ry));
    const y1 = Math.min(height - 1, Math.ceil(shape.cy + shape.ry));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const dx = (x + 0.5 - shape.cx) / shape.rx;
        const dy = (y + 0.5 - shape.cy) / shape.ry;
        if (dx * dx + dy * dy <= 1) mask[y * width + x] = 255;
      }
    }
    return mask;
  }
  assert(shape.type === 'polygon', `Unsupported shape type ${shape.type}`);
  const polygon = shape.points;
  const xs = polygon.map(([x]) => x);
  const ys = polygon.map(([, y]) => y);
  const minX = Math.max(0, Math.floor(Math.min(...xs)));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(...xs)));
  const minY = Math.max(0, Math.floor(Math.min(...ys)));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(...ys)));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (pointInPolygon(x + 0.5, y + 0.5, polygon)) mask[y * width + x] = 255;
    }
  }
  return mask;
}

function unionMasks(masks, pixels) {
  const result = new Uint8Array(pixels);
  for (const mask of masks) {
    for (let i = 0; i < pixels; i += 1) result[i] = Math.max(result[i], mask[i]);
  }
  return result;
}

function subtractMask(base, subtract) {
  const result = new Uint8Array(base.length);
  for (let i = 0; i < base.length; i += 1) result[i] = Math.round(base[i] * (1 - subtract[i] / 255));
  return result;
}

function rgbToHsv(r, g, b) {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === rr) h = ((gg - bb) / delta) % 6;
    else if (max === gg) h = (bb - rr) / delta + 2;
    else h = (rr - gg) / delta + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  return [h, max === 0 ? 0 : delta / max, max];
}

function lumaAt(data, pixel) {
  const p = pixel * 4;
  return data[p] * 0.2126 + data[p + 1] * 0.7152 + data[p + 2] * 0.0722;
}

function gatePixel(kind, r, g, b) {
  if (!kind || kind === 'none') return true;
  const [h, s, v] = rgbToHsv(r, g, b);
  const l = r * 0.2126 + g * 0.7152 + b * 0.0722;
  if (kind === 'walnut') return l >= 15 && l <= 145 && s >= 0.14 && h <= 0.095 && r - b >= 9;
  if (kind === 'brass') return l >= 25 && l <= 215 && s >= 0.13 && h >= 0.055 && h <= 0.165 && r - b >= 12;
  if (kind === 'handleBrass') return l >= 45 && l <= 215 && s >= 0.22 && h >= 0.072 && h <= 0.145 && r - b >= 20 && g - b >= 7;
  if (kind === 'stone') return l >= 18 && l <= 155 && s <= 0.34 && Math.abs(r - g) <= 38;
  if (kind === 'upholstery') return l >= 95 && l <= 235 && s <= 0.30 && v >= 0.38;
  throw new Error(`Unsupported material gate: ${kind}`);
}

async function buildMask(source, width, height, spec) {
  const pixels = width * height;
  const include = unionMasks(spec.include.map((shape) => rasterShape(shape, width, height)), pixels);
  let mask = include;
  if (spec.exclude?.length) {
    const exclude = unionMasks(spec.exclude.map((shape) => rasterShape(shape, width, height)), pixels);
    mask = subtractMask(mask, exclude);
  }
  if (spec.gate && spec.gate !== 'none') {
    for (let i = 0; i < pixels; i += 1) {
      if (!mask[i]) continue;
      const p = i * 4;
      if (!gatePixel(spec.gate, source[p], source[p + 1], source[p + 2])) mask[i] = 0;
    }
  }
  if (spec.close) {
    mask = erodeMask(dilateMask(mask, width, height, spec.close), width, height, spec.close);
    for (let i = 0; i < pixels; i += 1) if (!include[i]) mask[i] = 0;
  }
  if (spec.seeds?.length) mask = seededComponents(mask, width, height, spec.seeds, spec.seedRadius ?? 14);
  if (spec.fillHoles) mask = fillSmallHoles(mask, include, width, height, spec.fillHoles);
  if (spec.grow) {
    const grown = dilateMask(mask, width, height, spec.grow);
    for (let i = 0; i < pixels; i += 1) mask[i] = include[i] ? grown[i] : 0;
  }
  let pipeline = sharp(Buffer.from(mask), { raw: { width, height, channels: 1 } });
  if ((spec.median ?? 3) >= 3) pipeline = pipeline.median(spec.median ?? 3);
  if ((spec.feather ?? 0.70) > 0) pipeline = pipeline.blur(spec.feather ?? 0.70);
  const processed = await pipeline.extractChannel(0).raw().toBuffer();
  return new Uint8Array(processed);
}

async function buildIdMask(idMap, width, height, selector, spec = {}) {
  const target = Array.isArray(selector)
    ? selector
    : ({ r: [255, 0, 0], g: [0, 255, 0], b: [0, 0, 255] }[String(selector).toLowerCase()]);
  assert(target?.length === 3, `Unsupported ID-map selector: ${selector}`);
  const activeChannels = target.map((value, index) => value >= 128 ? index : -1).filter((index) => index >= 0);
  const inactiveChannels = [0, 1, 2].filter((index) => !activeChannels.includes(index));
  const pixels = width * height;
  const hard = new Uint8Array(pixels);
  const minValue = spec.idMinValue ?? 42;
  const minDominance = spec.idMinDominance ?? 18;
  for (let i = 0; i < pixels; i += 1) {
    const p = i * 4;
    const selected = Math.min(...activeChannels.map((index) => idMap[p + index]));
    const other = inactiveChannels.length ? Math.max(...inactiveChannels.map((index) => idMap[p + index])) : 0;
    if (selected >= minValue && selected - other >= minDominance) hard[i] = 255;
  }
  let mask = hard;
  if ((spec.idInset ?? 1) > 0) mask = erodeMask(mask, width, height, spec.idInset ?? 1);
  const processed = await sharp(Buffer.from(mask), { raw: { width, height, channels: 1 } })
    .blur(spec.feather ?? 0.62)
    .extractChannel(0)
    .raw()
    .toBuffer();
  return new Uint8Array(processed);
}

function maskCoverage(mask) {
  return mask.reduce((sum, value) => sum + (value > 0 ? 1 : 0), 0);
}

function assertMaskSeparation(ownerId, masks) {
  const ids = Object.keys(masks);
  for (let a = 0; a < ids.length; a += 1) {
    for (let b = a + 1; b < ids.length; b += 1) {
      const left = masks[ids[a]];
      const right = masks[ids[b]];
      let overlap = 0;
      let strongOverlap = 0;
      for (let i = 0; i < left.length; i += 1) {
        if (left[i] && right[i]) overlap += 1;
        if (left[i] >= 128 && right[i] >= 128) strongOverlap += 1;
      }
      const smaller = Math.max(1, Math.min(maskCoverage(left), maskCoverage(right)));
      assert(strongOverlap / smaller <= 0.012, `${ownerId}/${ids[a]}+${ids[b]} strong mask overlap ${(strongOverlap / smaller * 100).toFixed(2)}%`);
      if (overlap > 0) process.stdout.write(`QA ${ownerId}: ${ids[a]}+${ids[b]} feather overlap ${overlap}px, strong ${strongOverlap}px\n`);
    }
  }
}

async function buildZoneMasks(source, width, height, zones, idMap = null) {
  const masks = {};
  for (const [groupId, zone] of Object.entries(zones)) {
    if (zone.idChannel || zone.idColor) assert(idMap, `${groupId} requires an ID map`);
    masks[groupId] = zone.idChannel || zone.idColor
      ? await buildIdMask(idMap, width, height, zone.idColor ?? zone.idChannel, zone)
      : await buildMask(source, width, height, zone);
  }
  const priority = { BODY: 10, METAL: 20, UPHOLSTERY: 30, STONE: 40 };
  const ids = Object.keys(masks).sort((left, right) => (priority[right] ?? 0) - (priority[left] ?? 0));
  for (let highIndex = 0; highIndex < ids.length; highIndex += 1) {
    const high = masks[ids[highIndex]];
    for (let lowIndex = highIndex + 1; lowIndex < ids.length; lowIndex += 1) {
      const low = masks[ids[lowIndex]];
      for (let i = 0; i < low.length; i += 1) {
        if (high[i]) low[i] = Math.round(low[i] * (1 - high[i] / 255));
      }
    }
  }
  return masks;
}

function averageLuma(source, mask) {
  let sum = 0;
  let weight = 0;
  for (let i = 0; i < mask.length; i += 1) {
    if (!mask[i]) continue;
    sum += lumaAt(source, i) * mask[i];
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

function makeLayer(source, mask, option, average, width, height, smoothSource = null) {
  const pixels = width * height;
  const output = Buffer.alloc(pixels * 4);
  const lumaSource = option.smooth && smoothSource ? smoothSource : source;
  for (let i = 0; i < pixels; i += 1) {
    const alpha = mask[i];
    if (!alpha) continue;
    const p = i * 4;
    if (option.mode === 'source') {
      output[p] = source[p];
      output[p + 1] = source[p + 1];
      output[p + 2] = source[p + 2];
    } else {
      const relative = clamp(lumaAt(lumaSource, i) / average, 0.28, 2.25);
      let shade = Math.pow(relative, option.contrast ?? 0.75);
      const x = i % width;
      const y = Math.floor(i / width);
      shade *= patternAt(x, y, option.pattern);
      output[p] = Math.round(clamp(option.target[0] * shade));
      output[p + 1] = Math.round(clamp(option.target[1] * shade));
      output[p + 2] = Math.round(clamp(option.target[2] * shade));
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

function colorOverlay(mask, color, opacity, width, height) {
  const output = Buffer.alloc(width * height * 4);
  for (let i = 0; i < mask.length; i += 1) {
    if (!mask[i]) continue;
    const p = i * 4;
    output[p] = color[0];
    output[p + 1] = color[1];
    output[p + 2] = color[2];
    output[p + 3] = Math.round(mask[i] * opacity);
  }
  return output;
}

async function writeRgba(target, rgba, width, height) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await sharp(rgba, { raw: { width, height, channels: 4 } })
    .png({ compressionLevel: 9, adaptiveFiltering: false, palette: false })
    .toFile(target);
}

async function writeMask(target, mask, width, height) {
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < mask.length; i += 1) {
    const p = i * 4;
    rgba[p] = 255;
    rgba[p + 1] = 255;
    rgba[p + 2] = 255;
    rgba[p + 3] = mask[i];
  }
  await writeRgba(target, rgba, width, height);
}

async function copyAsRgba(source, target) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await sharp(source).ensureAlpha().png({ compressionLevel: 9, adaptiveFiltering: false, palette: false }).toFile(target);
}

async function buildThumbnail(source, target) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await sharp(source)
    .ensureAlpha()
    .resize(360, 240, { fit: 'contain', background: { r: 201, g: 194, b: 186, alpha: 1 } })
    .png({ compressionLevel: 9, adaptiveFiltering: true, palette: true, quality: 88 })
    .toFile(target);
  return assetNode(target, { role: 'Catalog thumbnail' });
}

async function assetNode(file, extra = {}) {
  const data = fs.readFileSync(file);
  const metadata = await sharp(file).metadata();
  return {
    src: relativeAsset(file),
    width: metadata.width,
    height: metadata.height,
    sha256: sha256(data),
    ...extra,
  };
}

function sourceNode(file) {
  const data = fs.readFileSync(file);
  return { file: path.basename(file), sha256: sha256(data) };
}

function diffMagnitude(a, b) {
  const pixels = a.length / 4;
  const diff = new Uint8Array(pixels);
  for (let i = 0; i < pixels; i += 1) {
    const p = i * 4;
    diff[i] = Math.max(
      Math.abs(a[p] - b[p]),
      Math.abs(a[p + 1] - b[p + 1]),
      Math.abs(a[p + 2] - b[p + 2]),
    );
  }
  return diff;
}

function dilateMask(mask, width, height, radius) {
  const result = new Uint8Array(mask.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let value = 0;
      for (let dy = -radius; dy <= radius && !value; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -radius; dx <= radius; dx += 1) {
          const xx = x + dx;
          if (xx >= 0 && xx < width && mask[yy * width + xx]) {
            value = 255;
            break;
          }
        }
      }
      result[y * width + x] = value;
    }
  }
  return result;
}

function erodeMask(mask, width, height, radius) {
  const result = new Uint8Array(mask.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let value = 255;
      for (let dy = -radius; dy <= radius && value; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) { value = 0; break; }
        for (let dx = -radius; dx <= radius; dx += 1) {
          const xx = x + dx;
          if (xx < 0 || xx >= width || !mask[yy * width + xx]) { value = 0; break; }
        }
      }
      result[y * width + x] = value;
    }
  }
  return result;
}

function seededComponents(mask, width, height, seeds, radius) {
  const selected = new Uint8Array(mask.length);
  for (const [seedX, seedY] of seeds) {
    let start = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let dy = -radius; dy <= radius; dy += 1) {
      const y = Math.round(seedY + dy);
      if (y < 0 || y >= height) continue;
      for (let dx = -radius; dx <= radius; dx += 1) {
        const x = Math.round(seedX + dx);
        if (x < 0 || x >= width) continue;
        const index = y * width + x;
        const distance = dx * dx + dy * dy;
        if (mask[index] && distance < bestDistance) { start = index; bestDistance = distance; }
      }
    }
    assert(start >= 0, `No gated mask pixel near seed ${seedX},${seedY}`);
    if (selected[start]) continue;
    const stack = [start];
    selected[start] = 1;
    while (stack.length) {
      const current = stack.pop();
      const x = current % width;
      const y = Math.floor(current / width);
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          const next = yy * width + xx;
          if (mask[next] && !selected[next]) { selected[next] = 1; stack.push(next); }
        }
      }
    }
  }
  const output = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i += 1) if (selected[i]) output[i] = mask[i];
  return output;
}

function fillSmallHoles(mask, include, width, height, maxArea) {
  const visited = new Uint8Array(mask.length);
  const output = new Uint8Array(mask);
  for (let start = 0; start < mask.length; start += 1) {
    if (mask[start] || !include[start] || visited[start]) continue;
    const stack = [start];
    const component = [];
    visited[start] = 1;
    let touchesIncludeBoundary = false;
    while (stack.length) {
      const current = stack.pop();
      component.push(current);
      const x = current % width;
      const y = Math.floor(current / width);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || xx >= width || yy < 0 || yy >= height) { touchesIncludeBoundary = true; continue; }
        const next = yy * width + xx;
        if (!include[next]) { touchesIncludeBoundary = true; continue; }
        if (!mask[next] && !visited[next]) { visited[next] = 1; stack.push(next); }
      }
    }
    if (!touchesIncludeBoundary && component.length <= maxArea) for (const pixel of component) output[pixel] = 255;
  }
  return output;
}

function connectedHandleMask(diff, width, height, rois, threshold = 12) {
  const selected = new Uint8Array(width * height);
  const componentSizes = [];
  for (const roi of rois) {
    const roiWidth = roi.x1 - roi.x0 + 1;
    const roiHeight = roi.y1 - roi.y0 + 1;
    const binary = new Uint8Array(roiWidth * roiHeight);
    for (let y = 0; y < roiHeight; y += 1) {
      for (let x = 0; x < roiWidth; x += 1) {
        binary[y * roiWidth + x] = diff[(y + roi.y0) * width + x + roi.x0] >= threshold ? 1 : 0;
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
      if (pixels.length >= 45) components.push(pixels);
    }
    components.sort((left, right) => right.length - left.length);
    assert(components.length > 0, `No handle component found in ROI ${JSON.stringify(roi)}`);
    const keep = components.filter((component, index) => index < 8 && component.length >= Math.max(45, components[0].length * 0.015));
    componentSizes.push(keep.map((component) => component.length));
    for (const component of keep) {
      for (const local of component) {
        const x = local % roiWidth;
        const y = Math.floor(local / roiWidth);
        selected[(y + roi.y0) * width + x + roi.x0] = 255;
      }
    }
  }
  const gate = dilateMask(selected, width, height, 4);
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i += 1) {
    if (!gate[i]) continue;
    const normalized = clamp((diff[i] - 2.5) / 10.5, 0, 1);
    const smooth = normalized * normalized * (3 - 2 * normalized);
    mask[i] = Math.round(smooth * 255);
  }
  return { mask, threshold, componentSizes };
}

function restrictMaskToRois(mask, width, height, rois) {
  const result = new Uint8Array(mask.length);
  for (const roi of rois) {
    const x0 = Math.max(0, Math.floor(roi.x0));
    const y0 = Math.max(0, Math.floor(roi.y0));
    const x1 = Math.min(width - 1, Math.ceil(roi.x1));
    const y1 = Math.min(height - 1, Math.ceil(roi.y1));
    for (let y = y0; y <= y1; y += 1) {
      const offset = y * width;
      for (let x = x0; x <= x1; x += 1) result[offset + x] = mask[offset + x];
    }
  }
  return result;
}

async function featherMask(mask, width, height, sigma) {
  if (!sigma) return mask;
  return new Uint8Array(await sharp(Buffer.from(mask), { raw: { width, height, channels: 1 } })
    .blur(sigma)
    .extractChannel(0)
    .raw()
    .toBuffer());
}

async function materialHandleMask(source, fullMask, width, height) {
  const mask = new Uint8Array(fullMask.length);
  for (let i = 0; i < mask.length; i += 1) {
    if (!fullMask[i]) continue;
    const p = i * 4;
    if (gatePixel('handleBrass', source[p], source[p + 1], source[p + 2])) mask[i] = fullMask[i];
  }
  const grown = dilateMask(mask, width, height, 1);
  return new Uint8Array(await sharp(Buffer.from(grown), { raw: { width, height, channels: 1 } })
    .blur(0.55)
    .extractChannel(0)
    .raw()
    .toBuffer());
}

async function handleShadowMask(source, base, fullMask, materialMask, width, height) {
  const shadow = new Uint8Array(fullMask.length);
  const materialNeighborhood = dilateMask(materialMask, width, height, 9);
  for (let i = 0; i < shadow.length; i += 1) {
    if (!fullMask[i] || !materialNeighborhood[i]) continue;
    const darkening = lumaAt(base, i) - lumaAt(source, i);
    const strength = clamp((darkening - 4) / 48, 0, 0.58);
    shadow[i] = Math.round(fullMask[i] * strength * (1 - materialMask[i] / 255));
  }
  return new Uint8Array(await sharp(Buffer.from(shadow), { raw: { width, height, channels: 1 } })
    .blur(1.6)
    .extractChannel(0)
    .raw()
    .toBuffer());
}

function makeHandleLayer(source, materialMask, shadowMask, option, average, width, height) {
  const transformed = makeLayer(source, materialMask, option, average, width, height);
  const output = Buffer.alloc(width * height * 4);
  for (let i = 0; i < materialMask.length; i += 1) {
    if (!materialMask[i] && !shadowMask[i]) continue;
    const p = i * 4;
    const materialAlpha = materialMask[i] / 255;
    const shadowAlpha = (shadowMask[i] / 255) * (1 - materialAlpha);
    const totalAlpha = materialAlpha + shadowAlpha;
    if (!totalAlpha) continue;
    const materialRgb = option.mode === 'source'
      ? [source[p], source[p + 1], source[p + 2]]
      : [transformed[p], transformed[p + 1], transformed[p + 2]];
    output[p] = Math.round((materialRgb[0] * materialAlpha + 13 * shadowAlpha) / totalAlpha);
    output[p + 1] = Math.round((materialRgb[1] * materialAlpha + 10 * shadowAlpha) / totalAlpha);
    output[p + 2] = Math.round((materialRgb[2] * materialAlpha + 8 * shadowAlpha) / totalAlpha);
    output[p + 3] = Math.round(totalAlpha * 255);
  }
  return output;
}

function sourceMaskedLayer(source, mask, width, height) {
  const output = Buffer.alloc(width * height * 4);
  for (let i = 0; i < mask.length; i += 1) {
    if (!mask[i]) continue;
    const p = i * 4;
    output[p] = source[p];
    output[p + 1] = source[p + 1];
    output[p + 2] = source[p + 2];
    output[p + 3] = mask[i];
  }
  return output;
}

function overRgba(bottom, top, width, height) {
  const output = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const p = i * 4;
    const topAlpha = top[p + 3] / 255;
    const bottomAlpha = bottom[p + 3] / 255;
    const outAlpha = topAlpha + bottomAlpha * (1 - topAlpha);
    if (!outAlpha) continue;
    output[p] = Math.round((top[p] * topAlpha + bottom[p] * bottomAlpha * (1 - topAlpha)) / outAlpha);
    output[p + 1] = Math.round((top[p + 1] * topAlpha + bottom[p + 1] * bottomAlpha * (1 - topAlpha)) / outAlpha);
    output[p + 2] = Math.round((top[p + 2] * topAlpha + bottom[p + 2] * bottomAlpha * (1 - topAlpha)) / outAlpha);
    output[p + 3] = Math.round(outAlpha * 255);
  }
  return output;
}

function optionGroupDefaults(groupIds, withHandles = false) {
  const defaults = {};
  if (groupIds.includes('BODY')) defaults.body = 'B01';
  if (groupIds.includes('METAL')) defaults.metal = 'M06';
  if (groupIds.includes('STONE')) defaults.stone = 'S02';
  if (groupIds.includes('UPHOLSTERY')) defaults.upholstery = 'U01';
  if (withHandles) {
    defaults.handleGeometry = 'HR';
    defaults.handleFinish = 'HF06';
  }
  return defaults;
}

function productPresets(groupIds, withHandles = false) {
  const rows = [
    { id: 'P01', name: 'Signature Patina', BODY: 'B01', METAL: 'M06', STONE: 'S02', UPHOLSTERY: 'U01', handleGeometry: 'HR', handleFinish: 'HF06' },
    { id: 'P04', name: 'Light Oak Steel', BODY: 'B02', METAL: 'M01', STONE: 'S01', UPHOLSTERY: 'U02', handleGeometry: 'HB', handleFinish: 'HF01' },
    { id: 'P11', name: 'Black Brass', BODY: 'B05', METAL: 'M05', STONE: 'S01', UPHOLSTERY: 'U03', handleGeometry: 'H0', handleFinish: 'HF00' },
  ];
  return rows.map((row) => {
    const preset = { id: row.id, name: row.name };
    if (groupIds.includes('BODY')) preset.body = row.BODY;
    if (groupIds.includes('METAL')) preset.metal = row.METAL;
    if (groupIds.includes('STONE')) preset.stone = row.STONE;
    if (groupIds.includes('UPHOLSTERY')) preset.upholstery = row.UPHOLSTERY;
    if (withHandles) {
      preset.handleGeometry = row.handleGeometry;
      preset.handleFinish = row.handleFinish;
    }
    return preset;
  });
}

function contrastPreset(groupIds, withHandles = false) {
  const preset = { id: 'QA_CONTRAST', name: 'QA · White / polished steel / white stone' };
  if (groupIds.includes('BODY')) preset.body = 'B03';
  if (groupIds.includes('METAL')) preset.metal = 'M02';
  if (groupIds.includes('STONE')) preset.stone = 'S01';
  if (groupIds.includes('UPHOLSTERY')) preset.upholstery = 'U03';
  if (withHandles) {
    preset.handleGeometry = 'HR';
    preset.handleFinish = 'HF02';
  }
  return preset;
}

async function composeProduct(sceneDir, product, preset, optionGroups) {
  const layers = [{ input: path.join(sceneDir, 'base.png') }];
  const codeByGroup = {
    BODY: preset.body,
    METAL: preset.metal,
    STONE: preset.stone,
    UPHOLSTERY: preset.upholstery,
  };
  for (const groupId of ['BODY', 'METAL', 'STONE', 'UPHOLSTERY']) {
    const code = codeByGroup[groupId];
    if (code && optionGroups[groupId]?.status === 'READY') layers.push({ input: path.join(sceneDir, 'zones', groupId, `${code}.png`) });
  }
  if (optionGroups.HANDLE?.status === 'READY' && preset.handleGeometry && preset.handleFinish) {
    const handleFile = path.join(sceneDir, 'zones', 'HANDLE', preset.handleGeometry, `${preset.handleFinish}.png`);
    // Product H0 intentionally has no bitmap; an interior H0 can contain a
    // registered local cleanup layer that removes handles from its backplate.
    if (fs.existsSync(handleFile)) layers.push({ input: handleFile });
  }
  return sharp(path.join(sceneDir, 'background.png')).composite(layers).png({ compressionLevel: 9 }).toBuffer();
}

async function buildReadyProduct(productId, product, fixedScenes) {
  const sceneId = 'SCN-PRODUCT-01';
  const productDir = path.join(outDir, 'products', productId);
  const sceneDir = path.join(productDir, sceneId);
  fs.mkdirSync(sceneDir, { recursive: true });
  const sourceFile = path.join(sourceDir, product.source);
  const { data: source, width, height } = await readRgba(sourceFile);
  const pixels = width * height;
  const backgroundFile = path.join(sceneDir, 'background.png');
  const baseFile = path.join(sceneDir, 'base.png');
  await writeRgba(backgroundFile, source, width, height);
  await writeRgba(baseFile, Buffer.alloc(pixels * 4), width, height);
  const smoothSource = await sharp(source, { raw: { width, height, channels: 4 } }).blur(4).raw().toBuffer();
  const thumbnail = await buildThumbnail(sourceFile, path.join(productDir, 'thumbnail.png'));
  let idMap = null;
  let idMapFile = null;
  if (product.idMap) {
    idMapFile = path.join(idMapDir, product.idMap);
    assert(fs.existsSync(idMapFile), `Missing ID map for ${productId}: ${idMapFile}`);
    const loaded = await readRgba(idMapFile);
    assert(loaded.width === width && loaded.height === height, `${productId} ID-map canvas mismatch: ${loaded.width}x${loaded.height} vs ${width}x${height}`);
    idMap = loaded.data;
  }

  const optionGroups = {};
  const masks = await buildZoneMasks(source, width, height, product.zones, idMap);
  const overlayLayers = [];
  for (const [groupId, zone] of Object.entries(product.zones)) {
    const mask = masks[groupId];
    const coverage = maskCoverage(mask);
    assert(coverage > 250, `${productId}/${groupId} mask coverage is suspiciously small: ${coverage}`);
    const maskFile = path.join(sceneDir, 'masks', `${groupId}.png`);
    await writeMask(maskFile, mask, width, height);
    overlayLayers.push({
      input: colorOverlay(mask, QA_COLORS[groupId], 0.58, width, height),
      raw: { width, height, channels: 4 },
    });
    const library = LIBRARIES[zone.library];
    const average = averageLuma(source, mask);
    const options = {};
    for (const [code, option] of Object.entries(library)) {
      const rgba = makeLayer(source, mask, option, average, width, height, smoothSource);
      const target = path.join(sceneDir, 'zones', groupId, `${code}.png`);
      await writeRgba(target, rgba, width, height);
      options[code] = {
        code,
        label: option.label,
        enabled: !option.disabled,
        disabled: Boolean(option.disabled),
        note: option.note,
        thicknessMm: option.thicknessMm,
        approval: option.approval,
        asset: await assetNode(target),
      };
      for (const key of Object.keys(options[code])) if (options[code][key] === undefined) delete options[code][key];
    }
    optionGroups[groupId] = {
      id: groupId,
      status: 'READY',
      note: groupId === 'UPHOLSTERY'
        ? 'U01–U03 — визуальные образцы; ткань и физические swatches не утверждены.'
        : 'Детерминированная визуальная замена отделки по зарегистрированной image-space mask.',
      library: zone.library,
      mask: await assetNode(maskFile, { coveragePixels: coverage }),
      options,
    };
  }
  assertMaskSeparation(productId, masks);

  let handleExtraction = null;
  if (product.handleSources) {
    const geometries = {
      H0: {
        label: 'Интегрированный захват / без накладной ручки',
        options: { HF00: { code: 'HF00', label: 'Без накладной ручки', enabled: true, asset: null } },
      },
    };
    handleExtraction = {};
    for (const geometry of ['HR', 'HB']) {
      const variantFile = path.join(sourceDir, product.handleSources[geometry]);
      const { data: variant, width: variantWidth, height: variantHeight } = await readRgba(variantFile);
      assert(variantWidth === width && variantHeight === height, `${productId}/${geometry} canvas mismatch`);
      const geometryRois = product.handleRois[geometry];
      const extracted = connectedHandleMask(diffMagnitude(variant, source), width, height, geometryRois);
      const materialMask = await materialHandleMask(variant, extracted.mask, width, height);
      // Beauty variants contain small local re-render noise around the handle.
      // It must not become a grey halo in a deterministic layer, therefore the
      // first release keeps only source-confirmed metal pixels and no inferred
      // shadow. A dedicated shadow pass is listed as a source-render blocker.
      const shadowMask = new Uint8Array(width * height);
      const coverage = materialMask.reduce((sum, value) => sum + (value > 0 ? 1 : 0), 0);
      assert(coverage > 1200, `${productId}/${geometry} handle coverage is suspiciously small: ${coverage}`);
      const fullMaskFile = path.join(sceneDir, 'masks', `HANDLE_${geometry}.png`);
      const materialMaskFile = path.join(sceneDir, 'masks', `HANDLE_${geometry}_MATERIAL.png`);
      const shadowMaskFile = path.join(sceneDir, 'masks', `HANDLE_${geometry}_SHADOW.png`);
      await writeMask(fullMaskFile, extracted.mask, width, height);
      await writeMask(materialMaskFile, materialMask, width, height);
      await writeMask(shadowMaskFile, shadowMask, width, height);
      overlayLayers.push({
        input: colorOverlay(extracted.mask, QA_COLORS.HANDLE, 0.76, width, height),
        raw: { width, height, channels: 4 },
      });
      const average = averageLuma(variant, materialMask);
      const options = {};
      for (const [metalCode, option] of Object.entries(METAL_OPTIONS)) {
        const finishCode = metalCode.replace('M', 'HF');
        const rgba = makeHandleLayer(variant, materialMask, shadowMask, option, average, width, height);
        const target = path.join(sceneDir, 'zones', 'HANDLE', geometry, `${finishCode}.png`);
        await writeRgba(target, rgba, width, height);
        options[finishCode] = {
          code: finishCode,
          label: option.label,
          enabled: !option.disabled,
          disabled: Boolean(option.disabled),
          note: option.note,
          asset: await assetNode(target),
        };
        if (!options[finishCode].note) delete options[finishCode].note;
      }
      geometries[geometry] = {
        label: geometry === 'HR' ? 'Круглая split-pair' : 'Ручка-скоба',
        sourceImage: product.handleSources[geometry],
        extraction: {
          mode: 'LOCAL_CONNECTED_SOURCE_DIFFERENCE',
          threshold: extracted.threshold,
          rois: geometryRois,
          componentSizes: extracted.componentSizes,
          fullMask: await assetNode(fullMaskFile),
          materialMask: await assetNode(materialMaskFile),
          shadowMask: await assetNode(shadowMaskFile),
        },
        options,
      };
      handleExtraction[geometry] = geometries[geometry].extraction;
    }
    optionGroups.HANDLE = {
      id: 'HANDLE',
      status: 'READY',
      note: 'Геометрии H0/HR/HB взяты только из зарегистрированных исходников 10/10a/10b.',
      geometries,
    };
  }

  for (const [groupId, node] of Object.entries(product.fixedGroups ?? {})) optionGroups[groupId] = { id: groupId, ...node };
  const defaults = optionGroupDefaults(Object.keys(product.zones), Boolean(product.handleSources));
  const presets = productPresets(Object.keys(product.zones), Boolean(product.handleSources));

  const overlayFile = path.join(sceneDir, 'qa', 'masks_overlay.png');
  fs.mkdirSync(path.dirname(overlayFile), { recursive: true });
  await sharp(backgroundFile).composite(overlayLayers).png({ compressionLevel: 9 }).toFile(overlayFile);
  const qa = { masksOverlay: await assetNode(overlayFile) };
  for (const preset of presets) {
    const target = path.join(sceneDir, 'qa', `${preset.id}.png`);
    fs.writeFileSync(target, await composeProduct(sceneDir, product, preset, optionGroups));
    qa[preset.id] = await assetNode(target);
  }
  const contrast = contrastPreset(Object.keys(product.zones), Boolean(product.handleSources));
  const contrastFile = path.join(sceneDir, 'qa', `${contrast.id}.png`);
  fs.writeFileSync(contrastFile, await composeProduct(sceneDir, product, contrast, optionGroups));
  qa[contrast.id] = await assetNode(contrastFile);

  const productScene = {
    sceneId,
    role: 'PRODUCT',
    status: 'READY',
    sourceImage: product.source,
    canvas: { width, height, colorSpace: 'sRGB', format: 'PNG_RGBA' },
    registration: { mode: 'PIXEL_LOCKED', x: 0, y: 0, scale: 1, rotationDeg: 0 },
    assets: {
      background: await assetNode(backgroundFile, { role: 'Opaque canonical photographic backplate' }),
      base: await assetNode(baseFile, { role: 'Transparent fixed-overlay slot; seams remain in background' }),
    },
    zoneSet: sceneId,
    compositingOrder: ['background', 'base', ...Object.keys(product.zones), ...(product.handleSources ? ['HANDLE'] : [])],
    note: 'Предметная visual-demo сцена; не является производственным допуском.',
  };
  const scenes = { [sceneId]: productScene };
  for (const interiorId of product.interiorScenes ?? []) scenes[interiorId] = fixedScenes[interiorId];
  const readyGroups = Object.values(optionGroups).filter((group) => group.status === 'READY').map((group) => group.id);
  const pendingGroups = Object.values(optionGroups).filter((group) => group.status.startsWith('PENDING')).map((group) => group.id);
  const sourceImages = [sourceNode(sourceFile)];
  if (idMapFile) sourceImages.push({ ...sourceNode(idMapFile), role: 'MATERIAL_ID_RGB' });
  for (const file of Object.values(product.handleSources ?? {})) sourceImages.push(sourceNode(path.join(sourceDir, file)));

  const node = {
    productId,
    familyId: product.familyId,
    revisionId: product.revisionId ?? null,
    sides: product.sides,
    canonicalSkus: product.canonicalSkus,
    name: product.name,
    category: product.category,
    description: product.description,
    thumbnail,
    dimensions: product.dimensions,
    status: product.status,
    availability: {
      catalog: true,
      configurator: { enabled: true, mode: 'VISUAL_DEMO', readyGroups, pendingGroups },
      order: { enabled: false, reason: 'NOT_PRODUCTION_APPROVED' },
      scenes: Object.fromEntries(Object.entries(scenes).map(([id, scene]) => [id, { available: true, status: scene.status, note: scene.note }])),
    },
    sourceImages,
    scenes,
    optionGroups,
    defaults,
    presets,
    blockers: product.blockers,
    rejectedSources: product.rejectedSources,
    qa,
    handleExtraction,
  };
  for (const key of Object.keys(node)) if (node[key] === undefined || node[key] === null) delete node[key];
  fs.writeFileSync(path.join(productDir, 'manifest.json'), `${JSON.stringify({ schemaVersion: VERSION, assetBase: '../../../', ...node }, null, 2)}\n`, 'utf8');
  return node;
}

async function buildFixedProduct(productId, product, fixedScenes) {
  const sceneId = 'SCN-PRODUCT-01';
  const productDir = path.join(outDir, 'products', productId);
  const sceneDir = path.join(productDir, sceneId);
  const sourceFile = path.join(sourceDir, product.source);
  const thumbnail = await buildThumbnail(sourceFile, path.join(productDir, 'thumbnail.png'));
  const target = path.join(sceneDir, 'background.png');
  await copyAsRgba(sourceFile, target);
  const metadata = await sharp(target).metadata();
  const productScene = {
    sceneId,
    role: 'PRODUCT',
    status: 'FIXED',
    sourceImage: product.source,
    canvas: { width: metadata.width, height: metadata.height, colorSpace: 'sRGB', format: 'PNG_RGBA' },
    registration: { mode: 'PIXEL_LOCKED', x: 0, y: 0, scale: 1, rotationDeg: 0 },
    assets: { background: await assetNode(target, { role: 'Fixed canonical photographic beauty' }) },
    zoneSet: null,
    compositingOrder: ['background'],
    note: 'Только fixed beauty: маски тонкой рамы не прошли проверку.',
  };
  const scenes = { [sceneId]: productScene };
  for (const interiorId of product.interiorScenes ?? []) scenes[interiorId] = fixedScenes[interiorId];
  const sourceImages = [sourceNode(sourceFile)];
  const fixedHandleScenes = {};
  for (const [geometry, variantName] of Object.entries(product.handleSources ?? {})) {
    const variantSceneId = `SCN-PRODUCT-${geometry}`;
    const variantSource = path.join(sourceDir, variantName);
    const variantTarget = path.join(productDir, variantSceneId, 'background.png');
    await copyAsRgba(variantSource, variantTarget);
    const variantMetadata = await sharp(variantTarget).metadata();
    scenes[variantSceneId] = {
      sceneId: variantSceneId,
      role: 'PRODUCT',
      status: 'FIXED',
      sourceImage: variantName,
      handleGeometry: geometry,
      canvas: { width: variantMetadata.width, height: variantMetadata.height, colorSpace: 'sRGB', format: 'PNG_RGBA' },
      registration: { mode: 'PIXEL_LOCKED', x: 0, y: 0, scale: 1, rotationDeg: 0 },
      assets: { background: await assetNode(variantTarget, { role: `Fixed canonical ${geometry} handle beauty` }) },
      zoneSet: null,
      compositingOrder: ['background'],
      note: `Точная фотографическая геометрия ${geometry}; смена отделки ручки не публикуется без чистого mask/shadow pass.`,
    };
    fixedHandleScenes[geometry] = variantSceneId;
    sourceImages.push(sourceNode(variantSource));
  }
  const optionGroups = Object.fromEntries([
    ...Object.entries(product.pendingGroups ?? {}),
    ...Object.entries(product.fixedGroups ?? {}),
  ].map(([id, node]) => [id, { id, ...node }]));
  if (product.handleSources) {
    optionGroups.HANDLE = {
      id: 'HANDLE',
      status: 'FIXED',
      note: 'H0/HR/HB доступны как три точных fixed beauty scene; HFxx-композитинг не прошёл halo QA и не публикуется.',
      geometries: {
        H0: { label: 'Без накладной ручки', sceneId },
        HR: { label: 'Круглая split-pair', sceneId: fixedHandleScenes.HR },
        HB: { label: 'Ручка-скоба', sceneId: fixedHandleScenes.HB },
      },
    };
  }
  for (const [interiorSceneId, interiorScene] of Object.entries(scenes)) {
    for (const [groupId, group] of Object.entries(interiorScene.optionGroups ?? {})) {
      if (group.status === 'READY') optionGroups[groupId] = { ...group, scope: 'SCENE', sceneId: interiorSceneId };
    }
  }
  const pendingGroups = Object.values(optionGroups).filter((group) => group.status.startsWith('PENDING')).map((group) => group.id);
  const interiorReadyGroups = [...new Set(Object.values(scenes)
    .flatMap((scene) => Object.values(scene.optionGroups ?? {}))
    .filter((group) => group.status === 'READY')
    .map((group) => group.id))];
  const node = {
    productId,
    familyId: product.familyId,
    name: product.name,
    category: product.category,
    description: product.description,
    thumbnail,
    dimensions: product.dimensions,
    status: product.status,
    availability: {
      catalog: true,
      configurator: {
        enabled: interiorReadyGroups.length > 0,
        mode: interiorReadyGroups.length > 0 ? 'INTERIOR_PARTIAL' : 'FIXED_BEAUTY',
        readyGroups: interiorReadyGroups,
        pendingGroups,
      },
      order: { enabled: false, reason: 'NOT_PRODUCTION_APPROVED' },
      scenes: Object.fromEntries(Object.entries(scenes).map(([id, scene]) => [id, { available: true, status: scene.status, note: scene.note }])),
    },
    sourceImages,
    scenes,
    optionGroups,
    defaults: {
      ...(optionGroups.GLASS ? { glass: 'G01' } : {}),
      ...(product.handleSources ? { handleGeometry: 'H0' } : {}),
    },
    presets: [],
    blockers: product.blockers,
  };
  fs.mkdirSync(productDir, { recursive: true });
  fs.writeFileSync(path.join(productDir, 'manifest.json'), `${JSON.stringify({ schemaVersion: VERSION, assetBase: '../../../', ...node }, null, 2)}\n`, 'utf8');
  return node;
}

async function buildInteriorHandleGroup(sceneId, scene, source, width, height, sceneDir, masks, overlayLayers) {
  assert(scene.handleSources?.H0 && scene.handleSources?.HB, `${sceneId}: H0 and HB registered handle sources are required`);
  assert(Array.isArray(scene.handleRois) && scene.handleRois.length > 0, `${sceneId}: handle ROIs are required`);
  const h0File = path.resolve(projectRoot, scene.handleSources.H0);
  const hbFile = path.resolve(projectRoot, scene.handleSources.HB);
  assert(fs.existsSync(h0File), `${sceneId}: missing H0 source ${h0File}`);
  assert(fs.existsSync(hbFile), `${sceneId}: missing HB source ${hbFile}`);
  const h0Loaded = await readRgba(h0File);
  const hbLoaded = await readRgba(hbFile);
  assert(h0Loaded.width === width && h0Loaded.height === height, `${sceneId}/H0 canvas mismatch`);
  assert(hbLoaded.width === width && hbLoaded.height === height, `${sceneId}/HB canvas mismatch`);
  const h0 = h0Loaded.data;
  const hb = hbLoaded.data;

  // The canonical backplate contains HR handles. H0 is a registered cleanup
  // source. The connected difference is retained as audit evidence, while the
  // actual correction is constrained to approved feathered facade ellipses.
  const cleanupRaw = connectedHandleMask(diffMagnitude(h0, source), width, height, scene.handleRois);
  let cleanupMask = scene.handleCleanupShapes?.length
    ? unionMasks(scene.handleCleanupShapes.map((shape) => rasterShape(shape, width, height)), width * height)
    : cleanupRaw.mask;
  cleanupMask = await featherMask(cleanupMask, width, height, scene.handleCleanupFeather ?? 0);
  cleanupMask = restrictMaskToRois(cleanupMask, width, height, scene.handleRois);
  // Keep the correction out of independently controlled stone/upholstery pixels.
  // METAL is intentionally not subtracted here because the HR handle itself is
  // classified as metal and must be replaced by the BODY finish for H0.
  if (masks.STONE) cleanupMask = subtractMask(cleanupMask, masks.STONE);
  if (masks.UPHOLSTERY) cleanupMask = subtractMask(cleanupMask, masks.UPHOLSTERY);
  const cleanupCoverage = maskCoverage(cleanupMask);
  assert(cleanupCoverage > 250, `${sceneId}/H0 cleanup coverage is suspiciously small: ${cleanupCoverage}`);
  const cleanupLayer = sourceMaskedLayer(h0, cleanupMask, width, height);
  const materialSource = Buffer.from(source);
  for (let i = 0; i < cleanupMask.length; i += 1) {
    if (!cleanupMask[i]) continue;
    const p = i * 4;
    const alpha = cleanupMask[i] / 255;
    materialSource[p] = Math.round(h0[p] * alpha + source[p] * (1 - alpha));
    materialSource[p + 1] = Math.round(h0[p + 1] * alpha + source[p + 1] * (1 - alpha));
    materialSource[p + 2] = Math.round(h0[p + 2] * alpha + source[p + 2] * (1 - alpha));
  }
  const h0MaskFile = path.join(sceneDir, 'masks', 'HANDLE_H0_CLEANUP.png');
  const h0CleanupFile = path.join(sceneDir, 'qa', 'H0_cleanup_layer.png');
  await writeMask(h0MaskFile, cleanupMask, width, height);
  await writeRgba(h0CleanupFile, cleanupLayer, width, height);

  // The material ID pass was generated from the HR beauty and therefore also
  // marks the handles as METAL. Remove their footprint so a metal finish cannot
  // reintroduce the old round geometry after H0/HB is selected.
  if (masks.METAL) masks.METAL = subtractMask(masks.METAL, dilateMask(cleanupMask, width, height, 2));
  // BODY must cover the former handle footprint. Its pixels come from the H0
  // cleanup source and are transformed with the currently selected body finish,
  // so H0 never leaves a walnut-coloured patch under white/olive/black enamel.
  if (masks.BODY) masks.BODY = unionMasks([masks.BODY, cleanupMask], width * height);

  const geometries = {
    H0: {
      label: 'No applied handle',
      extraction: {
        mode: scene.handleCleanupShapes?.length ? 'REGISTERED_APPROVED_FEATHERED_SHAPES' : 'REGISTERED_LOCAL_CLEANUP',
        threshold: cleanupRaw.threshold,
        rois: scene.handleRois,
        shapes: scene.handleCleanupShapes,
        feather: scene.handleCleanupFeather,
        componentSizes: cleanupRaw.componentSizes,
        outsideRoisChangedPixels: 0,
        cleanupMask: await assetNode(h0MaskFile, { coveragePixels: cleanupCoverage }),
        cleanupLayer: await assetNode(h0CleanupFile),
      },
      options: {
        HF00: {
          code: 'HF00',
          label: 'No applied handle',
          enabled: true,
          asset: null,
        },
      },
    },
  };
  const extraction = { H0: geometries.H0.extraction };
  const geometryMasks = [cleanupMask];
  for (const geometry of ['HR', 'HB']) {
    const variant = geometry === 'HR' ? source : hb;
    const geometryRois = scene.handleGeometryRois?.[geometry] ?? scene.handleRois;
    const raw = connectedHandleMask(diffMagnitude(variant, h0), width, height, geometryRois);
    const fullMask = restrictMaskToRois(raw.mask, width, height, geometryRois);
    const materialMask = await materialHandleMask(variant, fullMask, width, height);
    const shadowMask = geometry === 'HB'
      ? await handleShadowMask(variant, h0, fullMask, materialMask, width, height)
      : new Uint8Array(width * height);
    const coverage = maskCoverage(materialMask);
    assert(coverage > 180, `${sceneId}/${geometry} handle material coverage is suspiciously small: ${coverage}`);
    const fullMaskFile = path.join(sceneDir, 'masks', `HANDLE_${geometry}.png`);
    const materialMaskFile = path.join(sceneDir, 'masks', `HANDLE_${geometry}_MATERIAL.png`);
    const shadowMaskFile = path.join(sceneDir, 'masks', `HANDLE_${geometry}_SHADOW.png`);
    await writeMask(fullMaskFile, fullMask, width, height);
    await writeMask(materialMaskFile, materialMask, width, height);
    await writeMask(shadowMaskFile, shadowMask, width, height);
    geometryMasks.push(fullMask);
    const average = averageLuma(variant, materialMask);
    const options = {};
    for (const [metalCode, option] of Object.entries(METAL_OPTIONS)) {
      const finishCode = metalCode.replace('M', 'HF');
      const handleOnly = makeHandleLayer(variant, materialMask, shadowMask, option, average, width, height);
      const rgba = handleOnly;
      const target = path.join(sceneDir, 'zones', 'HANDLE', geometry, `${finishCode}.png`);
      await writeRgba(target, rgba, width, height);
      options[finishCode] = {
        code: finishCode,
        label: option.label,
        enabled: !option.disabled,
        disabled: Boolean(option.disabled),
        note: option.note,
        asset: await assetNode(target),
      };
      if (!options[finishCode].note) delete options[finishCode].note;
    }
    geometries[geometry] = {
      label: geometry === 'HR' ? 'Round split-pair' : 'Bridge pull',
      sourceImage: geometry === 'HR' ? scene.source : scene.handleSources.HB,
      extraction: {
        mode: 'REGISTERED_LOCAL_CONNECTED_DIFFERENCE',
        threshold: raw.threshold,
        rois: geometryRois,
        componentSizes: raw.componentSizes,
        outsideRoisChangedPixels: 0,
        fullMask: await assetNode(fullMaskFile),
        materialMask: await assetNode(materialMaskFile, { coveragePixels: coverage }),
        shadowMask: await assetNode(shadowMaskFile),
      },
      options,
    };
    extraction[geometry] = geometries[geometry].extraction;
  }
  const qaMask = unionMasks(geometryMasks, width * height);
  overlayLayers.push({
    input: colorOverlay(qaMask, QA_COLORS.HANDLE, 0.76, width, height),
    raw: { width, height, channels: 4 },
  });
  return {
    optionGroup: {
      id: 'HANDLE',
      status: 'READY',
      note: 'H0/HR/HB are pixel-registered and extracted only inside two approved bedside-facade ROIs.',
      geometries,
    },
    extraction,
    sources: [
      { reference: scene.handleSources.H0, ...sourceNode(h0File), role: 'REGISTERED_HANDLE_CLEANUP_H0' },
      { reference: scene.handleSources.HB, ...sourceNode(hbFile), role: 'REGISTERED_HANDLE_GEOMETRY_HB' },
    ],
    materialSource,
  };
}

async function buildInteriorScenes() {
  const nodes = {};
  for (const [sceneId, scene] of Object.entries(INTERIOR_SCENES)) {
    const sourceFile = path.join(sourceDir, scene.source);
    const sceneDir = path.join(outDir, 'scenes', sceneId);
    const backgroundFile = path.join(sceneDir, 'background.png');
    await copyAsRgba(sourceFile, backgroundFile);
    const metadata = await sharp(backgroundFile).metadata();
    const node = {
      sceneId,
      role: scene.role,
      status: scene.status,
      sourceImage: scene.source,
      products: scene.products,
      canvas: { width: metadata.width, height: metadata.height, colorSpace: 'sRGB', format: 'PNG_RGBA' },
      registration: { mode: 'PIXEL_LOCKED', x: 0, y: 0, scale: 1, rotationDeg: 0 },
      assets: { background: await assetNode(backgroundFile, { role: scene.zones ? 'Registered layered interior backplate' : 'Fixed registered interior beauty' }) },
      zoneSet: scene.zones ? sceneId : null,
      compositingOrder: scene.compositingOrder ?? (scene.zones ? ['background', 'base', ...Object.keys(scene.zones)] : ['background']),
      supportedHandleGeometry: scene.supportedHandleGeometry,
      note: scene.note,
    };
    for (const key of Object.keys(node)) if (node[key] === undefined) delete node[key];
    if (scene.zones) {
      const { data: source, width, height } = await readRgba(sourceFile);
      let idMap = null;
      let idMapFile = null;
      if (scene.idMap) {
        idMapFile = path.join(idMapDir, scene.idMap);
        assert(fs.existsSync(idMapFile), `Missing ID map for ${sceneId}: ${idMapFile}`);
        const loaded = await readRgba(idMapFile);
        assert(loaded.width === width && loaded.height === height, `${sceneId} ID-map canvas mismatch: ${loaded.width}x${loaded.height} vs ${width}x${height}`);
        idMap = loaded.data;
        node.materialIdSource = { ...sourceNode(idMapFile), role: 'MATERIAL_ID_RGB' };
      }
      const baseFile = path.join(sceneDir, 'base.png');
      await writeRgba(baseFile, Buffer.alloc(width * height * 4), width, height);
      node.assets.base = await assetNode(baseFile, { role: 'Transparent fixed-overlay slot' });
      const optionGroups = {};
      const masks = await buildZoneMasks(source, width, height, scene.zones, idMap);
      const overlayLayers = [];
      const handleBuild = scene.handleSources
        ? await buildInteriorHandleGroup(sceneId, scene, source, width, height, sceneDir, masks, overlayLayers)
        : null;
      const materialSource = handleBuild?.materialSource ?? source;
      const smoothSource = await sharp(materialSource, { raw: { width, height, channels: 4 } }).blur(4).raw().toBuffer();
      for (const [groupId, zone] of Object.entries(scene.zones)) {
        const mask = masks[groupId];
        const coverage = maskCoverage(mask);
        assert(coverage > 250, `${sceneId}/${groupId} mask coverage is suspiciously small: ${coverage}`);
        const maskFile = path.join(sceneDir, 'masks', `${groupId}.png`);
        await writeMask(maskFile, mask, width, height);
        overlayLayers.push({
          input: colorOverlay(mask, QA_COLORS[groupId], 0.58, width, height),
          raw: { width, height, channels: 4 },
        });
        const library = LIBRARIES[zone.library];
        const average = averageLuma(materialSource, mask);
        const options = {};
        for (const [code, option] of Object.entries(library)) {
          const rgba = makeLayer(materialSource, mask, option, average, width, height, smoothSource);
          const target = path.join(sceneDir, 'zones', groupId, `${code}.png`);
          await writeRgba(target, rgba, width, height);
          options[code] = {
            code,
            label: option.label,
            enabled: !option.disabled,
            disabled: Boolean(option.disabled),
            note: option.note,
            thicknessMm: option.thicknessMm,
            approval: option.approval,
            asset: await assetNode(target),
          };
          for (const key of Object.keys(options[code])) if (options[code][key] === undefined) delete options[code][key];
        }
        optionGroups[groupId] = {
          id: groupId,
          status: 'READY',
          note: 'Детерминированная visual-demo замена в dedicated interior camera.',
          library: zone.library,
          mask: await assetNode(maskFile, { coveragePixels: coverage }),
          options,
        };
      }
      if (handleBuild) {
        optionGroups.HANDLE = handleBuild.optionGroup;
        node.handleExtraction = handleBuild.extraction;
        node.handleSourceImages = handleBuild.sources;
        node.supportedHandleGeometry = ['H0', 'HR', 'HB'];
        if (!node.compositingOrder.includes('HANDLE')) node.compositingOrder.push('HANDLE');
      }
      assertMaskSeparation(sceneId, masks);
      const defaults = optionGroupDefaults(Object.keys(scene.zones), Boolean(handleBuild));
      const presets = productPresets(Object.keys(scene.zones), Boolean(handleBuild));
      const overlayFile = path.join(sceneDir, 'qa', 'masks_overlay.png');
      fs.mkdirSync(path.dirname(overlayFile), { recursive: true });
      await sharp(backgroundFile).composite(overlayLayers).png({ compressionLevel: 9 }).toFile(overlayFile);
      const qa = { masksOverlay: await assetNode(overlayFile) };
      for (const preset of presets) {
        const target = path.join(sceneDir, 'qa', `${preset.id}.png`);
        fs.writeFileSync(target, await composeProduct(sceneDir, scene, preset, optionGroups));
        qa[preset.id] = await assetNode(target);
      }
      const contrast = contrastPreset(Object.keys(scene.zones), Boolean(handleBuild));
      const contrastFile = path.join(sceneDir, 'qa', `${contrast.id}.png`);
      fs.writeFileSync(contrastFile, await composeProduct(sceneDir, scene, contrast, optionGroups));
      qa[contrast.id] = await assetNode(contrastFile);
      node.optionGroups = optionGroups;
      // Frontend contract: READY scenes resolve material assets via scene.zones.
      node.zones = optionGroups;
      node.defaults = defaults;
      node.presets = presets;
      node.qa = qa;
    }
    nodes[sceneId] = node;
  }
  return nodes;
}

async function externalProduct(productId, product, fixedScenes) {
  const scenes = {
    'SCN-PRODUCT-01': {
      sceneId: 'SCN-PRODUCT-01',
      role: 'PRODUCT',
      status: 'READY',
      manifestReference: product.manifestReference,
      note: 'Полная product scene находится в совместимом sideboard R1 manifest.',
    },
  };
  for (const interiorId of product.interiorScenes ?? []) scenes[interiorId] = fixedScenes[interiorId];
  const thumbnail = await buildThumbnail(path.join(sourceDir, product.sources[0]), path.join(outDir, 'products', productId, 'thumbnail.png'));
  return {
    productId,
    familyId: product.familyId,
    revisionId: product.revisionId,
    name: product.name,
    category: product.category,
    description: product.description,
    thumbnail,
    dimensions: product.dimensions,
    status: product.status,
    manifestReference: product.manifestReference,
    availability: {
      catalog: true,
      configurator: { enabled: true, mode: 'VISUAL_DEMO_EXTERNAL', readyGroups: ['BODY', 'METAL', 'STONE', 'HANDLE'], pendingGroups: [] },
      order: { enabled: false, reason: 'NOT_PRODUCTION_APPROVED' },
      scenes: Object.fromEntries(Object.entries(scenes).map(([id, scene]) => [id, { available: true, status: scene.status, note: scene.note }])),
    },
    sourceImages: product.sources.map((file) => sourceNode(path.join(sourceDir, file))),
    scenes,
    optionGroups: {
      BODY: { id: 'BODY', status: 'READY', note: 'Загружается из manifestReference.' },
      METAL: { id: 'METAL', status: 'READY', note: 'Загружается из manifestReference.' },
      STONE: { id: 'STONE', status: 'READY', note: 'Загружается из manifestReference; физическая толщина 20 мм.' },
      HANDLE: { id: 'HANDLE', status: 'READY', note: 'H0/HR/HB загружаются из manifestReference.' },
    },
    defaults: { body: 'B01', metal: 'M06', stone: 'S02', handleGeometry: 'HR', handleFinish: 'HF06' },
    presets: [],
    blockers: product.blockers,
  };
}

async function buildCatalogContactSheet(products) {
  const tileWidth = 512;
  const tileHeight = 341;
  const composites = [];
  for (let index = 0; index < CATALOG_ORDER.length; index += 1) {
    const productId = CATALOG_ORDER[index];
    const product = products[productId];
    let source;
    if (productId === 'AUR-SID-01-R1') source = path.join(sourceDir, '01_sideboard.png');
    else source = path.join(outDir, product.scenes['SCN-PRODUCT-01'].assets.background.src);
    const labelSvg = Buffer.from(`<svg width="${tileWidth}" height="${tileHeight}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="294" width="512" height="47" fill="#111" fill-opacity="0.84"/><text x="18" y="324" font-family="Arial, sans-serif" font-size="19" fill="#fff">${productId}</text></svg>`);
    const tile = await sharp(source)
      .resize(tileWidth, tileHeight, { fit: 'contain', background: '#c9c2ba' })
      .composite([{ input: labelSvg }])
      .png()
      .toBuffer();
    composites.push({ input: tile, left: (index % 3) * tileWidth, top: Math.floor(index / 3) * tileHeight });
  }
  const target = path.join(outDir, 'qa', 'catalog_contact_sheet.png');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await sharp({ create: { width: 1536, height: 1023, channels: 4, background: '#171513' } })
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toFile(target);
  return assetNode(target);
}

async function buildQaContactSheet(products, qaKey, filename, fallbackToSource = true) {
  const tileWidth = 512;
  const tileHeight = 341;
  const composites = [];
  for (let index = 0; index < CATALOG_ORDER.length; index += 1) {
    const productId = CATALOG_ORDER[index];
    const product = products[productId];
    let source = product.qa?.[qaKey]?.src ? path.join(outDir, product.qa[qaKey].src) : null;
    if (!source && fallbackToSource) {
      source = productId === 'AUR-SID-01-R1'
        ? path.join(sourceDir, '01_sideboard.png')
        : path.join(outDir, product.scenes['SCN-PRODUCT-01'].assets.background.src);
    }
    assert(source && fs.existsSync(source), `Missing ${qaKey} QA source for ${productId}`);
    const labelSvg = Buffer.from(`<svg width="${tileWidth}" height="${tileHeight}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="294" width="512" height="47" fill="#111" fill-opacity="0.84"/><text x="18" y="324" font-family="Arial, sans-serif" font-size="19" fill="#fff">${productId} · ${qaKey}</text></svg>`);
    const tile = await sharp(source)
      .resize(tileWidth, tileHeight, { fit: 'contain', background: '#c9c2ba' })
      .composite([{ input: labelSvg }])
      .png()
      .toBuffer();
    composites.push({ input: tile, left: (index % 3) * tileWidth, top: Math.floor(index / 3) * tileHeight });
  }
  const target = path.join(outDir, 'qa', filename);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await sharp({ create: { width: 1536, height: 1023, channels: 4, background: '#171513' } })
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toFile(target);
  return assetNode(target);
}

async function buildInteriorQaContactSheet(scenes, qaKey, filename) {
  const ids = Object.keys(INTERIOR_SCENES);
  const tileWidth = 512;
  const tileHeight = 341;
  const composites = [];
  for (let index = 0; index < ids.length; index += 1) {
    const sceneId = ids[index];
    const scene = scenes[sceneId];
    const source = scene.qa?.[qaKey]?.src
      ? path.join(outDir, scene.qa[qaKey].src)
      : path.join(outDir, scene.assets.background.src);
    assert(fs.existsSync(source), `Missing ${qaKey} QA source for ${sceneId}`);
    const labelSvg = Buffer.from(`<svg width="${tileWidth}" height="${tileHeight}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="294" width="512" height="47" fill="#111" fill-opacity="0.84"/><text x="18" y="324" font-family="Arial, sans-serif" font-size="17" fill="#fff">${sceneId} · ${qaKey}</text></svg>`);
    const tile = await sharp(source)
      .resize(tileWidth, tileHeight, { fit: 'contain', background: '#c9c2ba' })
      .composite([{ input: labelSvg }])
      .png()
      .toBuffer();
    composites.push({ input: tile, left: (index % 3) * tileWidth, top: Math.floor(index / 3) * tileHeight });
  }
  const target = path.join(outDir, 'qa', filename);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await sharp({ create: { width: 1536, height: 1023, channels: 4, background: '#171513' } })
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toFile(target);
  return assetNode(target);
}

async function main() {
  safeResetOutput();
  const collectionScenes = await buildInteriorScenes();
  const productNodes = {};
  for (const productId of CATALOG_ORDER) {
    const product = PRODUCTS[productId];
    if (product.manifestReference) productNodes[productId] = await externalProduct(productId, product, collectionScenes);
    else if (product.fixedOnly) productNodes[productId] = await buildFixedProduct(productId, product, collectionScenes);
    else productNodes[productId] = await buildReadyProduct(productId, product, collectionScenes);
  }
  const contactSheet = await buildCatalogContactSheet(productNodes);
  const contrastContactSheet = await buildQaContactSheet(productNodes, 'QA_CONTRAST', 'contrast_contact_sheet.png');
  const masksContactSheet = await buildQaContactSheet(productNodes, 'masksOverlay', 'masks_contact_sheet.png');
  const interiorContrastContactSheet = await buildInteriorQaContactSheet(collectionScenes, 'QA_CONTRAST', 'interior_contrast_contact_sheet.png');
  const interiorMasksContactSheet = await buildInteriorQaContactSheet(collectionScenes, 'masksOverlay', 'interior_masks_contact_sheet.png');
  const manifest = {
    schemaVersion: VERSION,
    generatorVersion: VERSION,
    collectionId: 'FUR-AUR-COL01',
    collectionName: 'AURBRUNE · Quiet Monumentality',
    status: 'VISUAL_DEMO_NOT_FOR_ORDER',
    description: 'Детерминированный каталог первой коллекции: предметные material layers, подтверждённые ручки и фиксированные интерьерные beauty scenes.',
    catalogOrder: CATALOG_ORDER,
    materialLibraries: {
      BODY: BODY_OPTIONS,
      METAL: METAL_OPTIONS,
      STONE: STONE_OPTIONS,
      UPHOLSTERY: UPHOLSTERY_OPTIONS,
      GLASS: { G01: { code: 'G01', label: 'Стекло исходное', mode: 'fixed' } },
    },
    pendingContract: {
      statuses: ['READY', 'FIXED', 'N_A', 'PENDING_SOURCE_RENDER', 'PENDING_MASK_REVIEW'],
      ui: {
        READY: { interactive: true, badge: null },
        FIXED: { interactive: false, badge: 'Фиксировано' },
        N_A: { interactive: false, badge: 'Не применяется' },
        PENDING_SOURCE_RENDER: { interactive: false, badge: 'Нужен исходный рендер' },
        PENDING_MASK_REVIEW: { interactive: false, badge: 'Нужна проверка маски' },
      },
      rule: 'PENDING groups never expose an enabled generated asset. New geometry is never inferred from a beauty image.',
    },
    collectionScenes,
    products: productNodes,
    qa: { catalogContactSheet: contactSheet, contrastContactSheet, masksContactSheet, interiorContrastContactSheet, interiorMasksContactSheet },
    deterministicBuild: {
      aiGeneratedVariants: false,
      randomSeed: null,
      sourcePolicy: 'PIXEL_REGISTERED_BEAUTY_PLUS_REVIEWED_RGB_MATERIAL_ID',
      materialIdAssistance: 'AI_DRAFT_VISUALLY_REVIEWED',
      note: 'Photographic variants are deterministic transforms of canonical PNG sources. AI-assisted RGB material-ID maps are used only as reviewed masks, never as visible pixels.',
    },
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  process.stdout.write([
    `Built ${CATALOG_ORDER.length} catalog products in ${outDir}`,
    `Ready layered products: ${Object.values(productNodes).filter((p) => p.status === 'LAYER_DEMO_READY').length}`,
    `External layered products: ${Object.values(productNodes).filter((p) => p.status === 'EXTERNAL_LAYER_DEMO_READY').length}`,
    `Partial/fixed products: ${Object.values(productNodes).filter((p) => p.status === 'LAYER_DEMO_PARTIAL').length}`,
    `Interior scenes: ${Object.keys(collectionScenes).length}`,
    'AI variants: false',
  ].join('\n') + '\n');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
