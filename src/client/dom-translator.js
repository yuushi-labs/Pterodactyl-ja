import ja from '../../locales/ja.json' with { type: 'json' };
import { sourceKeys } from './source-keys.js';
import { ownsObserver, registerObserver } from './observer-registry.js';

const ALLOWED_ROLES = new Set(['alert', 'button', 'menuitem', 'option', 'status', 'tab', 'tooltip']);
const ALLOWED_TEXT_TAGS = new Set(['A', 'BUTTON', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LABEL', 'P', 'SPAN', 'SUMMARY', 'TH']);
// Native <option> text is the implicit form value, so the whole subtree stays
// in English just like code and preformatted content.
const DENIED_TAGS = new Set(['CODE', 'OPTION', 'PRE']);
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
    'a,button,h1,h2,h3,h4,h5,h6,label,option,p,summary,th,[role="alert"],[role="button"],[role="menuitem"],[role="option"],[role="status"],[role="tab"],[role="tooltip"]';
const PORTAL_SELECTOR = '[role="dialog"],[role="tooltip"]';
const ATTRIBUTE_SELECTOR = '[placeholder],[aria-label],[title]';
const OBSERVED_ATTRIBUTES = ['placeholder', 'aria-label', 'title'];
// Server file-manager links carry the file or directory path in the hash;
// their text and aria-label are user-supplied names, never interface copy.
const SERVER_FILE_LINK = /^\/server\/[^/]+(?:\/files(?:\/edit)?)?\/?#/i;
const FORBIDDEN_ATTRIBUTE_NAMES = new Set([
    'data-identity',
    'data-file-name',
    'data-file-path',
    'data-server-name',
    'data-username',
    'data-user-name',
]);

export const translations = Object.freeze({ ...ja });

// Generic single words that also occur as user-supplied names or in unrelated
// copy. Only translate them in unambiguously labelled interface contexts.
const CONTEXT_RESTRICTED_SOURCES = new Set(['Action', 'Address', 'Node', 'Size', 'Stops']);
const CONTEXT_RESTRICTED_TAGS = new Set([
    'BUTTON',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'LABEL',
    'SUMMARY',
    'TH',
]);
// Status words are rendered as standalone prose in the Panel.
const PROSE_SINGLE_WORDS = new Set(['Offline', 'Running', 'Starting', 'Stopping', 'Unlimited']);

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
            return field
                ? translations['dynamic.validation.required'].replace('{{field}}', field)
                : translations['dynamic.validation.requiredGeneric'];
        }

        const limited = source.match(
            /^The (.+) (may not be greater than|must be at least) (\d+)(?: (characters?|kilobytes?))?\.$/,
        );
        if (limited) {
            const field = VALIDATION_FIELDS.get(limited[1].toLowerCase());
            const unit = VALIDATION_UNITS.get(limited[4]?.toLowerCase()) ?? '';
            if (!field) {
                const generic =
                    limited[2] === 'may not be greater than'
                        ? translations['dynamic.validation.maxGeneric']
                        : translations['dynamic.validation.minGeneric'];
                return generic.replace('{{limit}}', limited[3]).replace('{{unit}}', unit);
            }
            const template =
                limited[2] === 'may not be greater than'
                    ? translations['dynamic.validation.max']
                    : translations['dynamic.validation.min'];
            return template
                .replace('{{field}}', field)
                .replace('{{limit}}', limited[3])
                .replace('{{unit}}', unit);
        }

        if (/^The .+ must be a valid email address\.$/.test(source)) {
            return translations['validation.email'];
        }
        if (/^The .+ confirmation does not match\.$/.test(source)) {
            return translations['validation.confirmed'];
        }
        const invalidFormat = source.match(/^The (.+) format is invalid\.$/);
        if (invalidFormat) {
            const field = VALIDATION_FIELDS.get(invalidFormat[1].toLowerCase());
            return field
                ? translations['dynamic.validation.format'].replace('{{field}}', field)
                : translations['dynamic.validation.formatGeneric'];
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

    // The aria-label may already have been translated by an earlier record in
    // the same mutation batch; recognise that form too so the visible range
    // does not stay in English.
    let accessible = label.match(/^Showing (\d+) to (\d+) of (\d+) (.+)$/);
    if (!accessible) {
        const translated = label.match(/^(.+)：全(\d+)件中(\d+)～(\d+)件を表示$/);
        const unit = translated && [...PAGINATION_UNITS].find(
            ([, key]) => translations[`dynamic.pagination.units.${key}`] === translated[1],
        )?.[0];
        if (translated && unit) {
            accessible = [label, translated[3], translated[4], translated[2], unit];
        }
    }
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
        const href = attributes.href ?? '';
        return (
            DENIED_TAGS.has(tag) ||
            (tag === 'A' && (/^\/server\/[^/]+\/?$/i.test(href) || SERVER_FILE_LINK.test(href))) ||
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
        const isNavigationLink =
            tag === 'A' &&
            (target.ancestors ?? []).some(
                (ancestor) =>
                    String(ancestor.tagName ?? '').toUpperCase() === 'NAV' ||
                    ancestor.role === 'navigation',
            );
        return (
            ['BUTTON', 'INPUT', 'SPAN', 'TEXTAREA'].includes(tag) ||
            ALLOWED_ROLES.has(role) ||
            isNavigationLink
        );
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
    if (attribute === null) {
        const tag = String(target.tagName ?? '').toUpperCase();
        const inInterfaceContext =
            /^\/server\/[^/]+\/.+/.test(target.attributes?.href ?? '') ||
            (target.ancestors ?? []).some(
                (ancestor) =>
                    String(ancestor.tagName ?? '').toUpperCase() === 'NAV' ||
                    ancestor.role === 'navigation' ||
                    ancestor.role === 'dialog' ||
                    /^\/server\/[^/]+\/.+/.test(ancestor.attributes?.href ?? ''),
            );
        if (
            CONTEXT_RESTRICTED_SOURCES.has(trimmed) &&
            !CONTEXT_RESTRICTED_TAGS.has(tag) &&
            !ALLOWED_ROLES.has(target.role) &&
            !inInterfaceContext
        ) {
            return source;
        }
        // A lone dictionary word in a paragraph or link is as likely to be a
        // user-supplied name as interface copy; require a navigation/dialog
        // context (status words excepted).
        if (
            (tag === 'P' || (tag === 'A' && target.role !== 'button')) &&
            !trimmed.includes(' ') &&
            !PROSE_SINGLE_WORDS.has(trimmed) &&
            !inInterfaceContext
        ) {
            return source;
        }
    }
    const key = sourceKeys[trimmed];
    const translated = key && translations[key];
    if (!translated) return source;
    // Inline fragments: Japanese punctuation/continuations do not take the
    // separating spaces the English fragments needed.
    const leading = /^[場合にをがは、。]/.test(translated) ? '' : (source.match(/^\s*/)?.[0] ?? '');
    const trailing = /[：、]$/.test(translated) ? '' : (source.match(/\s*$/)?.[0] ?? '');
    return `${leading}${translated}${trailing}`;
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

// Portals (dialogs/tooltips) render outside the layout root, directly under
// <body>. Only portals appended to <body> while this root is active are
// claimed for translation; pre-existing or unrelated page dialogs are left
// alone, and a portal claimed by one root is not processed by a sibling root.
const claimedPortals = new WeakMap();
const claimsByRoot = new WeakMap();
const rootReferences = new WeakMap();
const portalMapsByRoot = new WeakMap();
const OBSERVED_OPTIONS = {
    attributes: true,
    attributeFilter: OBSERVED_ATTRIBUTES,
    characterData: true,
    childList: true,
    subtree: true,
};

function portalOf(element) {
    return element?.closest?.(PORTAL_SELECTOR) ?? null;
}

function isWithinTranslationScope(element, root) {
    if (root.contains?.(element)) return true;
    const portal = portalOf(element);
    return Boolean(portal && claimedPortals.get(portal) === root);
}

function portalsIn(node) {
    const portals = [];
    if (node.matches?.(PORTAL_SELECTOR)) portals.push(node);
    for (const portal of node.querySelectorAll?.(PORTAL_SELECTOR) ?? []) portals.push(portal);
    return portals;
}

function claimPortals(addedNode, root) {
    const body = root.ownerDocument?.body;
    // Only nodes appended directly to <body> are portal hosts; anything added
    // inside an existing page container is out of scope.
    if (!body || addedNode.parentElement !== body) return [];
    return portalsIn(addedNode).filter((portal) => {
        const owner = claimedPortals.get(portal);
        if (owner && owner !== root) return false;
        claimedPortals.set(portal, root);
        if (!claimsByRoot.has(root)) claimsByRoot.set(root, new Set());
        claimsByRoot.get(root).add(portal);
        return true;
    });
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
    const body = root.ownerDocument?.body ?? null;
    const maps = portalMapsFor(root);

    function observePortal(portal, host) {
        if (host && host !== portal) {
            // A portal rendered inside a body-level host is not removed from
            // <body> directly; watch the host's child list for its removal.
            maps.portalHosts.set(portal, host);
            if (!maps.hosts.has(host)) {
                const hostObserver = new MutationObserver(handleRecords);
                hostObserver.observe(host, { childList: true, subtree: true });
                maps.hosts.set(host, hostObserver);
            }
        }
        if (maps.portals.has(portal)) return;
        const portalObserver = new MutationObserver(handleRecords);
        portalObserver.observe(portal, OBSERVED_OPTIONS);
        maps.portals.set(portal, portalObserver);
    }

    function releasePortals(portals) {
        for (const portal of portals) {
            if (claimedPortals.get(portal) !== root) continue;
            // A portal re-inserted later in the same mutation batch is still connected.
            if (portal.isConnected !== false) continue;
            claimedPortals.delete(portal);
            claimsByRoot.get(root)?.delete(portal);
            maps.portals.get(portal)?.disconnect();
            maps.portals.delete(portal);
            const host = maps.portalHosts.get(portal);
            maps.portalHosts.delete(portal);
            if (host && ![...maps.portalHosts.values()].includes(host)) {
                maps.hosts.get(host)?.disconnect();
                maps.hosts.delete(host);
            }
        }
    }

    function handleRecords(records) {
        const removedPortals = [];
        for (const record of records) {
            if (record.type === 'childList') {
                for (const node of record.removedNodes ?? []) {
                    if (node.nodeType === 1) removedPortals.push(...portalsIn(node));
                }
            }
            if (record.type === 'childList' && body && body !== root && record.target === body) {
                // The <body> observer watches direct children only, so these
                // are portal hosts added to the page.
                for (const node of record.addedNodes ?? []) {
                    if (node.nodeType !== 1) continue;
                    for (const portal of claimPortals(node, root)) {
                        observePortal(portal, node);
                        translate(portal, root);
                    }
                }
                continue;
            }
            if (record.type === 'attributes') {
                if (isWithinTranslationScope(record.target, root)) {
                    // Visible pagination text first: it is recognised via the
                    // still-English aria-label before that label is replaced.
                    if (record.target.matches?.(TEXT_SELECTOR)) {
                        translateTextElement(record.target, root);
                    }
                    translateAttributes(record.target, root);
                }
            } else if (record.type === 'characterData') {
                const target = record.target.parentElement?.closest(TEXT_SELECTOR);
                if (target && isWithinTranslationScope(target, root)) translateTextElement(target, root);
            } else {
                for (const node of record.addedNodes) {
                    const changedElement = node.nodeType === 1 ? node : node.parentElement;
                    if (!changedElement) continue;
                    if (node.nodeType === 1 && isWithinTranslationScope(node, root)) translate(node, root);
                    const target = changedElement.closest(TEXT_SELECTOR);
                    if (target && isWithinTranslationScope(target, root)) translateTextElement(target, root);
                }
            }
        }
        if (removedPortals.length) releasePortals(removedPortals);
    }

    const observer = new MutationObserver(handleRecords);
    rootReferences.set(root, (rootReferences.get(root) ?? 0) + 1);
    const stop = registerObserver(root, observer, () => {
        // The root subtree is watched directly. Portals live directly under
        // <body>, so <body> is only observed for direct child changes (no
        // subtree or attributes), keeping unrelated page work out of scope.
        observer.observe(root, OBSERVED_OPTIONS);
        if (body && body !== root) observer.observe(body, { childList: true });
        queueMicrotask(() => {
            if (!ownsObserver(root, observer)) return;
            translate(root);
        });
    });
    return () => {
        stop();
        const references = (rootReferences.get(root) ?? 1) - 1;
        rootReferences.set(root, references);
        if (references <= 0) {
            for (const portal of claimsByRoot.get(root) ?? []) {
                if (claimedPortals.get(portal) === root) claimedPortals.delete(portal);
            }
            claimsByRoot.delete(root);
            for (const portalObserver of maps.portals.values()) portalObserver.disconnect();
            maps.portals.clear();
            for (const hostObserver of maps.hosts.values()) hostObserver.disconnect();
            maps.hosts.clear();
            maps.portalHosts.clear();
            portalMapsByRoot.delete(root);
        }
    };
}

function portalMapsFor(root) {
    let maps = portalMapsByRoot.get(root);
    if (!maps) {
        // Shared per root so the final release cleans up observers created by
        // any earlier registration of the same root.
        maps = { portals: new Map(), hosts: new Map(), portalHosts: new Map() };
        portalMapsByRoot.set(root, maps);
    }
    return maps;
}
