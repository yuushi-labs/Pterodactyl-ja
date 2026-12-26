#!/usr/bin/env node
/**
 * Builds a .pteroext archive for Pterodactyl Panel v2 without PHP.
 *
 * The layout mirrors `php artisan p:extension:pack` (PackCommand) exactly:
 *   - extension.json at the archive root (plus composer.json when present)
 *   - runtime directories (routes, database, resources, dist, vendor, manifest autoload dirs)
 *   - dotfiles, node_modules, tests/test/coverage, symbolic links and *.map are left out
 *     (pass --sourcemaps to include *.map files)
 * The archive is a ZIP file, which is what Panel's InstallExtension / ExtensionPackageLocator
 * extracts (.pteroext / .zip).
 *
 * Usage:
 *   node scripts/pack-pteroext.mjs [--out-dir <dir>] [--sourcemaps]
 *
 * Writes into the output directory (default: ./release):
 *   <id>.pteroext             — stable filename for /releases/latest/download/<id>.pteroext
 *   <id>-v<version>.pteroext  — versioned copy for archived releases
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const RUNTIME_DIRS = ['routes', 'database', 'resources', 'dist', 'vendor'];
const ALWAYS_SKIP = new Set(['node_modules', 'tests', 'test', 'coverage']);
const ICON_FILE = /\.(?:png|jpe?g|webp)$/i;

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[i] = c >>> 0;
}

function crc32(buffer) {
    let crc = 0xffffffff;
    for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Minimal deterministic ZIP writer (deflate or store, UTF-8 names, fixed 1980-01-01 timestamp).
 * @param {{name: string, data: Buffer}[]} files
 * @returns {Buffer}
 */
function buildZip(files) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    const DOS_DATE = 0x0021; // 1980-01-01, keeps archives reproducible byte for byte
    const UTF8_FLAG = 0x0800;

    for (const { name, data } of files) {
        const nameBuffer = Buffer.from(name, 'utf8');
        const crc = crc32(data);
        const deflated = deflateRawSync(data, { level: 9 });
        const store = deflated.length >= data.length;
        const payload = store ? data : deflated;
        const method = store ? 0 : 8;

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(UTF8_FLAG, 6);
        local.writeUInt16LE(method, 8);
        local.writeUInt16LE(0, 10);
        local.writeUInt16LE(DOS_DATE, 12);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(payload.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(nameBuffer.length, 26);
        local.writeUInt16LE(0, 28);
        localParts.push(local, nameBuffer, payload);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(0x0314, 4); // made by: Unix, ZIP 2.0
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(UTF8_FLAG, 8);
        central.writeUInt16LE(method, 10);
        central.writeUInt16LE(0, 12);
        central.writeUInt16LE(DOS_DATE, 14);
        central.writeUInt32LE(crc, 16);
        central.writeUInt32LE(payload.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(nameBuffer.length, 28);
        central.writeUInt16LE(0, 30);
        central.writeUInt16LE(0, 32);
        central.writeUInt16LE(0, 34);
        central.writeUInt16LE(0, 36);
        central.writeUInt32LE((0o100644 << 16) >>> 0, 38);
        central.writeUInt32LE(offset, 42);
        centralParts.push(central, nameBuffer);

        offset += 30 + nameBuffer.length + payload.length;
    }

    const centralBuffer = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(centralBuffer.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...localParts, centralBuffer, eocd]);
}

function parseArgs(argv) {
    const options = { outDir: join(ROOT, 'release'), sourcemaps: false };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--sourcemaps') {
            options.sourcemaps = true;
        } else if (arg === '--out-dir') {
            const value = argv[++i];
            if (!value || value.startsWith('--')) throw new Error('--out-dir needs a directory path.');
            options.outDir = resolve(process.cwd(), value);
        } else if (arg.startsWith('--out-dir=')) {
            options.outDir = resolve(process.cwd(), arg.slice('--out-dir='.length));
        } else if (arg === '--help' || arg === '-h') {
            console.log('Usage: node scripts/pack-pteroext.mjs [--out-dir <dir>] [--sourcemaps]');
            process.exit(0);
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }
    return options;
}

function collectDirectory(directory, relativeBase, entries, sourcemaps) {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (entry.name.startsWith('.') || ALWAYS_SKIP.has(entry.name)) continue;
        if (entry.isSymbolicLink()) continue;
        const full = join(directory, entry.name);
        const relative = `${relativeBase}/${entry.name}`;
        const stats = statSync(full);
        if (stats.isDirectory()) {
            collectDirectory(full, relative, entries, sourcemaps);
        } else if (stats.isFile()) {
            if (entry.name.endsWith('.map') && !sourcemaps) continue;
            entries.set(relative, full);
        }
    }
}

