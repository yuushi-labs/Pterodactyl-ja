import ja from '../../locales/ja.json' with { type: 'json' };
import { sourceKeys } from './source-keys.js';
import { ownsObserver, registerObserver } from './observer-registry.js';

const ALLOWED_ROLES = new Set(['alert', 'button', 'menuitem', 'option', 'status', 'tab']);
const ALLOWED_TEXT_TAGS = new Set(['BUTTON', 'LABEL', 'OPTION', 'SUMMARY']);
const DENIED_TAGS = new Set(['CODE', 'PRE']);
const DENIED_CLASSES = new Set([
    'code-editor',
    'codemirror',
    'cm-editor',
    'file-name',
    'file-path',
    'filename',
    'filepath',
    'monaco-editor',
    'server-name',
    'terminal',
    'username',
    'user-name',
    'xterm',
]);
const TEXT_SELECTOR =
    'button,label,option,summary,[role="alert"],[role="button"],[role="menuitem"],[role="option"],[role="status"],[role="tab"],nav a,[role="navigation"] a,[role="dialog"] h1,[role="dialog"] h2,[role="dialog"] h3,[role="dialog"] p';
const ATTRIBUTE_SELECTOR = '[placeholder],[aria-label],[title]';
const OBSERVED_ATTRIBUTES = ['placeholder', 'aria-label', 'title'];
const FORBIDDEN_ATTRIBUTE_NAMES = new Set([
    'data-file-name',
    'data-file-path',
    'data-server-name',
    'data-username',
    'data-user-name',
]);

export const translations = Object.freeze({ ...ja });

function descriptorFor(element, root) {
    const ancestors = [];
    let parent = element.parentElement;
    while (parent && parent !== root.parentElement) {
        ancestors.push(describe(parent));
        if (parent === root) break;
        parent = parent.parentElement;
    }
    return { ...describe(element), ancestors };
}

function describe(element) {
    const attributes = {};
    for (const attribute of element.attributes ?? []) {
        attributes[attribute.name.toLowerCase()] = attribute.value;
    }
    return {
        tagName: element.tagName,
        role: element.getAttribute?.('role'),
        className: typeof element.className === 'string' ? element.className : '',
        attributes,
        isContentEditable: element.isContentEditable,
    };
}

function hasDeniedAncestor(target) {
    return [target, ...(target.ancestors ?? [])].some((element) => {
        const tag = String(element.tagName ?? '').toUpperCase();
        const classes = String(element.className ?? '').toLowerCase().split(/\s+/);
        const attributes = element.attributes ?? {};
        return (
            DENIED_TAGS.has(tag) ||
            element.isContentEditable === true ||
            classes.some((name) => DENIED_CLASSES.has(name)) ||
            Object.keys(attributes).some((name) => FORBIDDEN_ATTRIBUTE_NAMES.has(name.toLowerCase()))
        );
    });
}

function isNavigationLink(target) {
    const tag = String(target.tagName ?? '').toUpperCase();
    return (
        tag === 'A' &&
        (target.ancestors ?? []).some(
            (ancestor) =>
                String(ancestor.tagName ?? '').toUpperCase() === 'NAV' ||
                ancestor.role === 'navigation',
        )
    );
}

function allowsTarget(target, attribute) {
    const tag = String(target.tagName ?? '').toUpperCase();
    const role = target.role;
    if (attribute === 'placeholder') return tag === 'INPUT' || tag === 'TEXTAREA';
    if (attribute === 'aria-label') {
        return ALLOWED_TEXT_TAGS.has(tag) || ALLOWED_ROLES.has(role) || isNavigationLink(target);
    }
    if (attribute === 'title') {
        return tag === 'BUTTON' || ALLOWED_ROLES.has(role) || isNavigationLink(target);
    }
    return (
        ALLOWED_TEXT_TAGS.has(tag) ||
        ALLOWED_ROLES.has(role) ||
        isNavigationLink(target) ||
        (String(target.tagName ?? '').toUpperCase() === 'P' &&
            (target.ancestors ?? []).some((ancestor) => ancestor.role === 'dialog'))
    );
}

export function translateLabel(source, target, attribute = null) {
    if (typeof source !== 'string' || !target || hasDeniedAncestor(target) || !allowsTarget(target, attribute)) {
        return source;
    }
    const key = sourceKeys[source.trim()];
    const translated = key && translations[key];
    if (!translated) return source;
    return `${source.match(/^\s*/)?.[0] ?? ''}${translated}${source.match(/\s*$/)?.[0] ?? ''}`;
}

function translateTextElement(element, root) {
    const descriptor = descriptorFor(element, root);
    if (hasDeniedAncestor(descriptor)) return;

    const walker = element.ownerDocument.createTreeWalker(element, 4);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
        if (node.nodeValue?.trim()) textNodes.push(node);
    }
    if (textNodes.length !== 1) return;

    const translated = translateLabel(textNodes[0].nodeValue, descriptor);
    if (translated !== textNodes[0].nodeValue) textNodes[0].nodeValue = translated;
}

function translateAttributes(element, root) {
    const descriptor = descriptorFor(element, root);
    if (hasDeniedAncestor(descriptor)) return;
    for (const attribute of OBSERVED_ATTRIBUTES) {
        const value = element.getAttribute(attribute);
        if (value === null) continue;
        const translated = translateLabel(value, descriptor, attribute);
        if (translated !== value) element.setAttribute(attribute, translated);
    }
}

function translate(root) {
    const candidates = root.querySelectorAll(`${TEXT_SELECTOR},${ATTRIBUTE_SELECTOR}`);
    if (root.matches?.(`${TEXT_SELECTOR},${ATTRIBUTE_SELECTOR}`)) {
        if (root.matches(TEXT_SELECTOR)) translateTextElement(root, root);
        if (root.matches(ATTRIBUTE_SELECTOR)) translateAttributes(root, root);
    }
    for (const element of candidates) {
        if (element.matches(TEXT_SELECTOR)) translateTextElement(element, root);
        if (element.matches(ATTRIBUTE_SELECTOR)) translateAttributes(element, root);
    }
}

export function translateWithin(root) {
    const observer = new MutationObserver((records) => {
        for (const record of records) {
            if (record.type === 'attributes') {
                translateAttributes(record.target, root);
            } else if (record.type === 'characterData') {
                const target = record.target.parentElement?.closest(TEXT_SELECTOR);
                if (target && root.contains(target)) translateTextElement(target, root);
            } else {
                for (const node of record.addedNodes) {
                    if (node.nodeType === 1) translate(node, root);
                    else if (node.nodeType === 3) {
                        const target = node.parentElement?.closest(TEXT_SELECTOR);
                        if (target && root.contains(target)) translateTextElement(target, root);
                    }
                }
            }
        }
    });
    return registerObserver(root, observer, () => {
        observer.observe(root, {
            attributes: true,
            attributeFilter: OBSERVED_ATTRIBUTES,
            characterData: true,
            childList: true,
            subtree: true,
        });
        queueMicrotask(() => {
            if (ownsObserver(root, observer)) translate(root);
        });
    });
}
