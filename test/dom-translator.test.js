import test from 'node:test';
import assert from 'node:assert/strict';
import { translations, translateLabel } from '../src/client/dom-translator.js';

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

test('does not translate console output or code editor content', () => {
    const terminalOutput = {
        tagName: 'SPAN',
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
