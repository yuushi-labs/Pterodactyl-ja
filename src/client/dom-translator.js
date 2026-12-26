import ja from '../../locales/ja.json' with { type: 'json' };
import { sourceKeys } from './source-keys.js';
import { ownsObserver, registerObserver } from './observer-registry.js';

const ALLOWED_ROLES = new Set(['alert', 'button', 'menuitem', 'option', 'status', 'tab', 'tooltip']);
const ALLOWED_TEXT_TAGS = new Set([
    'A',
    'BUTTON',
    'CAPTION',
    'DD',
    'DT',
    'FIGCAPTION',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'LABEL',
    'P',
    'SPAN',
    'SUMMARY',
    'TH',
]);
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
    'font-mono',
    'monaco-editor',
    'server-name',
    'terminal',
    'username',
    'user-name',
    'xterm',
]);
const TEXT_SELECTOR =
    'a,button,caption,dd,dt,h1,h2,h3,h4,h5,h6,label,option,p,summary,th,[role="alert"],[role="button"],[role="menuitem"],[role="option"],[role="status"],[role="tab"],[role="tooltip"]';
// Dialogs, menus, combobox lists and the toast layer render outside the layout root.
// `#modal-portal` is the page's own overlay layer and `[data-sonner-toaster]` is the
// panel's toast container; both exist for the whole session and are adopted at startup.
const PORTAL_SELECTOR =
    '[role="dialog"],[role="tooltip"],[role="menu"],[role="listbox"],[data-sonner-toaster],#modal-portal';
const PERSISTENT_LAYER_SELECTOR = '#modal-portal,[data-sonner-toaster]';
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
    'CAPTION',
    'DD',
    'DT',
    'FIGCAPTION',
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
const PROSE_SINGLE_WORDS = new Set([
    'Checking',
    'Failed',
    'Inactive',
    'Offline',
    'Online',
    'Processing',
    'Running',
    'Starting',
    'Stopping',
    'Suspended',
    'Unlimited',
]);

const PAGINATION_UNITS = new Map([
    ['allocations', 'allocations'],
    ['API keys', 'apiKeys'],
    ['database hosts', 'databaseHosts'],
    ['databases', 'databases'],
    ['eggs', 'eggs'],
    ['extensions', 'extensions'],
    ['locations', 'locations'],
    ['mounts', 'mounts'],
    ['nodes', 'nodes'],
    ['servers', 'servers'],
    ['tags', 'tags'],
    ['themes', 'themes'],
    ['users', 'users'],
]);

const VALIDATION_FIELDS = new Map([
    ['backup name', translations['dynamic.validation.fields.backupName']],
    ['cpu', translations['dynamic.validation.fields.cpu']],
    ['database host', translations['dynamic.validation.fields.databaseHost']],
    ['database name', translations['server.databases.name']],
    ['description', translations['dynamic.validation.fields.description']],
    ['directory name', translations['server.files.name']],
    ['disk', translations['dynamic.validation.fields.disk']],
    ['docker image', translations['dynamic.validation.fields.dockerImage']],
    ['email', translations['auth.email']],
    ['first name', translations['dynamic.validation.fields.firstName']],
    ['fqdn', translations['dynamic.validation.fields.fqdn']],
    ['host', translations['dynamic.validation.fields.host']],
    ['hostname', translations['dynamic.validation.fields.host']],
    ['identifier', translations['dynamic.validation.fields.identifier']],
    ['key name', translations['dynamic.validation.fields.keyName']],
    ['last name', translations['dynamic.validation.fields.lastName']],
    ['memory', translations['dynamic.validation.fields.memory']],
    ['name', translations['account.name']],
    ['password', translations['auth.password']],
    ['payload', translations['dynamic.validation.fields.payload']],
    ['port', translations['dynamic.validation.fields.port']],
    ['public key', translations['dynamic.validation.fields.publicKey']],
    ['schedule name', translations['server.schedules.name']],
    ['server name', translations['server.settings.serverName']],
    ['short', translations['dynamic.validation.fields.shortCode']],
    ['short code', translations['dynamic.validation.fields.shortCode']],
    ['slug', translations['dynamic.validation.fields.slug']],
    ['startup command', translations['dynamic.validation.fields.startupCommand']],
    ['tag name', translations['dynamic.validation.fields.tagName']],
    ['time offset', translations['dynamic.validation.fields.timeOffset']],
    ['user email', translations['server.users.email']],
    ['username', translations['dynamic.validation.fields.username']],
]);
const VALIDATION_UNITS = new Map([
    ['characters', translations['dynamic.validation.units.characters']],
    ['character', translations['dynamic.validation.units.characters']],
    ['kilobytes', translations['dynamic.validation.units.kilobytes']],
    ['kilobyte', translations['dynamic.validation.units.kilobytes']],
]);

