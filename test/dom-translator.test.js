import test from 'node:test';
import assert from 'node:assert/strict';
import {
    translations,
    translateLabel,
    translateTextNode,
    translateWithin,
} from '../src/client/dom-translator.js';
import { sourceKeys } from '../src/client/source-keys.js';
import { startGuestTranslation, stopGuestTranslation } from '../src/client/guest-layer.js';
import { shouldTranslateAsGuest } from '../src/client/guest-detect.js';
import { readFileSync } from 'node:fs';

const button = { tagName: 'BUTTON' };

test('loads a non-empty Japanese dictionary', () => {
    assert.ok(Object.keys(translations).length > 0);
    assert.ok(Object.values(translations).every((value) => typeof value === 'string' && value.length > 0));
    assert.ok(Object.values(sourceKeys).every((key) => translations[key]));
    assert.equal(translateLabel('Sign in', button), translations['auth.signIn']);
});

test('covers representative labels from each requested panel area', () => {
    const cases = [
        ['Forgot password?', 'auth.forgotPassword', { tagName: 'A' }],
        ['Send Email', 'auth.sendResetLink', button],
        ['Authentication Code', 'auth.authenticationCode', { tagName: 'INPUT' }, 'title'],
        ['Return to Login', 'auth.returnToLogin', { tagName: 'A' }],
        ['Request Password Reset', 'auth.requestPasswordReset', { tagName: 'H2' }],
        ['Open Admin Area', 'navigation.openAdminArea', { tagName: 'SPAN' }],
        ['New server', 'dashboard.newServer', button],
        ['Start', 'server.console.start', button],
        ['New file', 'server.files.newFile', button],
        ['Create folder', 'server.files.createFolder', { tagName: 'H2' }],
        ['Create File', 'server.files.createFile', button],
        ['Save Content', 'server.files.saveContent', button],
        ['This folder is empty', 'server.files.empty', { tagName: 'H2' }],
        ['Create Database', 'server.databases.createButton', button],
        ['Create schedule', 'server.schedules.create', button],
        ['Invite User', 'server.users.invite', button],
        ['New backup', 'server.backups.new', button],
        ['New allocation', 'server.network.newAllocation', button],
        ['Startup Settings', 'server.startup.title', { tagName: 'H1' }],
        ['Server Name', 'server.settings.serverName', { tagName: 'LABEL' }],
        ['Activity Log', 'activity.serverTitle', { tagName: 'H1' }],
        ['Failed log in', 'activity.event.loginFailed', { tagName: 'SPAN' }],
        ['No account matching those credentials could be found.', 'auth.invalidCredentials', { tagName: 'P' }],
    ];

    for (const [source, key, target, attribute] of cases) {
        assert.equal(translateLabel(source, target, attribute), translations[key], source);
    }
});

test('keeps unknown and non-allowlisted text in English', () => {
    assert.equal(translateLabel('A newly added label', button), 'A newly added label');
    assert.equal(translateLabel('Sign in', { tagName: 'DIV' }), 'Sign in');
});

test('translates static link text but keeps server-link identities unchanged', () => {
    const link = {
        tagName: 'A',
        attributes: { href: '/auth/password' },
    };
    const nestedText = { tagName: 'SPAN', ancestors: [link] };
    const serverLink = { tagName: 'A', attributes: { href: '/server/01234567' } };

    assert.equal(
        translateTextNode('Forgot password?', link, nestedText),
        translations['auth.forgotPassword'],
    );
    assert.equal(translateLabel('Files', serverLink), 'Files');
});

test('translates page and dialog headings', () => {
    const heading = {
        tagName: 'H2',
        ancestors: [{ tagName: 'DIV', role: 'dialog' }],
    };
    const pageHeading = { tagName: 'H2' };

    assert.equal(translateLabel('New file', heading), translations['server.files.newFile']);
    assert.equal(translateLabel('New file', pageHeading), translations['server.files.newFile']);
});

test('leaves native option text unchanged to preserve implicit form values', () => {
    assert.equal(translateLabel('Files', { tagName: 'OPTION' }), 'Files');
    assert.equal(
        translateLabel('Files', { tagName: 'OPTION', role: 'option' }, 'aria-label'),
        'Files',
    );
});

test('checks text-node ancestors for excluded code and dynamic content', () => {
    const button = { tagName: 'BUTTON' };
    const fileName = { tagName: 'SPAN', className: 'file-name' };
    const code = { tagName: 'CODE' };
    const ordinaryLabel = { tagName: 'SPAN' };

    assert.equal(translateTextNode('Files', button, fileName), 'Files');
    assert.equal(translateTextNode('Save', button, code), 'Save');
    assert.equal(translateTextNode('Save', button, ordinaryLabel), translations['common.save']);
});

test('does not translate console output or code editor content', () => {
    const terminalOutput = {
        tagName: 'BUTTON',
        ancestors: [{ tagName: 'DIV', className: 'xterm xterm-rows' }],
    };
    const editorContent = {
        tagName: 'BUTTON',
        ancestors: [{ tagName: 'DIV', className: 'cm-editor' }],
    };

    assert.equal(translateLabel('Start', terminalOutput), 'Start');
    assert.equal(translateLabel('Save', editorContent), 'Save');
    assert.equal(
        translateLabel('Type a command...', { tagName: 'INPUT', className: 'bg-terminal' }, 'placeholder'),
        'Type a command...',
    );
});

test('does not translate file names or paths', () => {
    const fileName = { tagName: 'BUTTON', className: 'file-name' };
    const filePath = {
        tagName: 'BUTTON',
        ancestors: [{ tagName: 'DIV', attributes: { 'data-file-path': '/home/server' } }],
    };

    assert.equal(translateLabel('Files', fileName), 'Files');
    assert.equal(translateLabel('Files', filePath), 'Files');
});

test('does not translate server names or user names', () => {
    const serverName = { tagName: 'BUTTON', className: 'server-name' };
    const userName = { tagName: 'BUTTON', attributes: { 'data-username': 'true' } };

    assert.equal(translateLabel('Dashboard', serverName), 'Dashboard');
    assert.equal(translateLabel('Account', userName), 'Account');
    assert.equal(
        translateTextNode(
            'Dashboard',
            { tagName: 'P' },
            { tagName: 'P', ancestors: [{ tagName: 'A', attributes: { href: '/server/01234567' } }] },
        ),
        'Dashboard',
    );
});

test('translates safe placeholders but never input values', () => {
    assert.equal(
        translateLabel('Search servers', { tagName: 'INPUT' }, 'placeholder'),
        translations['dashboard.search'],
    );
    assert.equal(translateLabel('Search servers', { tagName: 'INPUT' }, 'value'), 'Search servers');
});

test('matches trimmed source text and preserves its surrounding whitespace', () => {
    const source = '\n  New file \t';
    assert.equal(
        translateLabel(source, button),
        `\n  ${translations['server.files.newFile']} \t`,
    );
});

