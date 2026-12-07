// Data layer: talks to the Go backend in internal/server and internal/database.
//
// The Go server listens on http://localhost:8080 by default and also serves
// this page, so opening http://localhost:8080 is the easiest way to run the
// app. The absolute URL below keeps the app working when it is served by
// another tool (for example VS Code Live Server on port 5500).
//
// If you run the Go server on a different port, change API_BASE to match.

import { isEntity } from './entities.js';
import { getLanguage, t } from './i18n.js';

const API_BASE = 'http://localhost:8080';

const TIMEOUT_MS = 10_000;

// The Go server answers in English. These are its known error messages mapped
// to translation keys so the UI can show them in the chosen language.
const SERVER_ERRORS = {
    'invoice not found': 'api.server.invoiceNotFound',
    'method not allowed': 'api.server.methodNotAllowed',
    'database error': 'api.server.databaseError',
    'unknown entity (expected product, customer or supplier)': 'api.server.unknownEntity',
    'request body is too large': 'api.server.bodyTooLarge',
    'invalid JSON array': 'api.server.invalidJson',
    'invalid JSON object': 'api.server.invalidJson',
    'no records to save': 'api.server.nothingToSave',
    'records must not be empty': 'api.server.nothingToSave',
    'record must not be empty': 'api.server.emptyRecord',
    'invoice must not be null': 'api.server.invalidJson',
    'could not read request body': 'api.server.invalidJson',
    'request body is empty': 'api.server.nothingToSave',
    'invoice id in the body does not match the URL': 'api.server.idMismatch',
    'record not found': 'api.server.recordNotFound',
};

function requireEntity(entityName) {
    const name = String(entityName ?? '').trim().toLowerCase();
    if (!isEntity(name)) {
        throw new Error(t('api.unknownEntity', { entity: entityName }));
    }
    return name;
}

async function request(path, options = {}) {
    const url = `${API_BASE}${path}`;

    let response;
    try {
        response = await fetch(url, {
            ...options,
            headers: {
                Accept: 'application/json',
                ...options.headers,
            },
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
    } catch (err) {
        const reason =
            err.name === 'TimeoutError'
                ? t('api.timeout', { base: API_BASE })
                : t('api.unreachable', { base: API_BASE });
        throw new Error(reason);
    }

    if (!response.ok) {
        let message = t('api.requestFailed', { status: response.status });
        try {
            const body = await response.json();
            const key = body && SERVER_ERRORS[body.error];
            if (key) {
                message = t(key);
            } else if (body && body.error && getLanguage() === 'en') {
                message = body.error;
            }
        } catch {
            // Response was not JSON; keep the generic message.
        }
        throw new Error(message);
    }

    return response.json();
}

// viewEntity: every record of one entity.
export async function getDataBackend(entityName) {
    const data = await request(`/api/${requireEntity(entityName)}`);
    return Array.isArray(data) ? data : [];
}

// editEntity, searchEntity: records whose name, code, phone or supplier
// contains the term. An empty term returns everything.
export async function searchBackend(entityName, query) {
    const entity = requireEntity(entityName);
    const params = new URLSearchParams({ q: String(query ?? '') });
    const data = await request(`/api/${entity}?${params.toString()}`);
    return Array.isArray(data) ? data : [];
}

// addEntity, editEntity: accepts one record or an array of records.
// Records without an id are inserted; records with an id are updated.
// Returns { success: true, saved: Record[] }.
export async function saveDataBackend(entityName, records) {
    return request(`/api/${requireEntity(entityName)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(records),
    });
}

// viewEntity: deletes one product, customer or supplier by id.
export async function deleteDataBackend(entityName, id) {
    const entity = requireEntity(entityName);
    return request(`/api/${entity}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
    });
}

// invoice.js: every saved invoice, newest first, including its items.
export async function getInvoicesBackend() {
    const data = await request('/api/invoice');
    return Array.isArray(data) ? data : [];
}

// invoice.js: inserts when invoice.id is 0, replaces when it is set.
// Returns { success: true, invoice: Invoice }.
export async function saveInvoiceBackend(invoice) {
    return request('/api/invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(invoice),
    });
}

// invoice.js: deletes one invoice and its items.
export async function deleteInvoiceBackend(id) {
    return request(`/api/invoice/${encodeURIComponent(id)}`, {
        method: 'DELETE',
    });
}
