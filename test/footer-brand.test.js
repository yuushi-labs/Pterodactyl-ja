import test from 'node:test';
import assert from 'node:assert/strict';
import {
    FOOTER_ATTRIBUTE,
    FOOTER_OWNER_ATTRIBUTE,
    FOOTER_OWNER_KEY,
    FOOTER_SELECTOR,
    createFooterBrand,
    detectServerYear,
    footerClassName,
    footerLabel,
    isPterodactylCopyrightText,
} from '../src/client/footer-brand.js';

function makeNode(tagName) {
    const node = {
        tagName: tagName.toUpperCase(),
        nodeType: 1,
        className: '',
        textContent: '',
        style: {},
        parentNode: null,
        children: [],
        attributes: new Map(),
        getAttribute(name) {
            return this.attributes.has(name) ? this.attributes.get(name) : null;
        },
        setAttribute(name, value) {
            this.attributes.set(name, String(value));
        },
        insertBefore(child, reference) {
            return insertBefore(this, child, reference);
        },
    };
    Object.defineProperty(node, 'nextSibling', {
        get() {
            const siblings = this.parentNode?.children ?? [];
            const index = siblings.indexOf(this);
            return index >= 0 ? siblings[index + 1] ?? null : null;
        },
    });
    Object.defineProperty(node, 'nextElementSibling', {
        get() {
            return this.nextSibling;
        },
    });
    return node;
}

function matchesSelector(node, selector) {
    if (selector === FOOTER_SELECTOR) return node.getAttribute(FOOTER_ATTRIBUTE) === '1';
    if (selector === 'p') return node.tagName === 'P';
    return false;
}

function appendChild(parent, child) {
    child.parentNode = parent;
    parent.children.push(child);
    child.children = child.children ?? [];
    return child;
}

function insertBefore(parent, child, reference) {
    child.parentNode = parent;
    const index = reference ? parent.children.indexOf(reference) : -1;
    if (index < 0) parent.children.push(child);
    else parent.children.splice(index, 0, child);
    return child;
}

function walk(node, visit) {
    for (const child of node.children ?? []) {
        visit(child);
        walk(child, visit);
    }
}

function makeRoot(children = []) {
    const root = makeNode('DIV');
    root.children = [];
    root.querySelectorAll = (selector) => {
        const found = [];
        walk(root, (node) => {
            if (matchesSelector(node, selector)) found.push(node);
        });
        return found;
    };
    for (const child of children) appendChild(root, child);
    return root;
}

function makeDocument(root, owner = undefined) {
    const doc = {
        querySelectorAll: (selector) => root.querySelectorAll(selector),
        querySelector: (selector) => root.querySelectorAll(selector)[0] ?? null,
        createElement: (tagName) => makeNode(tagName),
    };
    doc.defaultView = owner ?? {};
    root.ownerDocument = doc;
    return doc;
}

function makeCopyrightParagraph(text = '© 2015 - 2026 Pterodactyl Software', className = 'text-center text-muted-foreground text-xs mt-4') {
    const paragraph = makeNode('P');
    paragraph.textContent = text;
    paragraph.className = className;
    return paragraph;
}

test('footer label uses 2026 alone through 2026 and a range from 2027', () => {
    assert.equal(footerLabel(2025), 'Yuushi-Labs 2026');
    assert.equal(footerLabel(2026), 'Yuushi-Labs 2026');
    assert.equal(footerLabel(2027), 'Yuushi-Labs 2026-2027');
    assert.equal(footerLabel(2030), 'Yuushi-Labs 2026-2030');
    assert.equal(footerLabel('2027'), 'Yuushi-Labs 2026');
    assert.equal(footerLabel(undefined), 'Yuushi-Labs 2026');
});

