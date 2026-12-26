import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const manifest = JSON.parse(readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const composer = JSON.parse(readFileSync(new URL('../composer.json', import.meta.url), 'utf8'));
const license = readFileSync(new URL('../LICENSE', import.meta.url), 'utf8');

// First path segments of the core screens in Pterodactyl Panel v2.0.0
// (resources/scripts/router/routeTree.ts at tag v2.0.0). Extension screens are mounted
// under /panel (admin), /account and /server/<id>; a first segment matching one of these
// is rejected with: screen "<path>" collides with core in <area>.
const RESERVED_CORE_SEGMENTS = {
    account: ['activity', 'api', 'ssh'],
    server: ['activity', 'backups', 'databases', 'files', 'network', 'schedules', 'settings', 'startup', 'users'],
    admin: [
        'activity',
        'api',
        'databases',
        'eggs',
        'extensions',
        'locations',
        'mounts',
        'nodes',
        'servers',
        'settings',
        'tags',
        'themes',
        'users',
    ],
};

// Paths under /api/admin/extensions/<id>/ that the panel reserves for itself.
const RESERVED_ADMIN_API_SEGMENTS = ['settings', 'icon', 'enable', 'disable', 'forms'];

const SCREEN_PATH_PATTERN = /^[a-z][a-z0-9-]*(?:\/(?:[a-z][a-z0-9-]*|\$[a-zA-Z][a-zA-Z0-9_]*))*$/;

test('extension.json and package.json versions match at 1.1.0', () => {
    assert.equal(manifest.version, '1.1.0');
    assert.equal(pkg.version, manifest.version);
});

test('admin screen path /panel/pterodactyl-ja does not collide with Panel v2.0.0 core screens', () => {
    assert.ok(Array.isArray(manifest.ui.screens) && manifest.ui.screens.length === 1);

    const ids = new Set();
    for (const screen of manifest.ui.screens) {
        assert.ok(!ids.has(screen.id), `duplicate screen id "${screen.id}"`);
        ids.add(screen.id);

        assert.match(screen.path, SCREEN_PATH_PATTERN, `invalid screen path "${screen.path}"`);

        const first = screen.path.replace(/\/+$/, '').split('/')[0];
        assert.ok(
            !RESERVED_CORE_SEGMENTS[screen.area].includes(first),
            `screen "${screen.path}" collides with core in ${screen.area}`,
        );
    }

    assert.deepEqual(
        manifest.ui.screens.map((screen) => `${screen.area}:${screen.path}`),
        ['admin:pterodactyl-ja'],
    );
    assert.equal(manifest.ui.screens[0].id, 'pterodactyl-ja-updater');
    assert.equal(manifest.ui.screens[0].nav.label, '日本語化アップデート');
});

test('existing translation views (guest-detect.js / guest-layer.js) stay declared', () => {
    assert.deepEqual(manifest.ui.views, ['layout.app', 'layout.auth']);
    assert.equal(manifest.ui.entry, 'dist/client.js');
    assert.equal(manifest.ui.mode, 'native');
    assert.ok(existsSync(new URL('../src/client/guest-detect.js', import.meta.url)));
    assert.ok(existsSync(new URL('../src/client/guest-layer.js', import.meta.url)));
    assert.ok(existsSync(new URL('../src/client/translation-layer.tsx', import.meta.url)));
});

test('provider and autoload are declared for the PterodactylJa namespace', () => {
    assert.equal(manifest.provider, 'YuushiLabs\\PterodactylJa\\PterodactylJaServiceProvider');
    assert.equal(manifest.autoload['YuushiLabs\\PterodactylJa\\'], 'src/');
    assert.equal(composer.autoload['psr-4']['YuushiLabs\\PterodactylJa\\'], 'src/');
    assert.equal(manifest.requires.php, '^8.3');
    assert.ok(existsSync(new URL('../src/PterodactylJaServiceProvider.php', import.meta.url)));
});

test('admin API routes avoid the paths reserved by the panel', () => {
    const routes = readFileSync(new URL('../routes/admin.php', import.meta.url), 'utf8');
    const paths = [...routes.matchAll(/Route::(?:get|post|put|patch|delete)\('([^']+)'/g)].map((match) => match[1]);

    assert.ok(paths.length >= 3, 'expected status/check/update routes');
    for (const path of paths) {
        const first = path.replace(/^\//, '').split('/')[0];
        assert.ok(!RESERVED_ADMIN_API_SEGMENTS.includes(first), `route ${path} uses a panel-reserved path`);
    }
    assert.deepEqual([...new Set(paths)].sort(), ['/check', '/status', '/update']);
});

test('license is the custom non-commercial license (no MIT left)', () => {
    assert.equal(pkg.license, 'SEE LICENSE IN LICENSE');
    assert.equal(composer.license, 'proprietary');
    assert.match(license, /^yuushi-labs Non-Commercial License \(Version 1\.0\)/);
    assert.match(license, /Copyright \(c\) 2026 yuushi-labs/);
    assert.match(license, /Japanese reference translation/);
    assert.match(license, /商用利用/);
    assert.match(license, /自作発言/);
    assert.ok(!/MIT License/.test(license));
    assert.ok(!/"license"\s*:\s*"MIT"/.test(JSON.stringify(pkg)));
    assert.ok(!/"license"\s*:\s*"MIT"/.test(JSON.stringify(composer)));
});
