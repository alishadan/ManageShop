// One entity record waiting to be opened by its edit page.
//
// The View page stores the selected record here, then navigates to the
// matching Edit page, which consumes it. This mirrors the invoice queue in
// invoice.js: route strings stay simple and no record data lives in the URL.

let queued = null;

export function queueRecord(entityType, record) {
    queued = { entityType: String(entityType ?? '').toLowerCase(), record };
}

// Returns the queued record for this entity and clears the queue, or null.
export function takeQueuedRecord(entityType) {
    const item = queued;
    queued = null;

    if (!item) return null;
    return item.entityType === String(entityType ?? '').toLowerCase() ? item.record : null;
}
