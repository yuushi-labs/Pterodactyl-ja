import test from 'node:test';
import assert from 'node:assert/strict';
import {
    translations,
    translateLabel,
    translateTextNode,
    translateWithin,
} from '../src/client/dom-translator.js';

const button = { tagName: 'BUTTON' };

test('loads a non-empty Japanese dictionary', () => {
    assert.ok(Object.keys(translations).length > 0);
    assert.ok(Object.values(translations).every((value) => typeof value === 'string' && value.length > 0));
    assert.equal(translateLabel('Sign in', button), translations['auth.signIn']);
});

test('keeps unknown and non-allowlisted text in English', () => {
    assert.equal(translateLabel('A newly added label', button), 'A newly added label');
    assert.equal(translateLabel('Sign in', { tagName: 'SPAN' }), 'Sign in');
});

test('translates dialog headings but only inside dialogs', () => {
    const heading = {
        tagName: 'H2',
        ancestors: [{ tagName: 'DIV', role: 'dialog' }],
    };
    const outsideHeading = { tagName: 'H2' };

    assert.equal(translateLabel('New File', heading), translations['server.files.newFile']);
    assert.equal(translateLabel('New File', outsideHeading), 'New File');
});

test('leaves native option text unchanged to preserve implicit form values', () => {
    assert.equal(translateLabel('Files', { tagName: 'OPTION' }), 'Files');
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
});

test('translates safe placeholders but never input values', () => {
    assert.equal(
        translateLabel('Search servers', { tagName: 'INPUT' }, 'placeholder'),
        translations['dashboard.search'],
    );
    assert.equal(translateLabel('Search servers', { tagName: 'INPUT' }, 'value'), 'Search servers');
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

function makeWalker(textNode) {
    let visited = false;
    return {
        nextNode() {
            if (visited || !textNode?.nodeValue.trim()) return null;
            visited = true;
            return textNode;
        },
    };
}

function makeElement(tagName, parentElement, root, { text, matchesText, matchesAttribute }) {
    const textNode = { nodeValue: text, parentElement: null };
    const attributes = [];
    const element = {
        tagName,
        nodeType: 1,
        className: '',
        attributes,
        parentElement,
        root,
        ownerDocument: { createTreeWalker: () => makeWalker(textNode) },
        textNode,
        get isContentEditable() {
            return false;
        },
        getAttribute(name) {
            return this.values?.[name] ?? (name === 'role' ? null : null);
        },
        setAttribute(name, value) {
            this.values ??= {};
            this.values[name] = value;
        },
        matches(selector) {
            if (selector === '[placeholder],[aria-label],[title]') return matchesAttribute;
            if (selector.startsWith('button,label')) return matchesText;
            if (selector.includes('[placeholder]')) return matchesText || matchesAttribute;
            return false;
        },
        querySelectorAll: () => [],
        closest(selector) {
            if (this.matches(selector)) return this;
            return parentElement?.closest?.(selector) ?? null;
        },
    };
    textNode.parentElement = element;
    return element;
}

function makeButton(text, parentElement, root) {
    return makeElement('BUTTON', parentElement, root, {
        text,
        matchesText: true,
        matchesAttribute: false,
    });
}
