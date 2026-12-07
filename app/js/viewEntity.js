import { SpecialBox, TopBar } from './box.js';
import { deleteDataBackend, getDataBackend, searchBackend } from './api.js';
import { fieldsFor } from './entities.js';
import { queueRecord } from './recordQueue.js';
import { t } from './i18n.js';

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// The View page is the entity hub: it lists the records, searches them and
// sends one record to the Edit page through the shared queue. This mirrors the
// invoice view list, where Open loads an invoice into its form.
class ViewEntitySection {
    constructor(entityName, onNavigate) {
        this.entityName = entityName;
        this.onNavigate = onNavigate;
        this._requestId = 0;

        this.element = document.createElement('div');
        this.element.className = 'view-section';

        const entity = t(`entity.${entityName}`);

        this.head = document.createElement('div');
        this.head.className = 'head-search';

        this.searchInput = document.createElement('input');
        this.searchInput.type = 'search';
        this.searchInput.name = 'query';
        this.searchInput.placeholder = t('view.searchPlaceholder', { entity });
        this.searchInput.setAttribute('aria-label', t('view.searchAria', { entity }));

        this.searchBtn = new SpecialBox(t('common.search'), () => {
            this.load(this.searchInput.value);
        });

        this.searchInput.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') this.load(this.searchInput.value);
        });

        this.head.append(this.searchInput, this.searchBtn.element);

        this.status = document.createElement('p');
        this.status.className = 'view-status';
        this.status.hidden = true;

        this.body = document.createElement('div');
        this.body.className = 'view-body';

        this.element.append(this.head, this.status, this.body);
    }

    async init() {
        await this.load('');
    }

    // An empty term reloads every record; a term searches by name/code/phone.
    // Returns true when the list was rendered, so callers can report success.
    async load(term) {
        const query = String(term ?? '').trim();
        const requestId = ++this._requestId;
        this.setStatus('');
        this.showMessage(t('app.loading'));

        try {
            const data = query
                ? await searchBackend(this.entityName, query)
                : await getDataBackend(this.entityName);
            if (requestId !== this._requestId) return false; // a newer load won

            if (!Array.isArray(data) || data.length === 0) {
                this.showMessage(
                    query
                        ? t('view.noResults', {
                              entities: t(`entity.${this.entityName}s`),
                              term: query,
                          })
                        : t('view.empty')
                );
                return true;
            }

            this.body.replaceChildren(this.renderTable(data));
            return true;
        } catch (err) {
            if (requestId !== this._requestId) return false;
            console.error(`Failed to load ${this.entityName}:`, err);
            this.showMessage(err.message || t('view.failed'), true);
            return false;
        }
    }

    setStatus(text) {
        this.status.textContent = text;
        this.status.hidden = !text;
    }

    showMessage(text, isError = false) {
        const message = document.createElement('p');
        message.className = isError ? 'view-message view-message--error' : 'view-message';
        message.textContent = text;
        this.body.replaceChildren(message);
    }

    renderTable(records) {
        const columns = fieldsFor(this.entityName);

        const table = document.createElement('table');
        table.className = 'view-table';

        const thead = document.createElement('thead');
        const headRow = document.createElement('tr');
        for (const column of columns) {
            const th = document.createElement('th');
            th.scope = 'col';
            th.textContent = t(column.labels.view);
            headRow.appendChild(th);
        }

        const actionsHead = document.createElement('th');
        actionsHead.scope = 'col';
        actionsHead.textContent = t('view.actions');
        headRow.appendChild(actionsHead);
        thead.appendChild(headRow);

        const tbody = document.createElement('tbody');
        for (const record of records) {
            const tr = document.createElement('tr');
            for (const column of columns) {
                const td = document.createElement('td');
                const value = record[column.key];
                td.textContent = value == null || value === '' ? '—' : value;
                tr.appendChild(td);
            }

            const actions = document.createElement('td');
            actions.className = 'view-actions';
            actions.append(this.renderEditButton(record), this.renderDeleteButton(record));
            tr.appendChild(actions);

            tbody.appendChild(tr);
        }

        table.append(thead, tbody);
        return table;
    }

    renderEditButton(record) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'view-action';
        button.textContent = t('common.edit');
        button.setAttribute(
            'aria-label',
            t('view.editAria', { name: record.name || record.id || '' })
        );

        button.addEventListener('click', () => {
            queueRecord(this.entityName, record);
            this.onNavigate(`Edit${capitalize(this.entityName)}Pd`);
        });

        return button;
    }

    renderDeleteButton(record) {
        const name = record.name || String(record.id ?? '');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'view-action view-action--danger';
        button.textContent = t('common.delete');
        button.setAttribute('aria-label', t('view.deleteAria', { name }));

        button.addEventListener('click', () => this.remove(record));
        return button;
    }

    async remove(record) {
        const name = record.name || String(record.id ?? '');
        if (!window.confirm(t('view.confirmDelete', { name }))) return;

        try {
            await deleteDataBackend(this.entityName, record.id);
            const reloaded = await this.load(this.searchInput.value);
            if (reloaded) this.setStatus(t('view.deleted', { name }));
        } catch (err) {
            console.error(`Could not delete ${this.entityName}:`, err);
            this.showMessage(err.message || t('view.deleteFailed'), true);
        }
    }
}

export function ViewEntity(entityType, onNavigate) {
    const viewEntityPd = document.createElement('div');
    viewEntityPd.className = 'view-entity-pd';

    const topBar = new TopBar('view', entityType, onNavigate);
    const section = new ViewEntitySection(entityType, onNavigate);

    // Load in the background so the page appears immediately.
    section.init();

    viewEntityPd.append(topBar.element, section.element);
    return viewEntityPd;
}