function translateSubject(subject) {
    const key = sourceKeys[subject];
    const translated = key && translations[key];
    return translated || subject;
}

function fill(template, replacements) {
    let result = template;
    for (const [name, value] of Object.entries(replacements)) {
        result = result.replaceAll(`{{${name}}}`, value);
    }
    return result;
}

const VALIDATION_PATTERNS = [
    [/^The .+ must be accepted\.$/, 'dynamic.validation.accepted'],
    [/^The .+ is not a valid URL\.$/, 'dynamic.validation.url'],
    [/^The .+ may only contain letters\.$/, 'dynamic.validation.alpha'],
    [/^The .+ may only contain letters, numbers, and dashes\.$/, 'dynamic.validation.alphaDash'],
    [/^The .+ may only contain letters and numbers\.$/, 'dynamic.validation.alphaNum'],
    [/^The .+ must be an array\.$/, 'dynamic.validation.array'],
    [/^The .+ field must be true or false\.$/, 'dynamic.validation.boolean'],
    [/^The .+ is not a valid date\.$/, 'dynamic.validation.date'],
    [/^The .+ must be a valid date after .+\.$/, 'dynamic.validation.dateAfter'],
    [/^The .+ must be a valid date after or equal to .+\.$/, 'dynamic.validation.dateAfter'],
    [/^The .+ must be a valid date before .+\.$/, 'dynamic.validation.dateBefore'],
    [/^The .+ must be a valid date before or equal to .+\.$/, 'dynamic.validation.dateBefore'],
    [/^The .+ must be a date after .+\.$/, 'dynamic.validation.dateAfter'],
    [/^The .+ must be a date after or equal to .+\.$/, 'dynamic.validation.dateAfter'],
    [/^The .+ must be a date before .+\.$/, 'dynamic.validation.dateBefore'],
    [/^The .+ must be a date before or equal to .+\.$/, 'dynamic.validation.dateBefore'],
    [/^The .+ does not match the format .+\.$/, 'dynamic.validation.dateFormat'],
    [/^The .+ and .+ must be different\.$/, 'dynamic.validation.different'],
    [/^The .+ must be between \d+ and \d+\.$/, 'dynamic.validation.betweenNumeric'],
    [/^The .+ must be between \d+ and \d+ kilobytes\.$/, 'dynamic.validation.betweenFile'],
    [/^The .+ must be between \d+ and \d+ characters\.$/, 'dynamic.validation.betweenString'],
    [/^The .+ must have between \d+ and \d+ items\.$/, 'dynamic.validation.betweenArray'],
    [/^The .+ must be between \d+ and \d+ digits\.$/, 'dynamic.validation.digitsBetween'],
    [/^The .+ must be \d+ digits\.$/, 'dynamic.validation.digits'],
    [/^The .+ has invalid image dimensions\.$/, 'dynamic.validation.dimensions'],
    [/^The .+ field has a duplicate value\.$/, 'dynamic.validation.distinct'],
    [/^The selected .+ is invalid\.$/, 'dynamic.validation.exists'],
    [/^The .+ must be a file\.$/, 'dynamic.validation.file'],
    [/^The .+ must be an image\.$/, 'dynamic.validation.image'],
    [/^The .+ field does not exist in .+\.$/, 'dynamic.validation.inArray'],
    [/^The .+ must be an integer\.$/, 'dynamic.validation.integer'],
    [/^The .+ must be a valid IP address\.$/, 'dynamic.validation.ip'],
    [/^The .+ must be a valid JSON string\.$/, 'dynamic.validation.json'],
    [/^The .+ may not have more than \d+ items\.$/, 'dynamic.validation.maxArray'],
    [/^The .+ must have at least \d+ items\.$/, 'dynamic.validation.minArray'],
    [/^The .+ must be a file of type: .+\.$/, 'dynamic.validation.mimes'],
    [/^The .+ must be a number\.$/, 'dynamic.validation.numeric'],
    [/^The .+ field must be present\.$/, 'dynamic.validation.present'],
    [/^The .+ field is required when .+ is .+\.$/, 'dynamic.validation.requiredIf'],
    [/^The .+ field is required unless .+\.$/, 'dynamic.validation.requiredGeneric'],
    [/^The .+ field is required when .+\.$/, 'dynamic.validation.requiredGeneric'],
    [/^The .+ field is required when none of .+\.$/, 'dynamic.validation.requiredGeneric'],
    [/^The .+ and .+ must match\.$/, 'dynamic.validation.same'],
    [/^The .+ must be \d+ kilobytes\.$/, 'dynamic.validation.sizeFile'],
    [/^The .+ must be \d+ characters\.$/, 'dynamic.validation.sizeString'],
    [/^The .+ must contain \d+ items\.$/, 'dynamic.validation.sizeArray'],
    [/^The .+ must be \d+\.$/, 'dynamic.validation.sizeNumeric'],
    [/^The .+ must be a string\.$/, 'dynamic.validation.string'],
    [/^The .+ must be a valid zone\.$/, 'dynamic.validation.timezone'],
    [/^The .+ has already been taken\.$/, 'dynamic.validation.unique'],
    [/^The .+ failed to upload\.$/, 'dynamic.validation.uploaded'],
];

