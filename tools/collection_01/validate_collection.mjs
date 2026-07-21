import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, '..', '..', '..', '..');
const sourceDir = path.join(projectRoot, 'designs', 'collection_01_quiet_monumentality');
const idMapDir = path.join(projectRoot, 'work', 'imagegen', 'material_id');
const outDir = path.resolve(here, '..', '..', 'public', 'collections', 'collection_01');
const manifestFile = path.join(outDir, 'manifest.json');
const expectedIds = [
  'AUR-SID-01-R1',
  'AUR-COF-01',
  'AUR-SHL-01',
  'AUR-CNS-01',
  'AUR-BED-01',
  'AUR-BST-01',
  'AUR-SDT-01-RF',
  'AUR-DIN-TBL-01',
  'AUR-DIN-CHR-01',
];
const allowedStatuses = new Set(['READY', 'FIXED', 'N_A', 'PENDING_SOURCE_RENDER', 'PENDING_MASK_REVIEW']);

const failures = [];
let checkedAssets = 0;
let checkedSources = 0;

function check(condition, message) {
  if (!condition) failures.push(message);
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    failures.push(`Cannot read JSON ${file}: ${error.message}`);
    return null;
  }
}

function values(record) {
  return record && typeof record === 'object' ? Object.values(record) : [];
}

function hasDefaultValue(groupId, group, value) {
  if (groupId === 'HANDLE') return Boolean(group.geometries?.[value]);
  return Boolean(group.options?.[value]);
}

function collectAssetNodes(node, logicalPath = '$', result = []) {
  if (!node || typeof node !== 'object') return result;
  if (!Array.isArray(node)
      && typeof node.src === 'string'
      && typeof node.sha256 === 'string'
      && Number.isInteger(node.width)
      && Number.isInteger(node.height)) {
    result.push({ node, logicalPath });
  }
  for (const [key, value] of Object.entries(node)) {
    if (value && typeof value === 'object') collectAssetNodes(value, `${logicalPath}.${key}`, result);
  }
  return result;
}

async function validateAsset(asset, logicalPath) {
  const normalized = asset.src.replaceAll('\\', '/');
  check(!normalized.includes('11_side_table.png'), `${logicalPath}: rejected source leaked into public assets`);
  check(!normalized.startsWith('/') && !normalized.includes('../'), `${logicalPath}: asset src must remain inside collection output (${asset.src})`);
  const file = path.resolve(outDir, normalized);
  check(file.startsWith(`${outDir}${path.sep}`), `${logicalPath}: asset escapes collection output (${asset.src})`);
  if (!fs.existsSync(file)) {
    failures.push(`${logicalPath}: missing asset ${asset.src}`);
    return;
  }
  const buffer = fs.readFileSync(file);
  check(sha256(buffer) === asset.sha256, `${logicalPath}: sha256 mismatch for ${asset.src}`);
  try {
    const metadata = await sharp(file).metadata();
    check(metadata.width === asset.width && metadata.height === asset.height,
      `${logicalPath}: declared ${asset.width}x${asset.height}, actual ${metadata.width}x${metadata.height}`);
    check(metadata.format === 'png', `${logicalPath}: expected PNG, got ${metadata.format}`);
    if (asset.role !== 'Catalog thumbnail') check(metadata.hasAlpha === true, `${logicalPath}: PNG must have alpha channel (${asset.src})`);
  } catch (error) {
    failures.push(`${logicalPath}: cannot inspect ${asset.src}: ${error.message}`);
  }
  checkedAssets += 1;
}

function validateDefaults(product) {
  const mapping = {
    body: 'BODY',
    metal: 'METAL',
    stone: 'STONE',
    upholstery: 'UPHOLSTERY',
    glass: 'GLASS',
    handleGeometry: 'HANDLE',
  };
  for (const [key, value] of Object.entries(product.defaults ?? {})) {
    const groupId = mapping[key];
    if (key === 'handleFinish') {
      check(Boolean(product.defaults?.handleGeometry), `${product.productId}: handleFinish has no handleGeometry default`);
      continue;
    }
    check(Boolean(groupId), `${product.productId}: unknown default key ${key}`);
    if (!groupId) continue;
    const group = product.optionGroups?.[groupId];
    check(Boolean(group), `${product.productId}: default ${key} points to missing ${groupId} group`);
    if (!group) continue;
    if (product.status !== 'EXTERNAL_LAYER_DEMO_READY') {
      check(hasDefaultValue(groupId, group, value), `${product.productId}: orphan default ${key}=${value}`);
    }
  }
}