test('detects the Pterodactyl copyright line (including non-breaking spaces)', () => {
    assert.equal(isPterodactylCopyrightText('Pterodactyl®\u00a0© 2015 - 2026'), true);
    assert.equal(isPterodactylCopyrightText('© 2015 - 2027 Pterodactyl Software'), true);
    assert.equal(isPterodactylCopyrightText('© 2015 – 2027'), true);
    assert.equal(isPterodactylCopyrightText('Yuushi-Labs 2026'), false);
    assert.equal(isPterodactylCopyrightText(''), false);
});

test('footer line copies the footer tone and only keeps a small top margin', () => {
    assert.equal(
        footerClassName('text-center text-muted-foreground text-xs mt-4'),
        'text-center text-muted-foreground text-xs mt-1',
    );
    assert.equal(footerClassName('text-center text-muted-foreground text-xs'), 'text-center text-muted-foreground text-xs mt-1');
    assert.equal(footerClassName(''), 'text-center text-muted-foreground text-xs mt-1');
});

test('reads the server year from the Date header of a HEAD request', async () => {
    const calls = [];
    const fakeFetch = async (url, init) => {
        calls.push({ url, init });
        return { headers: { get: (name) => (name.toLowerCase() === 'date' ? 'Fri, 01 Jan 2027 00:00:00 GMT' : null) } };
    };

    assert.equal(await detectServerYear(fakeFetch, 'https://panel.example.com/panel'), 2027);
    assert.equal(calls[0].url, 'https://panel.example.com/panel');
    assert.equal(calls[0].init.method, 'HEAD');

    const noHeader = async () => ({ headers: { get: () => null } });
    assert.equal(await detectServerYear(noHeader, 'https://panel.example.com/'), null);

    const broken = async () => {
        throw new Error('offline');
    };
    assert.equal(await detectServerYear(broken, 'https://panel.example.com/'), null);
    assert.equal(await detectServerYear(undefined, 'https://panel.example.com/'), null);
    assert.equal(await detectServerYear(fakeFetch, ''), null);
});

test('inserts the footer once below the copyright line, declares ownership, and is idempotent', () => {
    const copyright = makeCopyrightParagraph();
    const root = makeRoot([copyright]);
    const window = {};
    const doc = makeDocument(root, window);
    const footer = createFooterBrand({ extensionId: 'pterodactyl-ja', window, getDeviceYear: () => 2026 });

    const inserted = footer.apply(root, doc);
    assert.ok(inserted);
    assert.equal(inserted.tagName, 'P');
    assert.equal(inserted.getAttribute(FOOTER_ATTRIBUTE), '1');
    assert.equal(inserted.getAttribute(FOOTER_OWNER_ATTRIBUTE), 'pterodactyl-ja');
    assert.equal(inserted.textContent, 'Yuushi-Labs 2026');
    assert.equal(inserted.className, 'text-center text-muted-foreground text-xs mt-1');
    assert.equal(window[FOOTER_OWNER_KEY], 'pterodactyl-ja');
    // Directly below the copyright paragraph.
    assert.equal(root.children[0], copyright);
    assert.equal(root.children[1], inserted);
    assert.equal(root.children.length, 2);

    // Re-running on SPA updates / observer batches must never insert a second line.
    const again = footer.apply(root, doc);
    assert.equal(again, inserted);
    assert.equal(root.children.length, 2);

    // A fresh controller from the same extension also sees the existing line.
    const second = createFooterBrand({ extensionId: 'pterodactyl-ja', window, getDeviceYear: () => 2026 });
    second.apply(root, doc);
    assert.equal(root.children.length, 2);
});