const LABEL_PATTERNS = [
    [/^Sort (.+) (ascending|descending)$/, (match) =>
        fill(translations[match[2] === 'ascending' ? 'dynamic.labels.sortAsc' : 'dynamic.labels.sortDesc'], {
            subject: translateSubject(match[1]),
        })],
    [/^Clear (.+) sorting$/, (match) =>
        fill(translations['dynamic.labels.clearSort'], { subject: translateSubject(match[1]) })],
    [/^Unlock "(.+)"$/, (match) => fill(translations['dynamic.labels.unlock'], { name: match[1] })],
    [/^Restore "(.+)"$/, (match) => fill(translations['dynamic.labels.restore'], { name: match[1] })],
    [/^Delete "(.+)"$/, (match) => fill(translations['dynamic.labels.delete'], { name: match[1] })],
    [/^More actions for (.+)$/, (match) => fill(translations['dynamic.labels.moreActions'], { name: match[1] })],
    [/^Select all unassigned allocations on (.+)$/, (match) =>
        fill(translations['dynamic.labels.selectAllUnassigned'], { name: match[1] })],
    [/^Select allocation (.+)$/, (match) => fill(translations['dynamic.labels.selectAllocation'], { name: match[1] })],
    [/^Select all (.+) permissions$/, (match) =>
        fill(translations['dynamic.labels.selectAllPermissions'], { name: match[1] })],
    [/^Select (.+)$/, (match) => fill(translations['dynamic.labels.select'], { name: match[1] })],
    [/^Cancel upload of (.+)$/, (match) => fill(translations['dynamic.labels.cancelUpload'], { name: match[1] })],
    [/^View (.+) connection details$/, (match) =>
        fill(translations['dynamic.labels.viewConnectionDetails'], { name: match[1] })],
    [/^Notes for (.+)$/, (match) => fill(translations['dynamic.labels.notesFor'], { name: match[1] })],
    [/^Delete allocation (.+)$/, (match) => fill(translations['dynamic.labels.deleteAllocation'], { name: match[1] })],
    [/^Delete IP block (.+)$/, (match) => fill(translations['dynamic.labels.deleteIpBlock'], { name: match[1] })],
    [/^Alias for (.+)$/, (match) => fill(translations['dynamic.labels.aliasFor'], { name: match[1] })],
    [/^Delete (.+) API key$/, (match) => fill(translations['dynamic.labels.deleteApiKey'], { name: match[1] })],
    [/^Edit (.+)$/, (match) => fill(translations['dynamic.labels.edit'], { name: match[1] })],
    [/^Delete (.+)$/, (match) => fill(translations['dynamic.labels.delete'], { name: match[1] })],
    [/^Detach (.+)$/, (match) => fill(translations['dynamic.labels.detach'], { name: match[1] })],
    [/^Enable (.+)$/, (match) => fill(translations['dynamic.labels.enable'], { name: match[1] })],
    [/^Copy (.+)$/, (match) => fill(translations['dynamic.labels.copy'], { name: match[1] })],
    [/^Move item (\d+) up$/, (match) => fill(translations['dynamic.labels.moveItemUp'], { index: match[1] })],
    [/^Move item (\d+) down$/, (match) => fill(translations['dynamic.labels.moveItemDown'], { index: match[1] })],
    [/^Remove item (\d+)$/, (match) => fill(translations['dynamic.labels.removeItem'], { index: match[1] })],
    [/^Create "(.+)"$/, (match) => fill(translations['dynamic.labels.create'], { name: match[1] })],
    [/^(\d+) extensions? needs? attention$/, (match) => fill(translations['dynamic.labels.attention'], { count: match[1] })],
    [/^(\d+) selected$/, (match) => fill(translations['dynamic.labels.selected'], { count: match[1] })],
    [/^Node #(\d+)$/, (match) => fill(translations['dynamic.labels.nodeNumber'], { id: match[1] })],
    [/^Egg #(\d+)$/, (match) => fill(translations['dynamic.labels.eggNumber'], { id: match[1] })],
    [/^User #(\d+)$/, (match) => fill(translations['dynamic.labels.userNumber'], { id: match[1] })],
    [/^Linked to (.+)$/, (match) => fill(translations['dynamic.labels.linkedTo'], { name: match[1] })],
    [/^by (.+)$/, (match) => fill(translations['dynamic.labels.author'], { name: match[1] })],
    [/^(\d+) of (\d+) backups have been created for this server\.$/, (match) =>
        fill(translations['dynamic.labels.backupsOf'], { count: match[1], limit: match[2] })],
    [/^(\d+) of (\d+) databases have been allocated to this server\.$/, (match) =>
        fill(translations['dynamic.labels.databasesOf'], { count: match[1], limit: match[2] })],
    [/^This action requires the (.+) permission\.$/, (match) =>
        fill(translations['dynamic.labels.requiresPermission'], { name: match[1] })],
    [/^"(.+)" cannot be opened\.$/, (match) => fill(translations['dynamic.labels.cannotOpen'], { name: match[1] })],
    [/^(.+) is larger than the (\d+) MiB upload limit\.$/, (match) =>
        fill(translations['dynamic.labels.fileTooLarge'], { name: match[1], limit: match[2] })],
    [/^(\d+) files are larger than the (\d+) MiB upload limit\.$/, (match) =>
        fill(translations['dynamic.labels.filesTooLarge'], { count: match[1], limit: match[2] })],
    [/^Unable to upload (\d+) files\.$/, (match) =>
        fill(translations['dynamic.labels.uploadFailedMultiple'], { count: match[1] })],
    [/^Unable to upload (.+)\.$/, (match) =>
        fill(translations['dynamic.labels.uploadFailedSingle'], { name: match[1] })],
    [/^(\d+) selected tasks?$/, (match) => fill(translations['dynamic.labels.selected'], { count: match[1] })],
];

const TOAST_PATTERNS = [
    [/^(.+) has been installed\.$/, 'dynamic.toast.hasBeenInstalled'],
    [/^(.+) has been enabled\.$/, 'dynamic.toast.hasBeenEnabled'],
    [/^(.+) has been disabled\.$/, 'dynamic.toast.hasBeenDisabled'],
    [/^(.+) has been removed\.$/, 'dynamic.toast.hasBeenRemoved'],
    [/^(.+) has been updated\.$/, 'dynamic.toast.hasBeenUpdated'],
    [/^(.+) has been created\.$/, 'dynamic.toast.hasBeenCreated'],
    [/^(.+) has been invited\.$/, 'dynamic.toast.hasBeenInvited'],
    [/^(.+) has a new password\.$/, 'dynamic.toast.hasNewPassword'],
    [/^(.+) is being created\.$/, 'dynamic.toast.isBeingCreated'],
    [/^(.+) is being restored\.$/, 'dynamic.toast.isBeingRestored'],
    [/^(.+) is ready to use\.$/, 'dynamic.toast.isReadyToUse'],
    [/^(.+) has updated build settings\.$/, 'dynamic.toast.updatedBuildSettings'],
    [/^(.+) has updated startup settings\.$/, 'dynamic.toast.updatedStartupSettings'],
    [/^(.+) has a new install script\.$/, 'dynamic.toast.hasNewInstallScript'],
    [/^(.+) has been added from the catalog\.$/, 'dynamic.toast.addedFromCatalog'],
    [/^(.+) has been imported from the uploaded file\.$/, 'dynamic.toast.importedFromUploadedFile'],
    [/^(.+) has been updated from the uploaded file\.$/, 'dynamic.toast.updatedFromUploadedFile'],
    [/^(.+) has been detached from this mount\.$/, 'dynamic.toast.detachedFromMount'],
    [/^(.+) has been mounted to this server\.$/, 'dynamic.toast.mountedToServer'],
    [/^(.+) has been unmounted from this server\.$/, 'dynamic.toast.unmountedFromServer'],
    [/^Settings for (.+) have been updated\.$/, 'dynamic.toast.settingsUpdatedNamed'],
    [/^(.+) settings updated$/, 'dynamic.toast.settingsUpdatedNamedShort'],
    [/^(.+) settings have been updated\.$/, 'dynamic.toast.settingsUpdated'],
    [/^(.+) no longer has access to this server\.$/, 'dynamic.toast.accessRevoked'],
    [/^All unassigned allocations for (.+) have been deleted\.$/, 'dynamic.toast.unassignedDeleted'],
    [/^(.+) has been attached to this mount\.$/, 'dynamic.toast.attachedToMount'],
    [/^(.+) has been detached from this mount\.$/, 'dynamic.toast.detachedFromMount'],
];

function labelTranslation(source) {
    for (const [pattern, replacement] of LABEL_PATTERNS) {
        const match = source.match(pattern);
        if (match) return replacement(match);
    }
    return null;
}

function toastTranslation(source) {
    for (const [pattern, key] of TOAST_PATTERNS) {
        const match = source.match(pattern);
        if (match && translations[key]) return fill(translations[key], { name: match[1], value: match[2] ?? '' });
    }
    return null;
}

function dynamicTranslation(source, target, attribute) {
    if (attribute === null) {
        const tag = String(target.tagName).toUpperCase();
        const attributes = target.attributes ?? {};
        const isToastText = Object.keys(attributes).some(
            (name) => name.toLowerCase() === 'data-title' || name.toLowerCase() === 'data-description',
        );
        const isMessage = target.role === 'alert' || tag === 'P' || tag === 'DIV' || isToastText;
        if (isMessage) {
            const allocationSummary = source.match(
                /^You are currently using (\d+) of (\d+) allowed allocations for this server\.$/,
            );
            if (allocationSummary && (tag === 'P' || tag === 'DIV')) {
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

            const between = source.match(
                /^The (.+) must be between (\d+) and (\d+)(?: (characters?|kilobytes?|items?))?\.$/,
            );
            if (between) {
                const field = VALIDATION_FIELDS.get(between[1].toLowerCase()) ?? '';
                const unit = VALIDATION_UNITS.get(between[4]?.toLowerCase()) ?? '';
                const template =
                    between[4] === undefined
                        ? translations['dynamic.validation.betweenNumeric']
                        : between[4].startsWith('item')
                          ? translations['dynamic.validation.betweenItems']
                          : translations['dynamic.validation.between'];
                return fill(template, { field, min: between[2], max: between[3], unit });
            }

            const digitsBetween = source.match(/^The (.+) must be between (\d+) and (\d+) digits\.$/);
            if (digitsBetween) {
                const field = VALIDATION_FIELDS.get(digitsBetween[1].toLowerCase()) ?? '';
                return fill(translations['dynamic.validation.digitsBetween'], {
                    field,
                    min: digitsBetween[2],
                    max: digitsBetween[3],
                });
            }

            const digits = source.match(/^The (.+) must be (\d+) digits\.$/);
            if (digits) {
                const field = VALIDATION_FIELDS.get(digits[1].toLowerCase()) ?? '';
                return fill(translations['dynamic.validation.digits'], { field, value: digits[2] });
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

            const amount = source.match(/^The (.+) may not have more than (\d+) items\.$/);
            if (amount) {
                const field = VALIDATION_FIELDS.get(amount[1].toLowerCase()) ?? '';
                return fill(translations['dynamic.validation.maxArray'], { field, limit: amount[2] });
            }
            const minimumItems = source.match(/^The (.+) must have at least (\d+) items\.$/);
            if (minimumItems) {
                const field = VALIDATION_FIELDS.get(minimumItems[1].toLowerCase()) ?? '';
                return fill(translations['dynamic.validation.minArray'], { field, limit: minimumItems[2] });
            }
            const betweenItems = source.match(/^The (.+) must have between (\d+) and (\d+) items\.$/);
            if (betweenItems) {
                const field = VALIDATION_FIELDS.get(betweenItems[1].toLowerCase()) ?? '';
                return fill(translations['dynamic.validation.betweenItems'], {
                    field,
                    min: betweenItems[2],
                    max: betweenItems[3],
                });
            }
            const sized = source.match(
                /^The (.+) must (?:be|contain) (\d+) (kilobytes|characters|items)\.$/,
            );
            if (sized) {
                const field = VALIDATION_FIELDS.get(sized[1].toLowerCase()) ?? '';
                const template =
                    sized[3] === 'kilobytes'
                        ? translations['dynamic.validation.sizeFile']
                        : sized[3] === 'characters'
                          ? translations['dynamic.validation.sizeString']
                          : translations['dynamic.validation.sizeArray'];
                return fill(template, { field, size: sized[2] });
            }
            const sizedNumeric = source.match(/^The (.+) must be (\d+)\.$/);
            if (sizedNumeric) {
                const field = VALIDATION_FIELDS.get(sizedNumeric[1].toLowerCase()) ?? '';
                return fill(translations['dynamic.validation.sizeNumeric'], { field, size: sizedNumeric[2] });
            }
            for (const [pattern, key] of VALIDATION_PATTERNS) {
                if (pattern.test(source) && translations[key]) return translations[key];
            }

            const toast = toastTranslation(source);
            if (toast) return toast;
        }
        const label = labelTranslation(source);
        if (label) return label;
        return null;
    }
    if (attribute === 'text' && target.role === 'tooltip') {
        const upload = source.match(/^(\d+) files are uploading, click to view$/);
        if (upload) {
            return translations['dynamic.files.uploading'].replace('{{count}}', upload[1]);
        }
        return null;
    }
    if (attribute !== 'aria-label' && attribute !== 'title') return null;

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

    const label = labelTranslation(source);
    if (label) return label;

    return null;
}

function translatePaginationText(element, descriptor) {
    const tag = String(descriptor.tagName).toUpperCase();
    const label = element.getAttribute?.('aria-label');
    if (!label) return translateLegacyPaginationText(element, tag);

    // Page numbers inside the table pager: the accessible label and the visible text both say
    // "Page X of Y".
    let page = label.match(/^Page (\d+) of (\d+)$/);
    if (!page) {
        const translatedPage = label.match(/^(\d+) \/ (\d+) ページ$/);
        if (translatedPage) page = [label, translatedPage[1], translatedPage[2]];
    }
    if (page && tag === 'SPAN') {
        const visible = String(element.textContent ?? '').trim();
        if (/^Page\s+\d+\s+of\s+\d+$/.test(visible)) {
            const walker = element.ownerDocument.createTreeWalker(element, 4);
            const nodes = [];
            let node;
            while ((node = walker.nextNode())) nodes.push(node);
            nodes.forEach((textNode, index) => {
                const value = textNode.nodeValue ?? '';
                const text = value.trim();
                if (text === 'Page') {
                    textNode.nodeValue = '';
                } else if (text === 'of') {
                    textNode.nodeValue = `${value.match(/^\s*/)?.[0] ?? ''}${translations['dynamic.pagination.totalSeparator']}${value.match(/\s*$/)?.[0] ?? ''}`;
                } else if (index === nodes.length - 1 && text === page[2]) {
                    textNode.nodeValue = `${value.match(/^\s*/)?.[0] ?? ''}${text}${translations['dynamic.pagination.pageSuffix']}${value.match(/\s*$/)?.[0] ?? ''}`;
                }
            });
            return true;
        }
        return false;
    }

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

// The older footer renders "Showing X to Y of Z results." without an accessible label.
function translateLegacyPaginationText(element, tag) {
    if (tag !== 'P') return false;
    const visible = String(element.textContent ?? '').replace(/\u00a0/g, ' ').trim();
    if (!/^Showing\s+\d+\s+to\s+\d+\s+of\s+\d+\s+results\.$/.test(visible)) return false;

    const walker = element.ownerDocument.createTreeWalker(element, 4);
    let node;
    while ((node = walker.nextNode())) {
        const value = node.nodeValue ?? '';
        const text = value.trim();
        if (text === 'Showing') {
            node.nodeValue = `${value.match(/^\s*/)?.[0] ?? ''}${translations['dynamic.pagination.showing']}${value.match(/\s*$/)?.[0] ?? ''}`;
        } else if (text === 'to') {
            node.nodeValue = translations['dynamic.pagination.range'];
        } else if (text === 'of') {
            node.nodeValue = `${value.match(/^\s*/)?.[0] ?? ''}${translations['dynamic.pagination.totalSeparator']}${value.match(/\s*$/)?.[0] ?? ''}`;
        } else if (text === 'results.') {
            node.nodeValue = `${value.match(/^\s*/)?.[0] ?? ''}${translations['dynamic.pagination.results']}${value.match(/\s*$/)?.[0] ?? ''}`;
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
        isTextBlock: String(element.tagName ?? '').toUpperCase() === 'DIV' && hasDirectText(element),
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
        // Empty states, alerts and toasts render their copy in a div holding text directly.
        (tag === 'DIV' && target.isTextBlock === true) ||
        ALLOWED_ROLES.has(role) ||
        (['H1', 'H2', 'H3', 'P'].includes(tag) &&
            (target.ancestors ?? []).some((ancestor) => ancestor.role === 'dialog'))
    );
}

function hasDirectText(element) {
    for (const child of element.childNodes ?? []) {
        if (child.nodeType === 3 && String(child.nodeValue ?? '').trim()) return true;
    }
    return false;
}

// A title attribute that repeats the text marks an identity (user, server, file or node
// name) shown in full; those values are never interface copy.
function matchesTitleText(text, target) {
    if (!text) return false;
    return [target, ...(target.ancestors ?? [])].some((element) => {
        const title = element.attributes?.title;
        return typeof title === 'string' && title.trim() === text;
    });
}

export function translateLabel(source, target, attribute = null) {
    if (typeof source !== 'string' || !target || hasDeniedAncestor(target)) {
        return source;
    }
    const trimmed = source.trim();
    if (attribute === null && matchesTitleText(trimmed, target)) return source;
    if (allowsTarget(target, attribute)) {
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
            // A lone dictionary word in prose or a link is as likely to be a
            // user-supplied name as interface copy; require a navigation/dialog
            // context (status words excepted).
            if (
                (tag === 'P' || tag === 'DIV' || tag === 'DD' || (tag === 'A' && target.role !== 'button')) &&
                !trimmed.includes(' ') &&
                !PROSE_SINGLE_WORDS.has(trimmed) &&
                !inInterfaceContext
            ) {
                return source;
            }
        }
        const key = sourceKeys[trimmed];
        const translated = key && translations[key];
        if (translated) {
            // Inline fragments: Japanese punctuation/continuations do not take the
            // separating spaces the English fragments needed.
            const leading = /^[場合にをがは、。]/.test(translated) ? '' : (source.match(/^\s*/)?.[0] ?? '');
            const trailing = /[：、]$/.test(translated) ? '' : (source.match(/\s*$/)?.[0] ?? '');
            return `${leading}${translated}${trailing}`;
        }
    }
    const dynamic = dynamicTranslation(trimmed, target, attribute);
    if (dynamic) {
        return `${source.match(/^\s*/)?.[0] ?? ''}${dynamic}${source.match(/\s*$/)?.[0] ?? ''}`;
    }
    return source;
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
    // Pagination labels also carry a visible range rendered outside the text allowlist
    // (for example the page number span), so settle the pair before translating the label.
    if (typeof element.getAttribute === 'function' && element.getAttribute('aria-label')) {
        translatePaginationText(element, descriptor);
    }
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

function claimPortal(portal, root) {
    const owner = claimedPortals.get(portal);
    if (owner && owner !== root) return false;
    claimedPortals.set(portal, root);
    if (!claimsByRoot.has(root)) claimsByRoot.set(root, new Set());
    claimsByRoot.get(root).add(portal);
    return true;
}

function claimPortals(addedNode, root) {
    const body = root.ownerDocument?.body;
    // Only nodes appended directly to <body> are portal hosts; anything added
    // inside an existing page container is out of scope.
    if (!body || addedNode.parentElement !== body) return [];
    return portalsIn(addedNode).filter((portal) => claimPortal(portal, root));
}

const QUERY_SELECTOR = `${TEXT_SELECTOR},${ATTRIBUTE_SELECTOR},div`;

function isTextBlock(element) {
    return String(element.tagName ?? '').toUpperCase() === 'DIV' && hasDirectText(element);
}

// The text target of a changed node: the closest allowlisted element, or a div that holds
// its copy directly (empty states, alerts, toasts).
function closestTextTarget(element) {
    if (!element) return null;
    const target = element.closest?.(TEXT_SELECTOR) ?? null;
    if (target) return target;
    let current = element;
    while (current && current.nodeType === 1) {
        if (isTextBlock(current)) return current;
        current = current.parentElement;
    }
    return null;
}

function translate(subtree, root = subtree) {
    const candidates = subtree.querySelectorAll(QUERY_SELECTOR);
    if (subtree.matches?.(QUERY_SELECTOR)) {
        if (subtree.matches(TEXT_SELECTOR) || isTextBlock(subtree)) translateTextElement(subtree, root);
        if (subtree.matches(ATTRIBUTE_SELECTOR)) translateAttributes(subtree, root);
    }
    for (const element of candidates) {
        if (element.matches(TEXT_SELECTOR) || isTextBlock(element)) translateTextElement(element, root);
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

    // The page's overlay layer (#modal-portal) and the toast container stay in the document
    // for the whole session, so they are adopted when this root mounts rather than claimed
    // when added. Guest pages translate the whole body, which already covers them.
    function adoptPersistentLayers() {
        const doc = root.ownerDocument;
        if (!doc?.querySelectorAll || !body || body === root) return;
        let layers = [];
        try {
            layers = doc.querySelectorAll(PERSISTENT_LAYER_SELECTOR);
        } catch {
            layers = [];
        }
        for (const layer of layers) {
            if (layer.isConnected === false) continue;
            const isPageLayer = layer.id === 'modal-portal' && layer.parentElement === body;
            const isToaster = layer.matches?.('[data-sonner-toaster]');
            if (!isPageLayer && !isToaster) continue;
            if (!claimPortal(layer, root)) continue;
            observePortal(layer, layer);
            translate(layer, root);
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
                    if (record.target.matches?.(TEXT_SELECTOR) || isTextBlock(record.target)) {
                        translateTextElement(record.target, root);
                    }
                    translateAttributes(record.target, root);
                }
            } else if (record.type === 'characterData') {
                const target = closestTextTarget(record.target.parentElement);
                if (target && isWithinTranslationScope(target, root)) translateTextElement(target, root);
            } else {
                for (const node of record.addedNodes) {
                    const changedElement = node.nodeType === 1 ? node : node.parentElement;
                    if (!changedElement) continue;
                    if (node.nodeType === 1 && isWithinTranslationScope(node, root)) translate(node, root);
                    const target = closestTextTarget(changedElement);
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
            adoptPersistentLayers();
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