function main() {
    const options = parseArgs(process.argv.slice(2));
    const manifestPath = join(ROOT, 'extension.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const id = manifest.id;
    const version = manifest.version;
    if (!id || !version) throw new Error('extension.json must define id and version.');

    const files = new Map();
    files.set('extension.json', manifestPath);
    const composerPath = join(ROOT, 'composer.json');
    if (existsSync(composerPath)) files.set('composer.json', composerPath);

    let manifestAutoload = manifest.autoload;
    if (!manifestAutoload && existsSync(join(ROOT, 'composer.json'))) {
        // Like p:extension:pack, fall back to composer.json's PSR-4 map when the manifest has none.
        try {
            manifestAutoload = JSON.parse(readFileSync(join(ROOT, 'composer.json'), 'utf8'))?.autoload?.['psr-4'] ?? {};
        } catch {
            manifestAutoload = {};
        }
    }
    const directories = [...RUNTIME_DIRS, ...Object.values(manifestAutoload ?? {})];
    for (const directory of directories) {
        const normalized = String(directory).replaceAll('\\', '/').replace(/^\.?\/+|\/+$/g, '');
        if (!normalized || normalized.split('/').includes('..')) continue;
        const full = join(ROOT, normalized);
        if (existsSync(full) && statSync(full).isDirectory()) collectDirectory(full, normalized, files, options.sourcemaps);
    }

    const icon = manifest.icon;
    if (typeof icon === 'string' && ICON_FILE.test(icon)) {
        const normalized = icon.replaceAll('\\', '/').replace(/^\.?\/+/, '');
        const iconPath = join(ROOT, normalized);
        if (!normalized.split('/').includes('..') && existsSync(iconPath) && statSync(iconPath).isFile()) {
            if (!files.has(normalized)) files.set(normalized, iconPath);
        }
    }

    const entry = manifest.ui?.entry ?? 'dist/client.js';
    if (manifest.ui && !files.has(entry)) {
        throw new Error(`Built entry "${entry}" is missing. Run "npm run build" first.`);
    }

    // Every chunk the entry imports by relative path must be inside the archive.
    if (files.has(entry)) {
        const source = readFileSync(files.get(entry), 'utf8');
        const references = new Set();
        for (const match of source.matchAll(/(?:from\s*|import\s*\(\s*)["']\.\/([^"']+)["']/g)) references.add(match[1]);
        for (const reference of references) {
            const resolved = `${entry.slice(0, entry.lastIndexOf('/') + 1)}${reference}`;
            if (reference.endsWith('.js') && !files.has(resolved)) {
                throw new Error(`Entry "${entry}" imports "${reference}", but it is not in the archive.`);
            }
        }
    }

    const archiveEntries = [...files.entries()]
        .map(([name, path]) => ({ name, data: readFileSync(path) }))
        .sort((a, b) => (a.name === 'extension.json' ? -1 : b.name === 'extension.json' ? 1 : a.name.localeCompare(b.name)));

    for (const { name, data } of archiveEntries) {
        if (name.startsWith('/') || name.split('/').includes('..')) throw new Error(`Refusing unsafe archive entry: ${name}`);
        if (name.endsWith('.map') && !options.sourcemaps) throw new Error(`Source map slipped into the archive: ${name}`);
        if (data.length === 0) throw new Error(`Archive entry is empty: ${name}`);
    }

    const archive = buildZip(archiveEntries);
    const sha256 = createHash('sha256').update(archive).digest('hex');

    mkdirSync(options.outDir, { recursive: true });
    const plainPath = join(options.outDir, `${id}.pteroext`);
    const versionedPath = join(options.outDir, `${id}-v${version}.pteroext`);
    writeFileSync(plainPath, archive);
    writeFileSync(versionedPath, archive);

    console.log(`Packaged ${id} v${version} (${archive.length} bytes, sha256 ${sha256})`);
    for (const { name, data } of archiveEntries) console.log(`  ${name} (${data.length} bytes)`);
    console.log(`Wrote ${plainPath}`);
    console.log(`Wrote ${versionedPath}`);
}

try {
    main();
} catch (error) {
    console.error(`pack-pteroext: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
}