function validatePendingGroups(product) {
  for (const [groupId, group] of Object.entries(product.optionGroups ?? {})) {
    check(group.id === groupId, `${product.productId}/${groupId}: group id mismatch`);
    check(allowedStatuses.has(group.status), `${product.productId}/${groupId}: invalid status ${group.status}`);
    if (group.status.startsWith('PENDING')) {
      for (const [code, option] of Object.entries(group.options ?? {})) {
        check(option.enabled !== true, `${product.productId}/${groupId}/${code}: pending option cannot be enabled`);
        check(!option.asset, `${product.productId}/${groupId}/${code}: pending option cannot expose asset`);
      }
      for (const [code, geometry] of Object.entries(group.geometries ?? {})) {
        check(geometry.enabled !== true, `${product.productId}/${groupId}/${code}: pending geometry cannot be enabled`);
        check(!geometry.asset, `${product.productId}/${groupId}/${code}: pending geometry cannot expose asset`);
      }
    }
  }
}

async function main() {
  check(fs.existsSync(manifestFile), `Missing collection manifest: ${manifestFile}`);
  if (failures.length) throw new Error('manifest missing');
  const manifest = readJson(manifestFile);
  if (!manifest) throw new Error('manifest unreadable');

  check(manifest.schemaVersion === '2.1.0', `Unexpected schemaVersion ${manifest.schemaVersion}`);
  check(manifest.deterministicBuild?.aiGeneratedVariants === false, 'AI variants must remain false');
  check(JSON.stringify(manifest.catalogOrder) === JSON.stringify(expectedIds), 'catalogOrder must contain the canonical 9 IDs in order');
  check(Object.keys(manifest.products ?? {}).length === expectedIds.length, 'products must contain exactly 9 canonical IDs');
  check(Object.keys(manifest.collectionScenes ?? {}).length === 7, 'collectionScenes must contain exactly 7 registered scenes');
  for (const scene of values(manifest.collectionScenes)) {
    check(scene.status === 'READY', `${scene.sceneId}: collection interior must be READY`);
    if (scene.sceneId === 'SCN-INTERIOR-SID-01') {
      check(scene.supportedHandleGeometry?.join(',') === 'H0,HR,HB', `${scene.sceneId}: H0/HR/HB support missing`);
      check(scene.compositingOrder?.includes('HANDLE'), `${scene.sceneId}: HANDLE missing from compositing order`);
    } else {
      check(scene.zoneSet === scene.sceneId, `${scene.sceneId}: layered interior must publish its zoneSet`);
      check(Boolean(scene.optionGroups), `${scene.sceneId}: layered interior must publish optionGroups`);
      check(scene.zones === scene.optionGroups || JSON.stringify(scene.zones) === JSON.stringify(scene.optionGroups), `${scene.sceneId}: scene.zones frontend alias is missing`);
      for (const [groupId, group] of Object.entries(scene.optionGroups ?? {})) {
        check(group.status === 'READY', `${scene.sceneId}/${groupId}: interior group must be READY`);
        if (groupId !== 'HANDLE') check(Boolean(group.mask?.src), `${scene.sceneId}/${groupId}: mask asset missing`);
      }
    }
  }
  const bedroomScene = manifest.collectionScenes?.['SCN-INTERIOR-BEDROOM-01'];
  const bedroomHandle = bedroomScene?.optionGroups?.HANDLE;
  check(bedroomScene?.supportedHandleGeometry?.join(',') === 'H0,HR,HB', 'SCN-INTERIOR-BEDROOM-01: H0/HR/HB support missing');
  check(bedroomScene?.compositingOrder?.at(-1) === 'HANDLE', 'SCN-INTERIOR-BEDROOM-01: HANDLE must composite last');
  check(bedroomScene?.defaults?.handleGeometry === 'HR', 'SCN-INTERIOR-BEDROOM-01: default handle geometry must be HR');
  check(bedroomScene?.defaults?.handleFinish === 'HF06', 'SCN-INTERIOR-BEDROOM-01: default handle finish must be HF06');
  check(bedroomHandle?.status === 'READY', 'SCN-INTERIOR-BEDROOM-01: HANDLE group must be READY');
  for (const geometry of ['H0', 'HR', 'HB']) {
    const geometryNode = bedroomHandle?.geometries?.[geometry];
    check(Boolean(geometryNode), `SCN-INTERIOR-BEDROOM-01: missing ${geometry}`);
    check(geometryNode?.extraction?.outsideRoisChangedPixels === 0, `SCN-INTERIOR-BEDROOM-01/${geometry}: extraction leaked outside approved ROIs`);
  }
  check(Boolean(bedroomHandle?.geometries?.H0?.extraction?.cleanupMask?.src), 'SCN-INTERIOR-BEDROOM-01/H0: cleanup mask missing');
  for (const geometry of ['HR', 'HB']) {
    for (const option of values(bedroomHandle?.geometries?.[geometry]?.options)) {
      check(Boolean(option.asset?.src), `SCN-INTERIOR-BEDROOM-01/${geometry}/${option.code}: handle layer missing`);
    }
  }

  const dynamic = [];
  for (const id of expectedIds) {
    const product = manifest.products?.[id];
    check(Boolean(product), `Missing product ${id}`);
    if (!product) continue;
    check(product.productId === id, `${id}: productId mismatch`);
    check(product.availability?.order?.enabled === false, `${id}: order must remain disabled`);
    check(product.availability?.order?.reason === 'NOT_PRODUCTION_APPROVED', `${id}: missing production approval guard`);
    validateDefaults(product);
    validatePendingGroups(product);

    const mainScene = product.scenes?.['SCN-PRODUCT-01'];
    check(Boolean(mainScene), `${id}: missing SCN-PRODUCT-01`);
    if (product.availability?.configurator?.enabled) dynamic.push(id);

    if (id === 'AUR-SID-01-R1') {
      check(product.status === 'EXTERNAL_LAYER_DEMO_READY', `${id}: external product status changed`);
      check(mainScene?.status === 'READY', `${id}: external product scene must be READY`);
      const reference = path.resolve(outDir, product.manifestReference ?? '');
      check(fs.existsSync(reference), `${id}: manifestReference does not resolve (${product.manifestReference})`);
      const external = fs.existsSync(reference) ? readJson(reference) : null;
      check(Boolean(external), `${id}: external manifest cannot be parsed`);
      check(external?.schemaVersion === '1.0.0', `${id}: unexpected sideboard manifest schema ${external?.schemaVersion}`);
    } else {
      check(product.status === 'LAYER_DEMO_READY', `${id}: non-sideboard must be layered-ready`);
      check(product.availability?.configurator?.enabled === true, `${id}: configurator must be enabled`);
      check(mainScene?.status === 'READY', `${id}: main scene must be READY`);
      check(mainScene?.zoneSet === 'SCN-PRODUCT-01', `${id}: main scene zoneSet mismatch`);
      check((product.presets ?? []).length >= 3, `${id}: layered product presets missing`);
      const readyGroups = values(product.optionGroups).filter((group) => group.status === 'READY');
      check(readyGroups.length >= 2, `${id}: expected at least two READY material groups`);
      for (const group of readyGroups) {
        if (group.id === 'HANDLE') continue;
        check(Boolean(group.mask?.src), `${id}/${group.id}: mask asset missing`);
        for (const option of values(group.options)) check(Boolean(option.asset?.src), `${id}/${group.id}/${option.code}: layer asset missing`);
      }
    }

    for (const source of product.sourceImages ?? []) {
      const file = source.role === 'MATERIAL_ID_RGB' ? path.join(idMapDir, source.file) : path.join(sourceDir, source.file);
      check(fs.existsSync(file), `${id}: missing canonical source ${source.file}`);
      if (fs.existsSync(file)) {
        check(sha256(fs.readFileSync(file)) === source.sha256, `${id}: source sha256 mismatch ${source.file}`);
        checkedSources += 1;
      }
    }
  }

  check(JSON.stringify(dynamic) === JSON.stringify(expectedIds), `All 9 products must be dynamic; found ${dynamic.join(', ')}`);

  const bedside = manifest.products?.['AUR-BST-01'];
  const handle = bedside?.optionGroups?.HANDLE;
  check(bedside?.defaults?.handleGeometry === 'HR', 'AUR-BST-01: interactive handle default must be HR');
  check(handle?.status === 'READY', 'AUR-BST-01: HANDLE must be READY');
  for (const geometry of ['H0', 'HR', 'HB']) {
    check(Boolean(handle?.geometries?.[geometry]), `AUR-BST-01: missing ${geometry} geometry`);
  }

  for (const option of values(manifest.materialLibraries?.STONE)) {
    check(option.thicknessMm === 20, `STONE/${option.code}: physical thickness must be 20 mm`);
  }

  const assets = collectAssetNodes(manifest);
  for (const asset of assets) await validateAsset(asset.node, asset.logicalPath);

  const productManifestFiles = expectedIds
    .filter((id) => id !== 'AUR-SID-01-R1')
    .map((id) => path.join(outDir, 'products', id, 'manifest.json'));
  for (const file of productManifestFiles) {
    check(fs.existsSync(file), `Missing product manifest: ${file}`);
    if (!fs.existsSync(file)) continue;
    const standalone = readJson(file);
    check(standalone?.productId && manifest.products[standalone.productId], `${file}: invalid standalone productId`);
    check(JSON.stringify({ ...standalone, schemaVersion: undefined, assetBase: undefined }) !== '', `${file}: parsed`);
  }

  if (failures.length) {
    console.error(`Collection validation FAILED (${failures.length}):`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
    return;
  }

  console.log('Collection validation PASSED');
  console.log(`Products: ${expectedIds.length} (1 external + 8 local layered)`);
  console.log(`Interior scenes: ${Object.keys(manifest.collectionScenes).length} (all READY)`);
  console.log(`Asset nodes verified: ${checkedAssets}`);
  console.log(`Canonical source hashes verified: ${checkedSources}`);
  console.log('Stone physical thickness: 20 mm');
  console.log('AI-generated variants: false');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