test('translates independently mapped text nodes inside mixed controls', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    let mutationCallback;
    class TestMutationObserver {
        constructor(callback) {
            mutationCallback = callback;
        }

        observe() {}
        disconnect() {}
    }
    globalThis.MutationObserver = TestMutationObserver;

    const root = {
        parentElement: null,
        contains: (element) => element === root || element.root === root,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const mixedButton = makeElement('BUTTON', root, root, {
        texts: ['Start', 'Stop'],
        matchesText: true,
        matchesAttribute: false,
    });

    try {
        translateWithin(root);
        await new Promise((resolve) => setImmediate(resolve));
        mutationCallback([{ type: 'childList', addedNodes: [mixedButton] }]);

        assert.deepEqual(mixedButton.textNodes.map(({ nodeValue }) => nodeValue), [
            translations['server.console.start'],
            translations['server.console.stop'],
        ]);
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});

test('translates accessible labels and tooltips on supported elements', () => {
    assert.equal(
        translateLabel('Upload files', { tagName: 'INPUT' }, 'aria-label'),
        translations['server.files.uploadFiles'],
    );
    assert.equal(
        translateLabel('Open server administration', { tagName: 'SPAN' }, 'title'),
        translations['navigation.openServerAdmin'],
    );
});

test('translates only constrained numeric pagination patterns', () => {
    assert.equal(
        translateLabel('Showing 1 to 10 of 25 servers', { tagName: 'P' }, 'aria-label'),
        'サーバー：全25件中1～10件を表示',
    );
    assert.equal(
        translateLabel('Page 2 of 5', { tagName: 'SPAN' }, 'aria-label'),
        '2 / 5 ページ',
    );
    assert.equal(
        translateLabel('Showing 1 to 10 of Admin servers', { tagName: 'P' }, 'aria-label'),
        'Showing 1 to 10 of Admin servers',
    );
});

test('translates only known validation fields and preserves numeric limits', () => {
    const alert = { tagName: 'DIV', role: 'alert' };
    assert.equal(translateLabel('The password field is required.', alert), 'パスワードは必須です。');
    assert.equal(translateLabel('The password must be at least 12 characters.', alert), 'パスワードは12文字以上にしてください。');
    assert.equal(translateLabel('The password may not be greater than 128 characters.', alert), 'パスワードは128文字以下にしてください。');
    assert.equal(translateLabel('The email must be a valid email address.', alert), translations['validation.email']);
    assert.equal(translateLabel('The secret field is required.', alert), 'この項目は必須です。');
    assert.equal(translateLabel('The username must be a valid email address.', alert), translations['validation.email']);
    assert.equal(translateLabel('The new password confirmation does not match.', alert), translations['validation.confirmed']);
    assert.equal(translateLabel('The secret format is invalid.', alert), '入力形式が正しくありません。');
});

test('translates verified status and numeric summary templates', () => {
    assert.equal(translateLabel('Running', { tagName: 'P' }), '稼働中');
    assert.equal(
        translateLabel('You are currently using 3 of 10 allowed allocations for this server.', { tagName: 'P' }),
        '割り当て数：3 / 10',
    );
    assert.equal(
        translateLabel('3 files are uploading, click to view', { tagName: 'DIV', role: 'tooltip' }, 'text'),
        '3 個のファイルをアップロード中です。クリックして表示',
    );
});

test('translates dialogs and tooltips rendered outside the extension root', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    class TestMutationObserver {
        static instances = [];

        constructor(callback) {
            this.callback = callback;
            this.targets = [];
            this.options = [];
            this.disconnected = false;
            TestMutationObserver.instances.push(this);
        }

        observe(target, options) {
            this.targets.push(target);
            this.options.push(options);
        }

        disconnect() {
            this.disconnected = true;
        }
    }
    globalThis.MutationObserver = TestMutationObserver;

    const body = {
        tagName: 'BODY',
        className: '',
        attributes: [],
        parentElement: null,
        matches: () => false,
        querySelectorAll: () => [dialog],
    };
    const root = {
        parentElement: null,
        ownerDocument: { body },
        contains: (element) => element === root,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const dialog = makeElement('DIV', body, root, {
        texts: [],
        matchesText: false,
        matchesAttribute: false,
        values: { role: 'dialog' },
    });
    const heading = makeElement('H2', dialog, root, {
        text: 'New file',
        matchesText: true,
        matchesAttribute: false,
    });
    dialog.querySelectorAll = (selector) =>
        selector.includes('[data-sonner-toaster]') ? [] : [heading];

    try {
        const stop = translateWithin(root);
        await new Promise((resolve) => setImmediate(resolve));

        const [hostObserver] = TestMutationObserver.instances;
        assert.deepEqual(hostObserver.targets, [root, body]);
        assert.deepEqual(hostObserver.options[0], {
            attributes: true,
            attributeFilter: ['placeholder', 'aria-label', 'title'],
            characterData: true,
            childList: true,
            subtree: true,
        });
        // <body> only watches direct children; unrelated page mutations are never delivered.
        assert.deepEqual(hostObserver.options[1], { childList: true });
        // A dialog already on the page before this root mounted is not ours.
        assert.equal(heading.textNode.nodeValue, 'New file');

        hostObserver.callback([{ type: 'childList', target: body, addedNodes: [dialog], removedNodes: [] }]);
        assert.equal(heading.textNode.nodeValue, translations['server.files.newFile']);
        // The claimed portal's own subtree is observed for later updates.
        assert.equal(TestMutationObserver.instances.length, 2);
        assert.deepEqual(TestMutationObserver.instances[1].targets, [dialog]);
        stop();
        assert.equal(TestMutationObserver.instances[1].disconnected, true);
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});

test('claims only body-level portals and releases portals detached from the DOM', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    class TestMutationObserver {
        static instances = [];

        constructor(callback) {
            this.callback = callback;
            this.targets = [];
            this.disconnected = false;
            TestMutationObserver.instances.push(this);
        }

        observe(target) {
            this.targets.push(target);
        }

        disconnect() {
            this.disconnected = true;
        }
    }
    globalThis.MutationObserver = TestMutationObserver;

    const body = {
        tagName: 'BODY',
        className: '',
        attributes: [],
        parentElement: null,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const root = {
        parentElement: null,
        ownerDocument: { body },
        contains: (element) => element === root,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const container = {
        tagName: 'DIV',
        className: '',
        attributes: [],
        parentElement: body,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const foreignDialog = makeElement('DIV', container, root, {
        texts: [],
        matchesText: false,
        matchesAttribute: false,
        values: { role: 'dialog' },
    });
    const foreignHeading = makeElement('H2', foreignDialog, root, {
        text: 'New file',
        matchesText: true,
        matchesAttribute: false,
    });
    foreignDialog.querySelectorAll = (selector) =>
        selector.includes('[data-sonner-toaster]') ? [] : [foreignHeading];
    const dialog = makeElement('DIV', body, root, {
        texts: [],
        matchesText: false,
        matchesAttribute: false,
        values: { role: 'dialog' },
    });
    dialog.isConnected = true;
    const heading = makeElement('H2', dialog, root, {
        text: 'New file',
        matchesText: true,
        matchesAttribute: false,
    });
    dialog.querySelectorAll = (selector) =>
        selector.includes('[data-sonner-toaster]') ? [] : [heading];

    try {
        const stop = translateWithin(root);
        await new Promise((resolve) => setImmediate(resolve));
        const [hostObserver] = TestMutationObserver.instances;

        // A dialog appended inside an existing page container is not claimed.
        hostObserver.callback([
            { type: 'childList', target: body, addedNodes: [foreignDialog], removedNodes: [] },
        ]);
        assert.equal(foreignHeading.textNode.nodeValue, 'New file');
        assert.equal(TestMutationObserver.instances.length, 1);

        // A dialog appended directly to <body> is claimed and its subtree is observed.
        hostObserver.callback([{ type: 'childList', target: body, addedNodes: [dialog], removedNodes: [] }]);
        assert.equal(heading.textNode.nodeValue, translations['server.files.newFile']);
        const portalObserver = TestMutationObserver.instances[1];
        assert.deepEqual(portalObserver.targets, [dialog]);

        // Re-inserting the portal in the same batch keeps the claim and observer alive.
        hostObserver.callback([
            { type: 'childList', target: body, addedNodes: [], removedNodes: [dialog] },
            { type: 'childList', target: body, addedNodes: [dialog], removedNodes: [] },
        ]);
        assert.equal(portalObserver.disconnected, false);

        // Removing the portal from the DOM releases the claim and stops its observer.
        dialog.isConnected = false;
        hostObserver.callback([{ type: 'childList', target: body, addedNodes: [], removedNodes: [dialog] }]);
        assert.equal(portalObserver.disconnected, true);

        // After release, the same portal is claimed again as a body-level addition.
        dialog.isConnected = true;
        hostObserver.callback([{ type: 'childList', target: body, addedNodes: [dialog], removedNodes: [] }]);
        assert.equal(TestMutationObserver.instances.length, 3);
        stop();
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});

test('releases a portal removed from inside its body-level host', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    class TestMutationObserver {
        static instances = [];

        constructor(callback) {
            this.callback = callback;
            this.targets = [];
            this.disconnected = false;
            TestMutationObserver.instances.push(this);
        }

        observe(target) {
            this.targets.push(target);
        }

        disconnect() {
            this.disconnected = true;
        }
    }
    globalThis.MutationObserver = TestMutationObserver;

    const body = {
        tagName: 'BODY',
        className: '',
        attributes: [],
        parentElement: null,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const root = {
        parentElement: null,
        ownerDocument: { body },
        contains: (element) => element === root,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const dialog = makeElement('DIV', null, root, {
        texts: [],
        matchesText: false,
        matchesAttribute: false,
        values: { role: 'dialog' },
    });
    dialog.isConnected = true;
    const heading = makeElement('H2', dialog, root, {
        text: 'New file',
        matchesText: true,
        matchesAttribute: false,
    });
    dialog.querySelectorAll = (selector) =>
        selector.includes('[data-sonner-toaster]') ? [] : [heading];
    const host = {
        tagName: 'DIV',
        nodeType: 1,
        className: '',
        attributes: [],
        parentElement: body,
        matches: () => false,
        querySelectorAll: (selector) => (selector.includes('[data-sonner-toaster]') ? [dialog] : []),
    };
    dialog.parentElement = host;

    try {
        const stop = translateWithin(root);
        await new Promise((resolve) => setImmediate(resolve));
        const [pageObserver] = TestMutationObserver.instances;

        pageObserver.callback([{ type: 'childList', target: body, addedNodes: [host], removedNodes: [] }]);
        assert.equal(heading.textNode.nodeValue, translations['server.files.newFile']);
        // The host's child-list observer is created before the portal's own observer.
        const hostObserver = TestMutationObserver.instances[1];
        const portalObserver = TestMutationObserver.instances[2];
        assert.deepEqual(hostObserver.targets, [host]);
        assert.deepEqual(portalObserver.targets, [dialog]);

        // The portal is removed from the host, while the host itself stays under <body>.
        dialog.isConnected = false;
        hostObserver.callback([{ type: 'childList', target: host, addedNodes: [], removedNodes: [dialog] }]);
        assert.equal(portalObserver.disconnected, true);
        assert.equal(hostObserver.disconnected, true);
        stop();
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});

test('releases portal observers created by an earlier registration of the same root', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    class TestMutationObserver {
        static instances = [];

        constructor(callback) {
            this.callback = callback;
            this.targets = [];
            this.disconnected = false;
            TestMutationObserver.instances.push(this);
        }

        observe(target) {
            this.targets.push(target);
        }

        disconnect() {
            this.disconnected = true;
        }
    }
    globalThis.MutationObserver = TestMutationObserver;

    const body = {
        tagName: 'BODY',
        className: '',
        attributes: [],
        parentElement: null,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const root = {
        parentElement: null,
        ownerDocument: { body },
        contains: (element) => element === root,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const dialog = makeElement('DIV', body, root, {
        texts: [],
        matchesText: false,
        matchesAttribute: false,
        values: { role: 'dialog' },
    });
    dialog.isConnected = true;
    const heading = makeElement('H2', dialog, root, {
        text: 'New file',
        matchesText: true,
        matchesAttribute: false,
    });
    dialog.querySelectorAll = (selector) =>
        selector.includes('[data-sonner-toaster]') ? [] : [heading];

    try {
        const stopFirst = translateWithin(root);
        const stopSecond = translateWithin(root);
        await new Promise((resolve) => setImmediate(resolve));
        const [pageObserver] = TestMutationObserver.instances;
        pageObserver.callback([{ type: 'childList', target: body, addedNodes: [dialog], removedNodes: [] }]);
        const portalObserver = TestMutationObserver.instances[TestMutationObserver.instances.length - 1];
        assert.equal(heading.textNode.nodeValue, translations['server.files.newFile']);
        assert.deepEqual(portalObserver.targets, [dialog]);

        stopFirst();
        assert.equal(portalObserver.disconnected, false);
        stopSecond();
        assert.equal(pageObserver.disconnected, true);
        assert.equal(portalObserver.disconnected, true);
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});

test('translates body-level descendants when the root itself is body', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    class TestMutationObserver {
        static instances = [];

        constructor(callback) {
            this.callback = callback;
            this.targets = [];
            TestMutationObserver.instances.push(this);
        }

        observe(target) {
            this.targets.push(target);
        }

        disconnect() {}
    }
    globalThis.MutationObserver = TestMutationObserver;

    const root = {
        tagName: 'BODY',
        className: '',
        attributes: [],
        parentElement: null,
        matches: () => false,
        querySelectorAll: () => [],
        contains: (element) => element === root || element.root === root,
        ownerDocument: null,
    };
    root.ownerDocument = { body: root };
    const added = makeElement('BUTTON', root, root, {
        text: 'Save',
        matchesText: true,
        matchesAttribute: false,
    });

    try {
        const stop = translateWithin(root);
        await new Promise((resolve) => setImmediate(resolve));
        const [observer] = TestMutationObserver.instances;
        assert.deepEqual(observer.targets, [root]);
        observer.callback([{ type: 'childList', target: root, addedNodes: [added], removedNodes: [] }]);
        assert.equal(added.textNode.nodeValue, translations['common.save']);
        stop();
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});

test('does not translate startup-variable placeholders or native option values', () => {
    assert.equal(
        translateLabel('Name', { tagName: 'INPUT', attributes: { name: 'SERVER_NAME' } }, 'placeholder'),
        'Name',
    );
    assert.equal(translateLabel('Files', { tagName: 'OPTION', attributes: { value: 'Files' } }), 'Files');
});

test('does not double-process nested or repeated translation roots', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    class TestMutationObserver {
        static instances = [];

        constructor() {
            this.active = false;
            TestMutationObserver.instances.push(this);
        }

        observe() {
            this.active = true;
        }

        disconnect() {
            this.active = false;
        }
    }
    globalThis.MutationObserver = TestMutationObserver;

    try {
        for (const parentFirst of [true, false]) {
            TestMutationObserver.instances = [];
            const child = {
                scans: 0,
                contains: () => false,
                matches: () => false,
                querySelectorAll() {
                    this.scans += 1;
                    return [];
                },
            };
            const parent = {
                scans: 0,
                contains: (node) => node === child,
                matches: () => false,
                querySelectorAll() {
                    this.scans += 1;
                    return [];
                },
            };

            let stopChild;
            let stopParent;
            let stopParentRepeated;
            if (parentFirst) {
                stopParent = translateWithin(parent);
                stopParentRepeated = translateWithin(parent);
                stopChild = translateWithin(child);
            } else {
                stopChild = translateWithin(child);
                stopParent = translateWithin(parent);
            }
            await new Promise((resolve) => setImmediate(resolve));

            assert.equal(parent.scans, 1);
            assert.equal(child.scans, 0);
            assert.equal(TestMutationObserver.instances.filter((item) => item.active).length, 1);
            stopChild();
            stopParentRepeated?.();
            stopParent();
        }
    } finally {
        if (originalMutationObserver === undefined) {
            delete globalThis.MutationObserver;
        } else {
            globalThis.MutationObserver = originalMutationObserver;
        }
    }
});

test('keeps the observer root while translating dynamically added descendants', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    let mutationCallback;
    class TestMutationObserver {
        constructor(callback) {
            mutationCallback = callback;
        }

        observe() {}
        disconnect() {}
    }
    globalThis.MutationObserver = TestMutationObserver;

    const root = {
        parentElement: null,
        contains: (element) => element === root || element.root === root,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const pathBoundary = {
        tagName: 'DIV',
        className: '',
        attributes: [{ name: 'data-file-path', value: '/home/server' }],
        parentElement: root,
        root,
        getAttribute: () => null,
    };
    const addedLabel = makeButton('Files', pathBoundary, root);
    const nav = {
        tagName: 'NAV',
        className: '',
        attributes: [],
        parentElement: root,
        root,
        getAttribute: (name) => (name === 'role' ? null : null),
    };
    const addedLink = makeElement('A', nav, root, {
        text: 'Files',
        matchesText: true,
        matchesAttribute: false,
    });
    const existingButton = makeButton('', root, root);
    const lateChild = makeElement('SPAN', existingButton, root, {
        text: 'Save',
        matchesText: false,
        matchesAttribute: false,
    });
    existingButton.ownerDocument = {
        createTreeWalker: () => makeWalker(existingButton.textNode),
    };

    try {
        translateWithin(root);
        await new Promise((resolve) => setImmediate(resolve));
        existingButton.textNode.nodeValue = 'Save';
        mutationCallback([{
            type: 'childList',
            addedNodes: [addedLabel, addedLink, lateChild],
        }]);

        assert.equal(addedLabel.textNode.nodeValue, 'Files');
        assert.equal(addedLink.textNode.nodeValue, translations['navigation.files']);
        assert.equal(existingButton.textNode.nodeValue, translations['common.save']);
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});

test('translates server sub-navigation but not dashboard server cards', () => {
    const navLink = { tagName: 'A', attributes: { href: '/server/01234567/files' } };
    const cardLink = { tagName: 'A', attributes: { href: '/server/01234567' } };
    assert.equal(translateLabel('Files', navLink), translations['navigation.files']);
    assert.equal(
        translateTextNode('Files', { tagName: 'SPAN' }, { tagName: 'SPAN', ancestors: [navLink] }),
        translations['navigation.files'],
    );
    assert.equal(translateLabel('Files', cardLink), 'Files');
});

test('keeps generic words and lone prose words untranslated outside interface contexts', () => {
    assert.equal(translateLabel('Node', { tagName: 'P' }), 'Node');
    assert.equal(translateLabel('Node', { tagName: 'H2' }), translations['server.settings.node']);
    assert.equal(translateLabel('Size', { tagName: 'H3' }), translations['server.files.size']);
    assert.equal(translateLabel('Node', { tagName: 'LABEL' }), translations['server.settings.node']);
    assert.equal(translateLabel('Size', { tagName: 'TH' }), translations['server.files.size']);
    assert.equal(translateLabel('Save', { tagName: 'P' }), 'Save');
    assert.equal(translateLabel('Save', button), translations['common.save']);
    const navLink = { tagName: 'A', ancestors: [{ tagName: 'NAV' }] };
    assert.equal(translateLabel('Files', navLink), translations['navigation.files']);
    assert.equal(translateLabel('Files', { tagName: 'A', role: 'button' }), translations['navigation.files']);
    assert.equal(translateLabel('Files', { tagName: 'A' }), 'Files');
    assert.equal(
        translateLabel('Files', { tagName: 'P', ancestors: [{ attributes: { 'data-identity': 'x' } }] }),
        'Files',
    );
});

test('does not translate native option text nodes inside a label', () => {
    const label = { tagName: 'LABEL' };
    const option = { tagName: 'OPTION', ancestors: [label] };
    assert.equal(translateTextNode('Files', label, option), 'Files');
});

test('does not translate server file row links or path-linked breadcrumbs', () => {
    const editLink = { tagName: 'A', attributes: { href: '/server/01234567/files/edit#/home/Save' } };
    const listLink = { tagName: 'A', attributes: { href: '/server/01234567/files#/home/Save' } };
    assert.equal(translateLabel('Save', editLink, 'aria-label'), 'Save');
    assert.equal(translateLabel('Save', editLink), 'Save');
    assert.equal(translateLabel('Save', listLink, 'aria-label'), 'Save');
    assert.equal(translateLabel('Save', listLink), 'Save');
    assert.equal(
        translateTextNode('Save', { tagName: 'SPAN' }, { tagName: 'DIV', ancestors: [editLink] }),
        'Save',
    );
    // Sub-navigation and new-file links stay translatable.
    assert.equal(
        translateLabel('Files', { tagName: 'A', attributes: { href: '/server/01234567/files' } }),
        translations['navigation.files'],
    );
    assert.equal(
        translateLabel('New file', { tagName: 'A', attributes: { href: '/server/01234567/files/new#/home' } }),
        translations['server.files.newFile'],
    );
});

test('translates navigation link titles', () => {
    const navLink = { tagName: 'A', ancestors: [{ tagName: 'NAV' }] };
    assert.equal(
        translateLabel('Open Admin Area', navLink, 'title'),
        translations['navigation.openAdminArea'],
    );
    assert.equal(translateLabel('Open Admin Area', { tagName: 'A' }, 'title'), 'Open Admin Area');
});

test('trust warning fragments compose into one sentence', () => {
    const parts = [
        translateLabel('Only select this if ', { tagName: 'SPAN' }),
        translateLabel('you entirely trust the user you are inviting', { tagName: 'SPAN' }),
        translateLabel(' with all available permissions!', { tagName: 'SPAN' }),
    ];
    assert.equal(
        parts.join(''),
        '注意：招待するユーザーを完全に信頼している場合にのみ、すべての権限を付与してください。',
    );
});

test('has no placeholder-template source keys or duplicate dictionary keys', () => {
    assert.ok(Object.keys(sourceKeys).every((key) => !key.includes(':attribute')));
    assert.ok(Object.keys(sourceKeys).every((key) => key === key.trim()));
    const raw = readFileSync(new URL('../locales/ja.json', import.meta.url), 'utf8');
    const keys = [...raw.matchAll(/^\s+"([^"]+)":/gm)].map((match) => match[1]);
    assert.equal(new Set(keys).size, keys.length);
});

test('translates pagination text after its aria-label was already translated', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    let mutationCallback;
    class TestMutationObserver {
        constructor(callback) {
            mutationCallback = callback;
        }
        observe() {}
        disconnect() {}
    }
    globalThis.MutationObserver = TestMutationObserver;
    const root = {
        parentElement: null,
        contains: (element) => element === root || element.root === root,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const paragraph = makeElement('P', root, root, {
        texts: ['Showing ', '11', '–', '20', ' of ', '25', ' servers'],
        matchesText: true,
        matchesAttribute: true,
        values: { 'aria-label': 'サーバー：全25件中11～20件を表示' },
    });
    try {
        translateWithin(root);
        await new Promise((resolve) => setImmediate(resolve));
        mutationCallback([{ type: 'attributes', target: paragraph }]);
        assert.deepEqual(
            paragraph.textNodes.map(({ nodeValue }) => nodeValue),
            ['表示中 ', '11', '～', '20', ' / ', '25', ' 件'],
        );
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});


function makeWalker(textNode) {
    const nodes = Array.isArray(textNode) ? textNode : [textNode];
    let index = 0;
    return {
        nextNode() {
            while (index < nodes.length) {
                const current = nodes[index++];
                if (current?.nodeValue.trim()) return current;
            }
            return null;
        },
    };
}

function makeElement(tagName, parentElement, root, { text, texts, matchesText, matchesAttribute, values = {} }) {
    const textNodes = (texts ?? [text]).map((value) => ({ nodeValue: value, parentElement: null }));
    const textNode = textNodes[0];
    const attributes = [];
    const element = {
        tagName,
        nodeType: 1,
        className: '',
        attributes,
        parentElement,
        root,
        ownerDocument: { createTreeWalker: () => makeWalker(textNodes) },
        textNode,
        textNodes,
        get textContent() {
            return textNodes.map(({ nodeValue }) => nodeValue).join('');
        },
        get isContentEditable() {
            return false;
        },
        getAttribute(name) {
            return values[name] ?? (name === 'role' ? null : null);
        },
        setAttribute(name, value) {
            values[name] = value;
        },
        matches(selector) {
            if (selector.includes('[role="dialog"]')) {
                return values.role === 'dialog' || values.role === 'tooltip';
            }
            if (selector === '[placeholder],[aria-label],[title]') return matchesAttribute;
            if (selector.includes('[placeholder]')) return matchesText || matchesAttribute;
            if (selector.startsWith('a,')) return matchesText;
            return false;
        },
        querySelectorAll: () => [],
        closest(selector) {
            if (this.matches(selector)) return this;
            return parentElement?.closest?.(selector) ?? null;
        },
    };
    for (const node of textNodes) node.parentElement = element;
    return element;
}

test('translates safe mixed-child pagination while retaining numeric nodes', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    let mutationCallback;
    class TestMutationObserver {
        constructor(callback) {
            mutationCallback = callback;
        }

        observe() {}
        disconnect() {}
    }
    globalThis.MutationObserver = TestMutationObserver;

    const root = {
        parentElement: null,
        contains: (element) => element === root || element.root === root,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const paragraph = makeElement('P', root, root, {
        texts: ['Showing ', '1', '–', '10', ' of ', '25', ' servers'],
        matchesText: true,
        matchesAttribute: true,
        values: { 'aria-label': 'Showing 1 to 10 of 25 servers' },
    });

    try {
        translateWithin(root);
        await new Promise((resolve) => setImmediate(resolve));
        mutationCallback([{ type: 'childList', addedNodes: [paragraph] }]);

        assert.deepEqual(
            paragraph.textNodes.map(({ nodeValue }) => nodeValue),
            ['表示中 ', '1', '～', '10', ' / ', '25', ' 件'],
        );
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});

function makeButton(text, parentElement, root) {
    return makeElement('BUTTON', parentElement, root, {
        text,
        matchesText: true,
        matchesAttribute: false,
    });
}

// --- Guest (login) pages, admin screens and broadened coverage -------------------------

test('detects guest pages where the panel sends no view overrides', () => {
    assert.equal(
        shouldTranslateAsGuest({ SiteConfiguration: { extensions: [{ id: 'pterodactyl-ja' }] } }),
        true,
    );
    assert.equal(
        shouldTranslateAsGuest({
            SiteConfiguration: { extensions: [{ id: 'pterodactyl-ja', views: ['layout.app', 'layout.auth'] }] },
        }),
        false,
    );
    assert.equal(
        shouldTranslateAsGuest({
            SiteConfiguration: { extensions: [{ id: 'pterodactyl-ja' }] },
            PterodactylUser: { uuid: 'user-1' },
        }),
        false,
    );
    assert.equal(
        shouldTranslateAsGuest({
            SiteConfiguration: { extensions: [{ id: 'pterodactyl-ja', views: [] }] },
        }),
        true,
    );
    assert.equal(shouldTranslateAsGuest({ PterodactylUser: { uuid: 'user-1' } }), false);
    assert.equal(
        shouldTranslateAsGuest({ SiteConfiguration: { extensions: [{ id: 'other', views: [] }] } }),
        true,
    );
    assert.equal(shouldTranslateAsGuest({}), true);
});

test('translates the sign-in screen through the guest document layer', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    class TestMutationObserver {
        static instances = [];
        constructor(callback) {
            this.callback = callback;
            this.targets = [];
            TestMutationObserver.instances.push(this);
        }
        observe(target) {
            this.targets.push(target);
        }
        disconnect() {}
    }
    globalThis.MutationObserver = TestMutationObserver;

    const body = {
        tagName: 'BODY',
        nodeType: 1,
        className: '',
        attributes: [],
        parentElement: null,
        contains: (element) => element === body,
        matches: () => false,
        querySelectorAll: () => loginElements,
    };
    const loginElements = [
        makeElement('H2', body, body, { text: 'Login to Continue', matchesText: true, matchesAttribute: false }),
        makeElement('LABEL', body, body, { text: 'Username or Email', matchesText: true, matchesAttribute: false }),
        makeElement('LABEL', body, body, { text: 'Password', matchesText: true, matchesAttribute: false }),
        makeElement('BUTTON', body, body, { text: 'Login', matchesText: true, matchesAttribute: false }),
        makeElement('A', body, body, { text: 'Forgot password?', matchesText: true, matchesAttribute: false }),
        makeElement('H2', body, body, { text: 'Recovery Code', matchesText: true, matchesAttribute: false }),
    ];

    try {
        startGuestTranslation({ body });
        // A second call for the same body is ignored.
        startGuestTranslation({ body });
        await new Promise((resolve) => setImmediate(resolve));

        assert.equal(TestMutationObserver.instances.length, 1);
        assert.deepEqual(TestMutationObserver.instances[0].targets, [body]);
        assert.deepEqual(
            loginElements.map((element) => element.textNode.nodeValue),
            [
                translations[sourceKeys['Login to Continue']],
                translations[sourceKeys['Username or Email']],
                translations[sourceKeys['Password']],
                translations[sourceKeys['Login']],
                translations[sourceKeys['Forgot password?']],
                translations[sourceKeys['Recovery Code']],
            ],
        );
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});

test('covers representative admin panel labels across areas', () => {
    const cases = [
        ['Admin · Users', { tagName: 'P' }],
        ['Back to Eggs', { tagName: 'A', attributes: { href: '/panel/eggs/create' } }],
        ['Confirm node deletion', { tagName: 'H2' }],
        ['Database Hosts', { tagName: 'H1' }],
        ['Egg Variables', { tagName: 'H2' }],
        ['Mount Details', { tagName: 'H2' }],
        ['Application API', { tagName: 'H1' }],
        ['Safe mode', { tagName: 'H2' }],
        ['Server Owner', { tagName: 'LABEL' }],
        ['Memory', { tagName: 'TH' }],
        ['Port', { tagName: 'LABEL' }],
        ['Search locations…', { tagName: 'INPUT' }, 'placeholder'],
        ['Confirm user deletion', { tagName: 'H2' }],
    ];

    for (const [source, target, attribute] of cases) {
        assert.ok(sourceKeys[source], `missing source key: ${source}`);
        assert.equal(translateLabel(source, target, attribute), translations[sourceKeys[source]], source);
    }
});

test('translates text-bearing divs such as empty states and toasts', () => {
    const leaf = { tagName: 'DIV', isTextBlock: true };
    assert.equal(translateLabel('No eggs yet', leaf), translations[sourceKeys['No eggs yet']]);
    assert.equal(translateLabel('No eggs yet', { tagName: 'DIV' }), 'No eggs yet');
    const toastTitle = { tagName: 'DIV', isTextBlock: true, attributes: { 'data-title': '' } };
    assert.equal(translateLabel('Unable to create API key', toastTitle), 'API キーを作成できませんでした');
    assert.equal(translateLabel('The email field is required.', toastTitle), 'メールアドレスは必須です。');
});

test('keeps admin identifiers, values and options untranslated', () => {
    assert.equal(translateLabel('Delete server', button), translations[sourceKeys['Delete server']]);
    // An identity link whose title repeats the displayed name is a node/server/user name.
    const identityLink = {
        tagName: 'A',
        attributes: { href: '/panel/nodes/1', title: 'Delete server' },
    };
    assert.equal(translateLabel('Delete server', identityLink), 'Delete server');
    const plainLink = { tagName: 'A', attributes: { href: '/panel/nodes/1' } };
    assert.equal(translateLabel('Delete server', plainLink), translations[sourceKeys['Delete server']]);
    // Monospace values are identifiers (usernames, IDs, addresses, FQDNs).
    assert.equal(translateLabel('Delete server', { tagName: 'SPAN', className: 'font-mono text-xs' }), 'Delete server');
    assert.equal(
        translateTextNode('Create Server', { tagName: 'SPAN' }, { tagName: 'SPAN', className: 'block font-mono' }),
        'Create Server',
    );
    // Input values, named startup placeholders, code, preformatted text and options stay put.
    assert.equal(translateLabel('Delete server', { tagName: 'INPUT' }, 'value'), 'Delete server');
    assert.equal(
        translateLabel('Delete server', { tagName: 'INPUT', attributes: { name: 'SERVER_NAME' } }, 'placeholder'),
        'Delete server',
    );
    assert.equal(translateLabel('Delete server', { tagName: 'OPTION', role: 'option' }), 'Delete server');
    assert.equal(translateTextNode('Delete server', { tagName: 'P' }, { tagName: 'PRE' }), 'Delete server');
    // Server and file links keep their names.
    assert.equal(
        translateLabel('Delete server', { tagName: 'A', attributes: { href: '/server/01234567' } }),
        'Delete server',
    );
});

test('translates expanded validation, label and toast patterns', () => {
    const p = { tagName: 'P' };
    const ariaSpan = { tagName: 'SPAN' };
    assert.equal(translateLabel('The host must be a valid IP address.', p), translations['dynamic.validation.ip']);
    assert.equal(
        translateLabel('The port must be between 1 and 65535.', p),
        'ポートは1から65535の間で入力してください。',
    );
    assert.equal(translateLabel('The memory must be between 10 and 5000.', p), '10～5000 の間で入力してください。');
    assert.equal(
        translateLabel('The password must be between 8 and 64 characters.', p),
        '8～64文字の間で入力してください。',
    );
    assert.equal(translateLabel('The name has already been taken.', p), '既に使用されています。');
    assert.equal(translateLabel('The email must be a valid email address.', p), translations['validation.email']);
    assert.equal(
        translateLabel('Sort Description ascending', { tagName: 'TH' }, 'aria-label'),
        '説明 を昇順で並べ替え',
    );
    assert.equal(translateLabel('Clear Name sorting', { tagName: 'TH' }, 'aria-label'), '名前 の並べ替えを解除');
    assert.equal(translateLabel('Edit server-1', button, 'aria-label'), 'server-1 を編集');
    assert.equal(translateLabel('Unlock "nightly"', button, 'aria-label'), '「nightly」のロックを解除');
    assert.equal(translateLabel('3 extensions need attention', p), '対応が必要な拡張機能が 3 個あります');
    assert.equal(translateLabel('3 selected', ariaSpan), '3 件選択中');
    assert.equal(
        translateLabel('3 of 5 backups have been created for this server.', p),
        'このサーバーには 3 / 5 個のバックアップが作成されています。',
    );
    assert.equal(
        translateLabel('This action requires the file.update permission.', p),
        'この操作には file.update 権限が必要です。',
    );
    assert.equal(translateLabel('Unable to upload 3 files.', p), '3 個のファイルをアップロードできませんでした。');
    // Exact dictionary phrases win over the generic label templates.
    assert.equal(translateLabel('Delete user', button), translations[sourceKeys['Delete user']]);
});

test('translates the table pager page numbers and the legacy footer', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    let mutationCallback;
    class TestMutationObserver {
        constructor(callback) {
            mutationCallback = callback;
        }
        observe() {}
        disconnect() {}
    }
    globalThis.MutationObserver = TestMutationObserver;

    const root = {
        parentElement: null,
        contains: (element) => element === root || element.root === root,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const pageSpan = makeElement('SPAN', root, root, {
        texts: ['Page ', '2', ' of ', '5'],
        matchesText: false,
        matchesAttribute: true,
        values: { 'aria-label': 'Page 2 of 5' },
    });
    const footer = makeElement('P', root, root, {
        texts: ['Showing ', '1', ' to ', '10', ' of ', '25', ' results.'],
        matchesText: true,
        matchesAttribute: false,
    });
    // Not a pager: an aria-label that looks like one must not rewrite unrelated text.
    const notPager = makeElement('SPAN', root, root, {
        texts: ['Hi ', 'there'],
        matchesText: false,
        matchesAttribute: true,
        values: { 'aria-label': 'Page 1 of 2' },
    });

    try {
        translateWithin(root);
        await new Promise((resolve) => setImmediate(resolve));
        mutationCallback([{ type: 'childList', addedNodes: [pageSpan, footer, notPager] }]);
        assert.equal(notPager.textContent, 'Hi there');

        assert.equal(pageSpan.getAttribute('aria-label'), '2 / 5 ページ');
        assert.equal(pageSpan.textText ?? pageSpan.textContent, '2 / 5 ページ');
        assert.equal(footer.textContent, '表示中 1～10 / 25 件の結果。');

        // React rewrites the numbers and the English aria-label when the page count changes;
        // the pager keeps its formatting instead of losing the unit.
        pageSpan.textNodes[1].nodeValue = '1';
        pageSpan.textNodes[3].nodeValue = '3';
        pageSpan.setAttribute('aria-label', 'Page 1 of 3');
        mutationCallback([{ type: 'attributes', target: pageSpan, attributeName: 'aria-label' }]);
        assert.equal(pageSpan.getAttribute('aria-label'), '1 / 3 ページ');
        assert.equal(pageSpan.textContent, '1 / 3 ページ');
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});


test('does not rewrite names or prose through action labels', () => {
    const p = { tagName: 'P' };
    const span = { tagName: 'SPAN' };
    // A schedule or server named like an action stays untouched in visible text.
    assert.equal(translateLabel('Delete old logs', p), 'Delete old logs');
    assert.equal(translateLabel('Delete old logs', span), 'Delete old logs');
    assert.equal(translateLabel('Copy of Survival', span), 'Copy of Survival');
    assert.equal(translateLabel('Delete failed: disk full', p), 'Delete failed: disk full');
    // Action labels still translate on accessible labels and action controls.
    assert.equal(translateLabel('Delete old logs', { tagName: 'BUTTON' }, 'aria-label'), 'old logs を削除');
    assert.equal(translateLabel('Copy of Survival', { tagName: 'BUTTON' }, 'aria-label'), 'of Survival をコピー');
    // Quoted action labels on visible buttons still translate.
    assert.equal(translateLabel('Delete "nightly"', { tagName: 'BUTTON' }), '「nightly」を削除');
});

test('inserts user-supplied names literally into templates', () => {
    assert.equal(translateLabel('Edit a$&b', { tagName: 'BUTTON' }, 'aria-label'), 'a$&b を編集');
    assert.equal(translateLabel('$$ name', { tagName: 'DIV', isTextBlock: true }), '$$ name');
    assert.equal(
        translateLabel('Delete a$$b', { tagName: 'BUTTON' }, 'aria-label'),
        'a$$b を削除',
    );
});

test('keeps constraint values in validation messages and leaves complex ones in English', () => {
    const p = { tagName: 'P' };
    assert.equal(
        translateLabel('The start date must be a valid date after 2026-01-01.', p),
        '2026-01-01 より後の日付を入力してください。',
    );
    assert.equal(translateLabel('The code does not match the format Y-m-d.', p), 'Y-m-d の形式と一致しません。');
    assert.equal(
        translateLabel('The avatar must be a file of type: png, jpg.', p),
        'ファイルの種類は png, jpg のいずれかにしてください。',
    );
    assert.equal(
        translateLabel('The expires at must be a valid date after or equal to 2024-01-01.', p),
        '2024-01-01 以降の日付を入力してください。',
    );
    assert.equal(translateLabel('The name and slug must be different.', p), 'slug とは異なる値にしてください。');
    assert.equal(
        translateLabel('The port field is required when host is present.', p),
        'host が present のとき必須です。',
    );
    // Conditional sentences whose several values cannot be carried safely stay in English.
    assert.equal(
        translateLabel('The name field is required when none of a, b are present.', p),
        'The name field is required when none of a, b are present.',
    );
});

test('protects title identities and keeps them after translation passes', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    let mutationCallback;
    class TestMutationObserver {
        constructor(callback) {
            mutationCallback = callback;
        }
        observe() {}
        disconnect() {}
    }
    globalThis.MutationObserver = TestMutationObserver;

    const root = {
        parentElement: null,
        contains: (element) => element === root || element.root === root,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const identity = makeElement('SPAN', root, root, {
        text: 'Backups',
        matchesText: false,
        matchesAttribute: true,
        values: { title: 'Backups' },
    });
    const action = makeElement('BUTTON', root, root, {
        text: '',
        matchesText: true,
        matchesAttribute: true,
        values: { title: 'Delete server', 'aria-label': 'Delete server' },
    });
    // A name-like title on a non-action label keeps its title.
    const nameLabel = makeElement('SPAN', root, root, {
        text: '',
        matchesText: false,
        matchesAttribute: true,
        values: { title: 'Delete old logs' },
    });

    try {
        translateWithin(root);
        await new Promise((resolve) => setImmediate(resolve));
        mutationCallback([{ type: 'childList', addedNodes: [identity, action, nameLabel] }]);
        // A title/aria-label that repeats the visible text is never translated...
        assert.equal(identity.getAttribute('title'), 'Backups');
        // ...and a later title mutation does not let the text pass through either.
        mutationCallback([{ type: 'attributes', target: identity, attributeName: 'title' }]);
        assert.equal(identity.getAttribute('title'), 'Backups');
        // Action controls still get their action labels translated.
        assert.equal(action.getAttribute('title'), 'サーバーを削除');
        assert.equal(action.getAttribute('aria-label'), 'サーバーを削除');
        // Non-action titles keep the narrow patterns only (no action-label rewriting).
        assert.equal(nameLabel.getAttribute('title'), 'Delete old logs');
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});

test('keeps translating mutations inside an adopted modal-portal layer', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    class TestMutationObserver {
        static instances = [];

        constructor(callback) {
            this.callback = callback;
            this.targets = [];
            this.disconnected = false;
            TestMutationObserver.instances.push(this);
        }
        observe(target) {
            this.targets.push(target);
        }
        disconnect() {
            this.disconnected = true;
        }
    }
    globalThis.MutationObserver = TestMutationObserver;

    const body = {
        tagName: 'BODY',
        nodeType: 1,
        className: '',
        attributes: [],
        parentElement: null,
        matches: () => false,
    };
    const root = {
        parentElement: null,
        ownerDocument: {
            body,
            querySelectorAll: (selector) => body.querySelectorAll(selector),
        },
        contains: (element) => element === root || element.root === root,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const modalPortal = makeElement('DIV', body, root, {
        matchesText: false,
        matchesAttribute: false,
    });
    Object.assign(modalPortal, {
        id: 'modal-portal',
        parentElement: body,
        isConnected: true,
        nodeType: 1,
        querySelectorAll: () => [],
    });
    body.querySelectorAll = (selector) =>
        selector === '#modal-portal,[data-sonner-toaster]' ? [modalPortal] : [];

    try {
        const stop = translateWithin(root);
        await new Promise((resolve) => setImmediate(resolve));
        // The adopted overlay layer is claimed and observed before any dialog opens in it.
        assert.equal(TestMutationObserver.instances.length, 2);
        assert.deepEqual(TestMutationObserver.instances[1].targets, [modalPortal]);
        const portalObserver = TestMutationObserver.instances[1];

        const wrapper = makeElement('DIV', modalPortal, root, {
            matchesText: false,
            matchesAttribute: false,
        });
        const heading = makeElement('SPAN', wrapper, root, {
            text: 'Delete server',
            matchesText: true,
            matchesAttribute: false,
        });
        wrapper.querySelectorAll = (selector) =>
            selector.includes('[data-sonner-toaster]') ? [] : [heading];

        // A dialog is appended inside #modal-portal.
        portalObserver.callback([
            { type: 'childList', target: modalPortal, addedNodes: [wrapper], removedNodes: [] },
        ]);
        assert.equal(heading.textNode.nodeValue, translations[sourceKeys['Delete server']]);

        // A later update inside the dialog is still in scope even though the dialog itself
        // was never separately claimed.
        const laterHeading = makeElement('SPAN', wrapper, root, {
            text: 'New file',
            matchesText: true,
            matchesAttribute: false,
        });
        portalObserver.callback([
            {
                type: 'childList',
                target: wrapper,
                addedNodes: [laterHeading.textNode],
                removedNodes: [],
            },
        ]);
        assert.equal(laterHeading.textNode.nodeValue, translations['server.files.newFile']);
        stop();
        assert.equal(portalObserver.disconnected, true);
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});

test('stops the guest layer when a layout layer takes over', async () => {
    const originalMutationObserver = globalThis.MutationObserver;
    class TestMutationObserver {
        static instances = [];
        constructor(callback) {
            this.callback = callback;
            this.disconnected = false;
            TestMutationObserver.instances.push(this);
        }
        observe() {}
        disconnect() {
            this.disconnected = true;
        }
    }
    globalThis.MutationObserver = TestMutationObserver;

    const body = {
        tagName: 'BODY',
        nodeType: 1,
        className: '',
        attributes: [],
        parentElement: null,
        contains: (element) => element === body,
        matches: () => false,
        querySelectorAll: () => [],
    };
    const doc = { body };

    try {
        startGuestTranslation(doc);
        await new Promise((resolve) => setImmediate(resolve));
        assert.equal(TestMutationObserver.instances.length, 1);
        assert.equal(TestMutationObserver.instances[0].disconnected, false);

        stopGuestTranslation(doc);
        assert.equal(TestMutationObserver.instances[0].disconnected, true);

        // The guest layer can start again on the same document (for example after sign out).
        startGuestTranslation(doc);
        await new Promise((resolve) => setImmediate(resolve));
        assert.equal(TestMutationObserver.instances.length, 2);
        stopGuestTranslation(doc);
        assert.equal(TestMutationObserver.instances[1].disconnected, true);
    } finally {
        if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
        else globalThis.MutationObserver = originalMutationObserver;
    }
});


test('keeps embedded strong values and nested identity titles untranslated', () => {
    const p = { tagName: 'P', ancestors: [{ role: 'dialog' }] };
    // Names embedded in strong/b (delete confirmations, activity values) are never rewritten.
    assert.equal(translateTextNode('Create Server', p, { tagName: 'STRONG' }), 'Create Server');
    assert.equal(translateTextNode('New server', p, { tagName: 'B' }), 'New server');
    // Static emphasis written directly in the Panel's JSX still translates.
    assert.equal(translateTextNode('Danger!', p, { tagName: 'STRONG' }), translations[sourceKeys['Danger!']]);
    assert.equal(
        translateTextNode('All server data', p, { tagName: 'STRONG' }),
        translations[sourceKeys['All server data']],
    );
    // A nested span whose title repeats its text is an identity as well.
    assert.equal(
        translateTextNode(
            'Delete server',
            { tagName: 'P' },
            { tagName: 'SPAN', attributes: { title: 'Delete server' } },
        ),
        'Delete server',
    );
    assert.equal(
        translateTextNode('Delete server', { tagName: 'P' }, { tagName: 'SPAN' }),
        translations[sourceKeys['Delete server']],
    );
});
