const registrations = new Map();

function contains(outer, inner) {
    return outer === inner || outer.contains(inner);
}

export function ownsObserver(root, observer) {
    return registrations.get(root)?.observer === observer;
}

export function registerObserver(root, observer, activate) {
    const existing = registrations.get(root);
    if (existing) {
        existing.references += 1;
        return () => release(root, existing);
    }

    for (const registration of registrations.values()) {
        if (contains(registration.root, root)) return () => {};
    }

    for (const [registeredRoot, registration] of registrations) {
        if (contains(root, registeredRoot)) {
            registration.observer.disconnect();
            registrations.delete(registeredRoot);
        }
    }

    const registration = { root, observer, references: 1 };
    registrations.set(root, registration);
    try {
        activate();
    } catch (error) {
        registrations.delete(root);
        observer.disconnect();
        throw error;
    }
    return () => release(root, registration);
}

function release(root, registration) {
    if (registrations.get(root) !== registration) return;
    registration.references -= 1;
    if (registration.references === 0) {
        registration.observer.disconnect();
        registrations.delete(root);
    }
}
