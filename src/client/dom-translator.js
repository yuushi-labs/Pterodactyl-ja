import ja from '../../locales/ja.json' with { type: 'json' };
import { sourceKeys } from './source-keys.js';
import { ownsObserver, registerObserver } from './observer-registry.js';

const ALLOWED_ROLES = new Set(['alert', 'button', 'menuitem', 'option', 'status', 'tab', 'tooltip']);
const ALLOWED_TEXT_TAGS = new Set(['A', 'BUTTON', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LABEL', 'P', 'SPAN', 'SUMMARY']);
const DENIED_TAGS = new Set(['CODE', 'PRE']);
const DENIED_CLASSES = new Set([
    'code-editor',
    'codemirror',
    'cm-editor',
    'bg-terminal',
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
    'a,button,h1,h2,h3,h4,h5,h6,label,option,p,summary,[role="alert"],[role="button"],[role="menuitem"],[role="option"],[role="status"],[role="tab"],[role="tooltip"]';
const PORTAL_SELECTOR = '[role="dialog"],[role="tooltip"]';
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

const PAGINATION_UNITS = new Map([
    ['allocations', 'allocations'],
    ['API keys', 'apiKeys'],
    ['database hosts', 'databaseHosts'],
    ['databases', 'databases'],
    ['locations', 'locations'],
    ['mounts', 'mounts'],
    ['nodes', 'nodes'],
    ['servers', 'servers'],
    ['tags', 'tags'],
    ['users', 'users'],
]);

const VALIDATION_FIELDS = new Map([
    ['database name', translations['server.databases.name']],
    ['directory name', translations['server.files.name']],
    ['email', translations['auth.email']],
    ['name', translations['account.name']],
    ['password', translations['auth.password']],
    ['server name', translations['server.settings.serverName']],
    ['user email', translations['server.users.email']],
]);
const VALIDATION_UNITS = new Map([
    ['characters', translations['dynamic.validation.units.characters']],
    ['character', translations['dynamic.validation.units.characters']],
    ['kilobytes', translations['dynamic.validation.units.kilobytes']],
    ['kilobyte', translations['dynamic.validation.units.kilobytes']],
]);

function dynamicTranslation(source, target, attribute) {
    if (attribute === null) {
        const tag = String(target.tagName).toUpperCase();
        const isMessage = target.role === 'alert' || tag === 'P';
        if (!isMessage) return null;

        const allocationSummary = source.match(
            /^You are currently using (\d+) of (\d+) allowed allocations for this server\.$/,
        );
        if (allocationSummary && tag === 'P') {
            return translations['dynamic.network.allocations']
                .replace('{{used}}', allocationSummary[1])
                .replace('{{limit}}', allocationSummary[2]);
        }

        const required = source.match(/^The (.+) field is required\.$/);
        if (required) {
            const field = VALIDATION_FIELDS.get(required[1].toLowerCase());
            if (field) {
                return translations['dynamic.validation.required'].replace('{{field}}', field);
            }
        }

        const limited = source.match(
            /^The (.+) (may not be greater than|must be at least) (\d+)(?: (characters?|kilobytes?))?\.$/,
        );
        if (limited) {
            const field = VALIDATION_FIELDS.get(limited[1].toLowerCase());
            if (field) {
                const template =
                    limited[2] === 'may not be greater than'
                        ? translations['dynamic.validation.max']
                        : translations['dynamic.validation.min'];
                return template
                    .replace('{{field}}', field)
                    .replace('{{limit}}', limited[3])
                    .replace('{{unit}}', VALIDATION_UNITS.get(limited[4]?.toLowerCase()) ?? '');
            }
        }

        if (source === 'The email must be a valid email address.') {
            return translations['validation.email'];
        }
        if (source === 'The password confirmation does not match.') {
            return translations['validation.confirmed'];
        }

        return null;
    }
    if (attribute === 'text' && target.role === 'tooltip') {
        const upload = source.match(/^(\d+) files are uploading, click to view$/);
        if (upload) {
            return translations['dynamic.files.uploading'].replace('{{count}}', upload[1]);
        }
    }
    if (attribute !== 'aria-label') return null;

    const page = source.match(/^Page (\d+) of (\d+)$/);
    if (page && String(target.tagName).toUpperCase() === 'SPAN') {
        return translations['dynamic.pagination.page']
            .replace('{{current}}', page[1])
            .replace('{{total}}', page[2]);
    }

    const showing = source.match(/^Showing (\d+) to (\d+) of (\d+) (.+)$/);
    const unit = showing && PAGINATION_UNITS.get(showing[4]);
    if (showing && String(target.tagName).toUpperCase() === 'P' && unit) {
        return translations['dynamic.pagination.label']
            .replace('{{item}}', translations[`dynamic.pagination.units.${unit}`])
            .replace('{{start}}', showing[1])
            .replace('{{end}}', showing[2])
            .replace('{{total}}', showing[3]);
    }

    return null;
}

function translatePaginationText(element, descriptor) {
    const label = element.getAttribute('aria-label');
    if (!label) return false;

    const accessible = label.match(/^Showing (\d+) to (\d+) of (\d+) (.+)$/);
    const visible = element.textContent?.match(/^Showing (\d+)–(\d+) of (\d+) (.+)$/);
    if (
        !accessible ||
        !visible ||
        String(descriptor.tagName).toUpperCase() !== 'P' ||
        !PAGINATION_UNITS.has(accessible[4]) ||
        accessible[1] !== visible[1] ||
        accessible[2] !== visible[2] ||
        accessible[3] !== visible[3] ||
        accessible[4] !== visible[4]
    ) {
        return false;
    }

    const walker = element.ownerDocument.createTreeWalker(element, 4);
    let node;
    while ((node = walker.nextNode())) {
        const value = node.nodeValue ?? '';
        const text = value.trim();
        if (text === 'Showing') {
            node.nodeValue = `${value.match(/^\s*/)?.[0] ?? ''}${translations['dynamic.pagination.showing']}${value.match(/\s*$/)?.[0] ?? ''}`;
        } else if (text === '–') {
            node.nodeValue = translations['dynamic.pagination.range'];
        } else if (text === 'of') {
            node.nodeValue = `${value.match(/^\s*/)?.[0] ?? ''}${translations['dynamic.pagination.totalSeparator']}${value.match(/\s*$/)?.[0] ?? ''}`;
        } else if (text === accessible[4]) {
            node.nodeValue = `${value.match(/^\s*/)?.[0] ?? ''}${translations['dynamic.pagination.countUnit']}${value.match(/\s*$/)?.[0] ?? ''}`;
        }
    }

    return true;
}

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
            (tag === 'A' && /\/server\//i.test(attributes.href ?? '')) ||
            element.isContentEditable === true ||
            classes.some((name) => DENIED_CLASSES.has(name)) ||
            Object.keys(attributes).some((name) => FORBIDDEN_ATTRIBUTE_NAMES.has(name.toLowerCase()))
        );
    });
}

function allowsTarget(target, attribute) {
    const tag = String(target.tagName ?? '').toUpperCase();
    const role = target.role;
    if (attribute === 'placeholder') {
        const attributes = target.attributes ?? {};
        return (
            (tag === 'INPUT' || tag === 'TEXTAREA') &&
            !Object.keys(attributes).some((name) => name.toLowerCase() === 'name')
        );
    }
    if (attribute === 'aria-label') {
        return (
            ['INPUT', 'TEXTAREA'].includes(tag) ||
            ALLOWED_TEXT_TAGS.has(tag) ||
            ALLOWED_ROLES.has(role)
        );
    }
    if (attribute === 'title') {
        return ['BUTTON', 'INPUT', 'SPAN', 'TEXTAREA'].includes(tag) || ALLOWED_ROLES.has(role);
    }
    return (
        ALLOWED_TEXT_TAGS.has(tag) ||
        ALLOWED_ROLES.has(role) ||
        (['H1', 'H2', 'H3', 'P'].includes(tag) &&
            (target.ancestors ?? []).some((ancestor) => ancestor.role === 'dialog'))
    );
}

export function translateLabel(source, target, attribute = null) {
    if (typeof source !== 'string' || !target || hasDeniedAncestor(target)) {
        return source;
    }
    const trimmed = source.trim();
    const dynamic = dynamicTranslation(trimmed, target, attribute);
    if (dynamic) {
        return `${source.match(/^\s*/)?.[0] ?? ''}${dynamic}${source.match(/\s*$/)?.[0] ?? ''}`;
    }
    if (!allowsTarget(target, attribute)) return source;
    const key = sourceKeys[trimmed];
    const translated = key && translations[key];
    if (!translated) return source;
    return `${source.match(/^\s*/)?.[0] ?? ''}${translated}${source.match(/\s*$/)?.[0] ?? ''}`;
}

export function translateTextNode(source, target, textParent) {
    if (!textParent || hasDeniedAncestor(textParent)) return source;
    return translateLabel(source, target, target.role === 'tooltip' ? 'text' : null);
}

function translateTextElement(element, root) {
    const descriptor = descriptorFor(element, root);
    if (hasDeniedAncestor(descriptor)) return;
    if (translatePaginationText(element, descriptor)) return;

    const walker = element.ownerDocument.createTreeWalker(element, 4);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
        if (node.nodeValue?.trim()) textNodes.push(node);
    }
    for (const textNode of textNodes) {
        const textParent = descriptorFor(textNode.parentElement, root);
        const translated = translateTextNode(textNode.nodeValue, descriptor, textParent);
        if (translated !== textNode.nodeValue) textNode.nodeValue = translated;
    }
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

function isWithinTranslationScope(element, root) {
    return Boolean(root.contains?.(element) || element.closest?.(PORTAL_SELECTOR));
}

function translatePortals(subtree, root) {
    if (subtree.matches?.(PORTAL_SELECTOR)) translate(subtree, root);
    for (const portal of subtree.querySelectorAll?.(PORTAL_SELECTOR) ?? []) {
        translate(portal, root);
    }
}

function translate(subtree, root = subtree) {
    const candidates = subtree.querySelectorAll(`${TEXT_SELECTOR},${ATTRIBUTE_SELECTOR}`);
    if (subtree.matches?.(`${TEXT_SELECTOR},${ATTRIBUTE_SELECTOR}`)) {
        if (subtree.matches(TEXT_SELECTOR)) translateTextElement(subtree, root);
        if (subtree.matches(ATTRIBUTE_SELECTOR)) translateAttributes(subtree, root);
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
                if (isWithinTranslationScope(record.target, root)) translateAttributes(record.target, root);
            } else if (record.type === 'characterData') {
                const target = record.target.parentElement?.closest(TEXT_SELECTOR);
                if (target && isWithinTranslationScope(target, root)) translateTextElement(target, root);
            } else {
                for (const node of record.addedNodes) {
                    const changedElement = node.nodeType === 1 ? node : node.parentElement;
                    if (!changedElement) continue;
                    if (node.nodeType === 1 && isWithinTranslationScope(node, root)) translate(node, root);
                    if (node.nodeType === 1) translatePortals(node, root);
                    const target = changedElement.closest(TEXT_SELECTOR);
                    if (target && isWithinTranslationScope(target, root)) translateTextElement(target, root);
                }
            }
        }
    });
    return registerObserver(root, observer, () => {
        const observeTarget = root.ownerDocument?.body ?? root;
        observer.observe(observeTarget, {
            attributes: true,
            attributeFilter: OBSERVED_ATTRIBUTES,
            characterData: true,
            childList: true,
            subtree: true,
        });
        queueMicrotask(() => {
            if (!ownsObserver(root, observer)) return;
            translate(root);
            if (observeTarget !== root) translatePortals(observeTarget, root);
        });
    });
}
