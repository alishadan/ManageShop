import { TopBar } from './box.js';
import { getDataBackend } from './api.js';
import { fieldsFor } from './entities.js';

class ViewEntitySection {
    constructor(entityName) {
        this.entityName = entityName;
        this.element = document.createElement('div');
        this.element.className = 'view-section';
    }

    async init() {
        this.showMessage('Loading…');

        try {
            const data = await getDataBackend(this.entityName);

            if (!Array.isArray(data) || data.length === 0) {
                this.showMessage('No records yet.');
                return;
            }

            this.element.replaceChildren(this.renderTable(data));
        } catch (err) {
            console.error(`Failed to load ${this.entityName}:`, err);
            this.showMessage(err.message || 'Could not load data. Please try again.', true);
        }
    }

    showMessage(text, isError = false) {
        const message = document.createElement('p');
        message.className = isError ? 'view-message view-message--error' : 'view-message';
        message.textContent = text;
        this.element.replaceChildren(message);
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
            th.textContent = column.labels.view;
            headRow.appendChild(th);
        }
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
            tbody.appendChild(tr);
        }

        table.append(thead, tbody);
        return table;
    }
}

export function ViewEntity(entityType, onNavigate) {
    const viewEntityPd = document.createElement('div');
    viewEntityPd.className = 'view-entity-pd';

    const topBar = new TopBar('View', entityType, onNavigate);
    const section = new ViewEntitySection(entityType);

    // Load in the background so the page appears immediately.
    section.init();

    viewEntityPd.append(topBar.element, section.element);
    return viewEntityPd;
}
