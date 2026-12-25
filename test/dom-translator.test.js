import test from 'node:test';
import assert from 'node:assert/strict';
import {
    translations,
    translateLabel,
    translateTextNode,
    translateWithin,
} from '../src/client/dom-translator.js';
import { sourceKeys } from '../src/client/source-keys.js';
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
        selector === '[role="dialog"],[role="tooltip"]' ? [] : [heading];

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
        selector === '[role="dialog"],[role="tooltip"]' ? [] : [foreignHeading];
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
        selector === '[role="dialog"],[role="tooltip"]' ? [] : [heading];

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
        selector === '[role="dialog"],[role="tooltip"]' ? [] : [heading];
    const host = {
        tagName: 'DIV',
        nodeType: 1,
        className: '',
        attributes: [],
        parentElement: body,
        matches: () => false,
        querySelectorAll: (selector) => (selector === '[role="dialog"],[role="tooltip"]' ? [dialog] : []),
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
        selector === '[role="dialog"],[role="tooltip"]' ? [] : [heading];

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
            if (selector === '[role="dialog"],[role="tooltip"]') {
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
