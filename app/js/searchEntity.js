import { SpecialBox, TopBar } from './box.js';
import { searchBackend } from './api.js';
import { searchFieldsFor } from './entities.js';

export class HeadSearch {
    constructor(entityName, onSearchTriggered) {
        this.element = document.createElement('div');
        this.element.className = 'head-search';

        this.searchInput = document.createElement('input');
        this.searchInput.type = 'search';
        this.searchInput.placeholder = `Search ${entityName} by name…`;
        this.searchInput.setAttribute('aria-label', `Search ${entityName}`);

        this.searchBtn = new SpecialBox('Search', () => {
            onSearchTriggered(this.searchInput.value);
        });

        this.searchInput.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') onSearchTriggered(this.searchInput.value);
        });

        this.element.append(this.searchInput, this.searchBtn.element);
    }
}

export class SearchSection {
    constructor(entityName) {
        this.entityName = entityName;
        this._requestId = 0;

        this.element = document.createElement('div');
        this.element.className = 'search-section';

        this.head = new HeadSearch(entityName, (query) => this.handleSearch(query));

        this.body = document.createElement('div');
        this.body.className = 'body-search';

        this.element.append(this.head.element, this.body);
        this.showMessage('Enter a name and press Search.');
    }

    showMessage(text, isError = false) {
        const message = document.createElement('p');
        message.className = isError ? 'search-message search-message--error' : 'search-message';
        message.textContent = text;
        this.body.replaceChildren(message);
    }

    async handleSearch(query) {
        const term = String(query ?? '').trim();
        if (!term) {
            this.showMessage('Please enter a search term.', true);
            return;
        }

        const requestId = ++this._requestId;
        this.showMessage('Searching…');

        try {
            const data = await searchBackend(this.entityName, term);
            if (requestId !== this._requestId) return; // a newer search won

            if (!Array.isArray(data) || data.length === 0) {
                this.showMessage(`No ${this.entityName} found for "${term}".`);
                return;
            }

            this.body.replaceChildren(this.renderResults(data));
        } catch (err) {
            if (requestId !== this._requestId) return;
            console.error(err);
            this.showMessage(err.message || 'Error fetching results. Please try again.', true);
        }
    }

    renderResults(records) {
        const columns = searchFieldsFor(this.entityName);

        const table = document.createElement('table');
        table.className = 'view-table';

        const thead = document.createElement('thead');
        const headRow = document.createElement('tr');
        for (const column of columns) {
            const th = document.createElement('th');
            th.scope = 'col';
            th.textContent = column.labels.search;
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

export function SearchEntity(entityType, onNavigate) {
    const searchEntityPd = document.createElement('div');
    searchEntityPd.className = 'search-entity-pd';

    const topBar = new TopBar('Search', entityType, onNavigate);
    const section = new SearchSection(entityType);

    searchEntityPd.append(topBar.element, section.element);
    return searchEntityPd;
}
