import { RawBox, SpecialBox, SubmitBox, TopBar } from './box.js';
import { getDataBackend, searchBackend, saveDataBackend } from './api.js';
import { fieldsFor } from './entities.js';
import { attachProductSuggestions } from './nameSuggestions.js';

const toInputValue = (type, value) => {
    if (value == null) return '';
    if (type !== 'date') return String(value);

    if (value instanceof Date) {
        const pad = (n) => String(n).padStart(2, '0');
        return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
    }

    const match = String(value).match(/^\d{4}-\d{2}-\d{2}/);
    return match ? match[0] : '';
};

const toNumber = (raw) => {
    const text = raw.trim();
    if (text === '') return null;
    const n = Number(text);
    return Number.isFinite(n) ? n : null;
};

export class EditEntitySection {
    constructor(entityName) {
        this.entityName = entityName;
        this._requestId = 0;
        this.products = [];
        this.productsLoaded = false;
        this.productsPromise = null;
        this.searchSuggestions = null;

        this.element = document.createElement('div');
        this.element.className = 'edit-section';

        this.head = document.createElement('div');
        this.head.className = 'edit-head';

        const searchInput = document.createElement('input');
        searchInput.type = 'search';
        searchInput.name = 'query';
        searchInput.placeholder = `Search ${entityName} to edit…`;
        searchInput.setAttribute('aria-label', `Search ${entityName}`);

        const searchButton = new SpecialBox('Search', () => {
            this.handleSearch(searchInput.value);
        });

        this.head.append(
            new RawBox('name').element,
            searchInput,
            searchButton.element
        );

        if (this.entityName === 'product') {
            this.searchSuggestions = attachProductSuggestions(searchInput, {
                getProducts: () => this.productList(),
                getMeta: (product) => String(product.code ?? '').trim(),
                onChoose: (product) => this.handleSearch(product.name),
            });
        }

        // Registered after the suggestions, so choosing an option with Enter
        // runs the search once and does not also submit the typed prefix.
        searchInput.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') this.handleSearch(searchInput.value);
        });

        this.body = document.createElement('div');
        this.body.className = 'body-edit';

        this.element.append(this.head, this.body);
        this.showMessage('Search for a record to edit.');
    }

    // Products are loaded once, the first time a name box asks for them, and
    // reloaded after a save so a new or renamed product appears in the list.
    async productList() {
        if (this.productsLoaded) return this.products;

        if (!this.productsPromise) {
            this.productsPromise = getDataBackend('product')
                .then((products) => {
                    this.products = products;
                    this.productsLoaded = true;
                    return products;
                })
                .catch((err) => {
                    console.error('Could not load products for suggestions:', err);
                    this.productsLoaded = true;
                    return [];
                })
                .finally(() => {
                    this.productsPromise = null;
                });
        }

        return this.productsPromise;
    }

    refreshProducts() {
        this.productsLoaded = false;
        this.productsPromise = null;
        void this.productList();
    }

    showMessage(text, isError = false) {
        const message = document.createElement('p');
        message.className = isError ? 'edit-message edit-message--error' : 'edit-message';
        message.textContent = text;
        this.body.replaceChildren(message);
    }

    async handleSearch(query) {
        this.searchSuggestions?.hide();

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

            this.body.replaceChildren(
                ...data.map((record) => this.renderRow(record))
            );
        } catch (err) {
            if (requestId !== this._requestId) return;
            console.error(err);
            this.showMessage(err.message || 'Error fetching results. Please try again.', true);
        }
    }

    field(key, labelText, type, value, options = {}) {
        const wrapper = document.createElement('div');
        wrapper.className = 'edit-field';

        const caption = document.createElement('span');
        caption.textContent = labelText;

        const input = document.createElement('input');
        input.type = type;
        input.name = key;
        input.value = toInputValue(type, value);
        input.setAttribute('aria-label', labelText);

        wrapper.append(caption, input);

        if (options.productNames) {
            attachProductSuggestions(input, {
                getProducts: () => this.productList(),
                getMeta: (product) => String(product.code ?? '').trim(),
            });
        }

        return { wrapper, input };
    }

    async runSave(saveBtn, status, task) {
        saveBtn.element.disabled = true;
        status.textContent = 'Saving…';
        status.classList.remove('edit-status--error');

        try {
            await task();
            if (this.entityName === 'product') this.refreshProducts();
            status.textContent = 'Saved.';
        } catch (err) {
            console.error(err);
            status.textContent = err.message || 'Save failed.';
            status.classList.add('edit-status--error');
        } finally {
            saveBtn.element.disabled = false;
        }
    }

    renderRow(record) {
        const row = document.createElement('div');
        row.className = 'edit-row';

        const status = document.createElement('span');
        status.className = 'edit-status';

        const controls = fieldsFor(this.entityName).map((field) => ({
            ...field,
            ...this.field(field.key, field.labels.edit, field.type, record[field.key], {
                productNames: this.entityName === 'product' && field.key === 'name',
            }),
        }));

        for (const control of controls) {
            row.append(control.wrapper);
        }

        const save = new SubmitBox('Save', () => {
            const payload = { id: record.id };
            for (const control of controls) {
                payload[control.key] =
                    control.type === 'number'
                        ? toNumber(control.input.value)
                        : control.input.value.trim();
            }
            this.runSave(save, status, () => saveDataBackend(this.entityName, payload));
        });

        row.append(status, save.element);
        return row;
    }
}

export function EditEntity(entityType, onNavigate) {
    const editEntityPd = document.createElement('div');
    editEntityPd.className = 'edit-entity-pd';

    const topBar = new TopBar('Edit', entityType, onNavigate);
    const section = new EditEntitySection(entityType);

    editEntityPd.append(topBar.element, section.element);
    return editEntityPd;
}