test('yields without inserting when another extension owns the footer and its element exists', () => {
    const copyright = makeCopyrightParagraph();
    const existing = makeNode('P');
    existing.setAttribute(FOOTER_ATTRIBUTE, '1');
    existing.setAttribute(FOOTER_OWNER_ATTRIBUTE, 'discord-auth');
    existing.textContent = 'Yuushi-Labs 2026';
    const root = makeRoot([copyright, existing]);
    const window = { [FOOTER_OWNER_KEY]: 'discord-auth' };
    const doc = makeDocument(root, window);
    const footer = createFooterBrand({ extensionId: 'pterodactyl-ja', window, getDeviceYear: () => 2027 });

    const result = footer.apply(root, doc);
    assert.equal(result, existing);
    assert.equal(root.children.length, 2);
    assert.equal(window[FOOTER_OWNER_KEY], 'discord-auth');
    assert.equal(existing.textContent, 'Yuushi-Labs 2026');
});

test('declares itself owner and inserts when nobody owns the footer yet', () => {
    const root = makeRoot([makeCopyrightParagraph()]);
    const window = {};
    const doc = makeDocument(root, window);
    const footer = createFooterBrand({ extensionId: 'discord-auth', window, getDeviceYear: () => 2026 });

    footer.apply(root, doc);
    assert.equal(window[FOOTER_OWNER_KEY], 'discord-auth');
    assert.equal(root.children.length, 2);
    assert.equal(root.children[1].getAttribute(FOOTER_OWNER_ATTRIBUTE), 'discord-auth');
});

test('takes over when another extension declared ownership but no footer element exists', () => {
    const root = makeRoot([makeCopyrightParagraph()]);
    const window = { [FOOTER_OWNER_KEY]: 'discord-auth' };
    const doc = makeDocument(root, window);
    const footer = createFooterBrand({ extensionId: 'pterodactyl-ja', window, getDeviceYear: () => 2026 });

    footer.apply(root, doc);
    assert.equal(window[FOOTER_OWNER_KEY], 'pterodactyl-ja');
    assert.equal(root.children.length, 2);
    assert.equal(root.children[1].getAttribute(FOOTER_OWNER_ATTRIBUTE), 'pterodactyl-ja');
});

test('three extensions installed together insert exactly one footer', () => {
    const root = makeRoot([makeCopyrightParagraph()]);
    const window = {};
    const doc = makeDocument(root, window);
    const extensions = ['discord-auth', 'pterodactyl-ja', 'self-serve'];

    for (const extensionId of extensions) {
        const controller = createFooterBrand({ extensionId, window, getDeviceYear: () => 2026 });
        controller.apply(root, doc);
    }

    assert.equal(root.children.length, 2);
    assert.equal(window[FOOTER_OWNER_KEY], 'discord-auth');
    assert.equal(root.children[1].getAttribute(FOOTER_OWNER_ATTRIBUTE), 'discord-auth');
});

test('updates the line to the server year range once the HEAD request answers', async () => {
    const root = makeRoot([makeCopyrightParagraph()]);
    const window = {};
    const doc = makeDocument(root, window);
    doc.location = { href: 'https://panel.example.com/server/abc' };
    const fakeFetch = async () => ({
        headers: { get: (name) => (name.toLowerCase() === 'date' ? 'Wed, 01 Jan 2030 00:00:00 GMT' : null) },
    });
    const footer = createFooterBrand({ extensionId: 'pterodactyl-ja', window, fetchImpl: fakeFetch, getDeviceYear: () => 2026 });

    footer.apply(root, doc);
    assert.equal(root.children[1].textContent, 'Yuushi-Labs 2026');

    await footer.startYearDetection(root);
    assert.equal(root.children.length, 2);
    assert.equal(root.children[1].textContent, 'Yuushi-Labs 2026-2030');
});

test('does nothing when the page has no Pterodactyl copyright line', () => {
    const root = makeRoot([makeNode('H1')]);
    const window = {};
    const doc = makeDocument(root, window);
    const footer = createFooterBrand({ extensionId: 'pterodactyl-ja', window, getDeviceYear: () => 2026 });

    assert.equal(footer.apply(root, doc), null);
    assert.equal(root.children.length, 1);
    assert.equal(window[FOOTER_OWNER_KEY], undefined);
});
