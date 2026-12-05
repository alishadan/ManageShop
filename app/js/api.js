// Data layer: talks to the Go backend in internal/server and internal/database.
//
// The Go server listens on http://localhost:8080 by default and also serves
// this page, so opening http://localhost:8080 is the easiest way to run the
// app. The absolute URL below keeps the app working when it is served by
// another tool (for example VS Code Live Server on port 5500).
//
// If you run the Go server on a different port, change API_BASE to match.

import { isEntity } from './entities.js';

const API_BASE = 'http://localhost:8080';

const TIMEOUT_MS = 10_000;

function requireEntity(entityName) {
    const name = String(entityName ?? '').trim().toLowerCase();
    if (!isEntity(name)) {
        throw new Error(`Unknown entity: ${entityName}`);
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
                ? `The backend at ${API_BASE} did not answer in time.`
                : `Could not reach the backend at ${API_BASE}. Is the Go server running?`;
        throw new Error(reason);
    }

    if (!response.ok) {
        let message = `Request failed with status ${response.status}.`;
        try {
            const body = await response.json();
            if (body && body.error) message = body.error;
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
