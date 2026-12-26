import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const srcDir = fileURLToPath(new URL('../src', import.meta.url));
const providerFile = fileURLToPath(new URL('../src/PterodactylJaServiceProvider.php', import.meta.url));

function phpFiles(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) return phpFiles(full);
        return entry.name.endsWith('.php') ? [full] : [];
    });
}

// The text of the chained call right before each ->withoutOverlapping( (back to the
// previous ';'). Laravel's Event::withoutOverlapping() throws
// "A scheduled event name is required to prevent overlapping. Use the 'name' method
// before 'withoutOverlapping'." unless the event was named first (v1.1.0 bug).
function chainsBeforeWithoutOverlapping(source) {
    const chains = [];
    let from = 0;
    for (;;) {
        const position = source.indexOf('->withoutOverlapping(', from);
        if (position === -1) return chains;
        const semicolon = source.lastIndexOf(';', position);
        chains.push(source.slice(semicolon + 1, position));
        from = position + 1;
    }
}

const NAME_CALL = /->name\(\s*(['"])[^'"]+\1\s*\)/;
const AUTO_UPDATE_NAME = /->name\(\s*(['"])pterodactyl-ja:auto-update\1\s*\)/;

test('every ->withoutOverlapping() schedule is named first (regression: v1.1.0 scheduler crash)', () => {
    let calls = 0;
    for (const file of phpFiles(srcDir)) {
        const source = readFileSync(file, 'utf8');
        for (const chain of chainsBeforeWithoutOverlapping(source)) {
            calls++;
            assert.match(chain, NAME_CALL, `${file}: ->name('...') must be called before ->withoutOverlapping()`);
        }
    }
    assert.ok(calls >= 1, 'expected at least one ->withoutOverlapping() schedule');
});

test('daily auto-update schedule is named pterodactyl-ja:auto-update before withoutOverlapping', () => {
    const chains = chainsBeforeWithoutOverlapping(readFileSync(providerFile, 'utf8'));
    assert.ok(chains.length >= 1, 'expected a schedule with ->withoutOverlapping() in PterodactylJaServiceProvider.php');
    assert.ok(chains.some((chain) => AUTO_UPDATE_NAME.test(chain)), 'expected ->name(\'pterodactyl-ja:auto-update\') before ->withoutOverlapping()');
});
