import { NameBox, SpecialBox, RawBox, PlusBox, SubmitBox, OptionList } from './box.js';
import { attachProductSuggestions } from './nameSuggestions.js';
import { locale, t, tPlural } from './i18n.js';
import {
    getDataBackend,
    getInvoicesBackend,
    saveDataBackend,
    saveInvoiceBackend,
    deleteInvoiceBackend,
} from './api.js';

let suggestionListId = 0;

// The View Invoices page stores the selected invoice here, then navigates to
// the matching purchase or sale page, which consumes it.
let queuedInvoice = null;

const toNumber = (raw) => {
    const value = Number(raw);
    return Number.isFinite(value) ? value : 0;
};

const money = (value) => toNumber(value).toFixed(2);

const formatDate = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value || '—' : date.toLocaleString(locale());
};

const INVOICE_TYPES = {
    sale: { label: 'invoice.sale', party: 'invoice.party.customer', priceKey: 'sellPrice' },
    purchase: { label: 'invoice.purchase', party: 'invoice.party.supplier', priceKey: 'buyPrice' },
};

const normalizeInvoiceType = (value) => (value === 'purchase' ? 'purchase' : 'sale');

const invoiceTypeLabel = (value) => t(INVOICE_TYPES[normalizeInvoiceType(value)].label);

const invoiceParty = (value) => t(INVOICE_TYPES[normalizeInvoiceType(value)].party);

class HeadInvoiceTop {
    constructor() {
        this.element = document.createElement('div');
        this.element.className = 'invoice-top';
        this.isPurchase = false;
        this.supplierSuggestions = null;

        this.customerName = document.createElement('input');
        this.customerName.placeholder = t('invoice.partyName', { party: invoiceParty('sale') });
        this.customerName.setAttribute(
            'aria-label',
            t('invoice.partyName', { party: invoiceParty('sale') })
        );

        this.customerTelephone = document.createElement('input');
        this.customerTelephone.type = 'tel';
        this.customerTelephone.placeholder = t('invoice.partyTelephone', {
            party: invoiceParty('sale'),
        });
        this.customerTelephone.setAttribute(
            'aria-label',
            t('invoice.partyTelephone', { party: invoiceParty('sale') })
        );

        this.element.append(this.customerName, this.customerTelephone);
        this.setType('sale');
    }

    setType(type) {
        this.isPurchase = normalizeInvoiceType(type) === 'purchase';
        const party = invoiceParty(type);
        this.customerName.placeholder = t('invoice.partyName', { party });
        this.customerName.setAttribute('aria-label', t('invoice.partyName', { party }));
        this.customerTelephone.placeholder = t('invoice.partyTelephone', { party });
        this.customerTelephone.setAttribute('aria-label', t('invoice.partyTelephone', { party }));
    }

    // Purchase invoices suggest saved supplier names. Selecting one fills the
    // telephone input with that supplier's saved phone number.
    enableSupplierSuggestions(getSuppliers) {
        if (this.supplierSuggestions) return;

        this.supplierSuggestions = attachProductSuggestions(this.customerName, {
            getProducts: () => (this.isPurchase ? getSuppliers() : []),
            getMeta: (supplier) => supplier?.phone ?? '',
            listLabel: t('suggest.supplierList'),
            onChoose: (supplier) => {
                if (!this.isPurchase) return;
                this.customerTelephone.value = String(supplier?.phone ?? '');
            },
        });
    }

    refreshSupplierSuggestions() {
        this.supplierSuggestions?.refresh();
    }

    get value() {
        return {
            customerName: this.customerName.value.trim(),
            customerPhone: this.customerTelephone.value.trim(),
        };
    }

    setValue({ customerName = '', customerPhone = '' } = {}) {
        this.customerName.value = customerName;
        this.customerTelephone.value = customerPhone;
        this.supplierSuggestions?.hide();
    }

    clear() {
        this.setValue();
    }
}

class HeadInvoiceBottom {
    constructor() {
        this.element = document.createElement('div');
        this.element.className = 'invoice-row invoice-head';

        this.element.append(
            new RawBox(t('invoice.column.product')).element,
            new RawBox(t('invoice.column.price')).element,
            new RawBox(t('invoice.column.count')).element,
            new RawBox(t('invoice.column.total')).element
        );
    }
}

class HeadInvoice {
    constructor() {
        this.element = document.createElement('div');
        this.element.className = 'invoice-head-block';

        this.top = new HeadInvoiceTop();
        this.bottom = new HeadInvoiceBottom();

        this.element.append(this.top.element, this.bottom.element);
    }
}

class InvoiceRecord {
    constructor(getProducts = () => [], getPrice = (product) => product.sellPrice) {
        this.getProducts = getProducts;
        this.getPrice = getPrice;
        this.matches = [];
        this.activeIndex = -1;
        this.listId = `invoice-product-list-${++suggestionListId}`;

        this.element = document.createElement('div');
        this.element.className = 'invoice-row';

        this.nameInput = document.createElement('input');
        this.nameInput.className = 'input_box';
        this.nameInput.placeholder = t('field.productName');
        this.nameInput.setAttribute('aria-label', t('field.productName'));
        this.nameInput.setAttribute('autocomplete', 'off');
        this.nameInput.setAttribute('role', 'combobox');
        this.nameInput.setAttribute('aria-autocomplete', 'list');
        this.nameInput.setAttribute('aria-expanded', 'false');
        this.nameInput.setAttribute('aria-controls', this.listId);

        this.suggestions = document.createElement('div');
        this.suggestions.className = 'invoice-suggestions';
        this.suggestions.id = this.listId;
        this.suggestions.setAttribute('role', 'listbox');
        this.suggestions.setAttribute('aria-label', t('suggest.productList'));
        this.suggestions.hidden = true;

        this.productField = document.createElement('div');
        this.productField.className = 'invoice-product-field';
        this.productField.append(this.nameInput, this.suggestions);

        this.priceInput = document.createElement('input');
        this.priceInput.className = 'input_box';
        this.priceInput.type = 'number';
        this.priceInput.min = '0';
        this.priceInput.step = '0.01';
        this.priceInput.value = '0';
        this.priceInput.setAttribute('aria-label', t('invoice.column.price'));

        this.countInput = document.createElement('input');
        this.countInput.className = 'input_box';
        this.countInput.type = 'number';
        this.countInput.min = '0';
        this.countInput.step = '1';
        this.countInput.value = '1';
        this.countInput.setAttribute('aria-label', t('invoice.column.count'));

        this.totalDisplay = document.createElement('span');
        this.totalDisplay.className = 'price-count';
        this.totalDisplay.textContent = '0.00';

        this.nameInput.addEventListener('input', () => this.refreshSuggestions());
        this.nameInput.addEventListener('focus', () => this.refreshSuggestions());
        this.nameInput.addEventListener('blur', () => this.hideSuggestions());
        this.nameInput.addEventListener('keydown', (event) => this.handleNameKeydown(event));
        this.priceInput.addEventListener('input', () => this.update());
        this.countInput.addEventListener('input', () => this.update());

        this.element.append(
            this.productField,
            this.priceInput,
            this.countInput,
            this.totalDisplay
        );
    }

    get isEmpty() {
        return (
            this.nameInput.value.trim() === '' &&
            this.priceInput.value === '0' &&
            this.countInput.value === '1'
        );
    }

    get value() {
        return {
            productName: this.nameInput.value.trim(),
            price: toNumber(this.priceInput.value),
            quantity: toNumber(this.countInput.value),
        };
    }

    setValue({ productName = '', price = 0, quantity = 1 } = {}) {
        this.nameInput.value = productName;
        this.priceInput.value = String(price);
        this.countInput.value = String(quantity);
        this.hideSuggestions();
        this.update();
    }

    // Called while the name input is focused: show products whose name starts
    // with what has been typed. An empty input lists the first products.
    refreshSuggestions() {
        if (document.activeElement !== this.nameInput) return;

        const term = this.nameInput.value.trim().toLowerCase();
        const matches = [];

        for (const product of this.getProducts()) {
            const name = String(product?.name ?? '').trim();
            if (!name) continue;
            if (term && !name.toLowerCase().startsWith(term)) continue;

            matches.push(product);
            if (matches.length === 50) break;
        }

        this.renderSuggestions(matches);
    }

    renderSuggestions(products) {
        this.matches = products;
        this.activeIndex = -1;
        this.suggestions.replaceChildren();

        if (products.length === 0) {
            this.hideSuggestions();
            return;
        }

        products.forEach((product, index) => {
            const option = document.createElement('button');
            option.type = 'button';
            option.className = 'invoice-suggestion';
            option.id = `${this.listId}-option-${index}`;
            option.setAttribute('role', 'option');
            option.setAttribute('aria-selected', 'false');

            const label = document.createElement('span');
            label.className = 'invoice-suggestion-label';

            const name = document.createElement('span');
            name.className = 'invoice-suggestion-name';
            name.textContent = String(product.name ?? '');
            label.appendChild(name);

            const code = String(product.code ?? '').trim();
            if (code) {
                const codeLabel = document.createElement('span');
                codeLabel.className = 'invoice-suggestion-code';
                codeLabel.textContent = code;
                label.appendChild(codeLabel);
            }

            const price = document.createElement('span');
            price.className = 'invoice-suggestion-price';
            price.textContent = `${money(this.getPrice(product))} · ${t('invoice.stock', {
                count: toNumber(product.quantity),
            })}`;

            option.append(label, price);
            option.addEventListener('mousedown', (event) => event.preventDefault());
            option.addEventListener('click', () => this.chooseProduct(product));
            this.suggestions.appendChild(option);
        });

        this.suggestions.hidden = false;
        this.nameInput.setAttribute('aria-expanded', 'true');
    }

    hideSuggestions() {
        this.suggestions.hidden = true;
        this.suggestions.replaceChildren();
        this.matches = [];
        this.activeIndex = -1;
        this.nameInput.setAttribute('aria-expanded', 'false');
        this.nameInput.removeAttribute('aria-activedescendant');
    }

    setActive(index) {
        const options = [...this.suggestions.querySelectorAll('.invoice-suggestion')];
        if (options.length === 0) return;

        this.activeIndex = (index + options.length) % options.length;
        options.forEach((option, optionIndex) => {
            const active = optionIndex === this.activeIndex;
            option.classList.toggle('is-active', active);
            option.setAttribute('aria-selected', String(active));
        });

        const activeOption = options[this.activeIndex];
        this.nameInput.setAttribute('aria-activedescendant', activeOption.id);
        activeOption.scrollIntoView?.({ block: 'nearest' });
    }

    handleNameKeydown(event) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if (this.suggestions.hidden) this.refreshSuggestions();
            if (this.suggestions.hidden) return;

            event.preventDefault();
            if (this.matches.length === 0) return;

            if (event.key === 'ArrowDown') {
                this.setActive(this.activeIndex + 1);
            } else {
                this.setActive(
                    this.activeIndex <= 0 ? this.matches.length - 1 : this.activeIndex - 1
                );
            }
            return;
        }

        if (event.key === 'Enter' && !this.suggestions.hidden && this.activeIndex >= 0) {
            const product = this.matches[this.activeIndex];
            if (product) {
                event.preventDefault();
                this.chooseProduct(product);
            }
            return;
        }

        if (event.key === 'Escape' && !this.suggestions.hidden) {
            event.preventDefault();
            this.hideSuggestions();
            return;
        }

        if (event.key === 'Tab') {
            this.hideSuggestions();
        }
    }

    chooseProduct(product) {
        this.nameInput.value = String(product.name ?? '');

        const price = Number(this.getPrice(product));
        if (Number.isFinite(price)) {
            this.priceInput.value = String(price);
        }

        this.hideSuggestions();
        this.update();
        this.countInput.focus();
        this.countInput.select();
    }

    update() {
        const price = toNumber(this.priceInput.value);
        const count = toNumber(this.countInput.value);
        this.totalDisplay.textContent = money(price * count);
        this.element.dispatchEvent(new CustomEvent('row-updated', { bubbles: true }));
    }
}

const PURCHASE_FIELDS = [
    { key: 'code', label: 'field.code', type: 'text' },
    { key: 'buyPrice', label: 'field.buyPrice', type: 'number', min: '0', step: '0.01' },
    { key: 'sellPrice', label: 'field.sellPrice', type: 'number', min: '0', step: '0.01' },
    { key: 'quantity', label: 'field.stock', type: 'number', min: '1', step: '1' },
    { key: 'supplier', label: 'field.supplier', type: 'text' },
    { key: 'dollarPrice', label: 'field.dollarPrice', type: 'number', min: '0', step: '0.01' },
    { key: 'expiry', label: 'field.expiryDate', type: 'date' },
    { key: 'produced', label: 'field.productionDate', type: 'date' },
];

class PurchaseInvoiceRecord {
    constructor(getProducts = () => []) {
        this.getProducts = getProducts;
        this.fields = {};
        this.detailsTouched = false;

        this.element = document.createElement('div');
        this.element.className = 'invoice-row invoice-purchase-row';

        const nameField = document.createElement('label');
        nameField.className = 'invoice-field invoice-purchase-name';

        const nameLabel = document.createElement('span');
        nameLabel.className = 'invoice-field-label';
        nameLabel.textContent = t('field.productName');

        this.nameInput = document.createElement('input');
        this.nameInput.placeholder = t('field.productName');
        this.nameInput.setAttribute('aria-label', t('field.productName'));
        nameField.append(nameLabel, this.nameInput);

        this.nameSuggestions = attachProductSuggestions(this.nameInput, {
            getProducts: this.getProducts,
            getMeta: (product) => String(product?.code ?? '').trim(),
            listLabel: t('suggest.productList'),
            onChoose: (product) => this.applyProduct(product),
        });

        // Typing an exact product name fills the saved details even when the
        // user did not pick a suggestion.
        this.nameInput.addEventListener('change', () => this.applyExactMatch());

        this.element.appendChild(nameField);

        for (const field of PURCHASE_FIELDS) {
            const wrapper = document.createElement('label');
            wrapper.className = 'invoice-field';

            const label = document.createElement('span');
            label.className = 'invoice-field-label';
            label.textContent = t(field.label);

            const input = document.createElement('input');
            input.type = field.type;
            input.step = field.step ?? '';
            input.min = field.min ?? '';
            input.setAttribute('aria-label', t(field.label));
            if (field.key === 'quantity') {
                input.value = '1';
            } else if (field.type === 'number') {
                input.value = '0';
            }

            input.addEventListener('input', () => {
                this.detailsTouched = true;
                this.update();
            });

            this.fields[field.key] = input;
            wrapper.append(label, input);
            this.element.appendChild(wrapper);
        }

        const totalField = document.createElement('div');
        totalField.className = 'invoice-field invoice-purchase-total-field';

        const totalLabel = document.createElement('span');
        totalLabel.className = 'invoice-field-label';
        totalLabel.textContent = t('invoice.column.total');

        this.totalDisplay = document.createElement('span');
        this.totalDisplay.className = 'price-count invoice-purchase-total';

        totalField.append(totalLabel, this.totalDisplay);
        this.element.appendChild(totalField);

        this.update();
    }

    get isEmpty() {
        return (
            this.nameInput.value.trim() === '' &&
            this.fields.code.value.trim() === '' &&
            this.fields.supplier.value.trim() === '' &&
            toNumber(this.fields.buyPrice.value) === 0 &&
            toNumber(this.fields.sellPrice.value) === 0 &&
            toNumber(this.fields.dollarPrice.value) === 0 &&
            this.fields.expiry.value === '' &&
            this.fields.produced.value === '' &&
            toNumber(this.fields.quantity.value) === 1
        );
    }

    get value() {
        return {
            productName: this.nameInput.value.trim(),
            price: toNumber(this.fields.buyPrice.value),
            quantity: toNumber(this.fields.quantity.value),
        };
    }

    get productValue() {
        return {
            name: this.nameInput.value.trim(),
            code: this.fields.code.value.trim(),
            buyPrice: toNumber(this.fields.buyPrice.value),
            sellPrice: toNumber(this.fields.sellPrice.value),
            quantity: toNumber(this.fields.quantity.value),
            supplier: this.fields.supplier.value.trim(),
            dollarPrice: toNumber(this.fields.dollarPrice.value),
            expiry: this.fields.expiry.value,
            produced: this.fields.produced.value,
        };
    }

    findProduct(name) {
        const term = String(name ?? '').trim().toLowerCase();
        if (!term) return null;
        return this.getProducts().find(
            (product) => String(product?.name ?? '').trim().toLowerCase() === term
        ) ?? null;
    }

    applyProduct(product, { focusStock = true } = {}) {
        this.nameInput.value = String(product?.name ?? '');
        this.fields.code.value = String(product?.code ?? '');
        this.fields.buyPrice.value = String(toNumber(product?.buyPrice));
        this.fields.sellPrice.value = String(toNumber(product?.sellPrice));
        this.fields.supplier.value = String(product?.supplier ?? '');
        this.fields.dollarPrice.value = String(toNumber(product?.dollarPrice));
        this.fields.expiry.value = String(product?.expiry ?? '');
        this.fields.produced.value = String(product?.produced ?? '');
        this.detailsTouched = true;
        this.update();

        if (focusStock) {
            this.fields.quantity.focus();
            this.fields.quantity.select();
        }
    }

    setValue({ productName = '', price = 0, quantity = 1 } = {}) {
        this.nameInput.value = productName;
        this.fields.buyPrice.value = String(price);
        this.fields.quantity.value = String(quantity);

        const product = this.findProduct(productName);
        if (product) {
            this.applyProduct(product, { focusStock: false });
            this.fields.buyPrice.value = String(price);
            this.fields.quantity.value = String(quantity);
        }

        this.detailsTouched = false;
        this.nameSuggestions.hide();
        this.update();
    }

    applyExactMatch() {
        if (this.detailsTouched) return;

        const product = this.findProduct(this.nameInput.value);
        if (product) this.applyProduct(product, { focusStock: false });
    }

    // A saved invoice can be opened before the product list finishes loading.
    // Once the products arrive, fill the details for rows that already have a
    // product name, without replacing the invoice's own price or quantity.
    hydrateProductDetails() {
        if (this.detailsTouched) return;

        const product = this.findProduct(this.nameInput.value);
        if (!product) return;

        const price = this.fields.buyPrice.value;
        const quantity = this.fields.quantity.value;
        this.applyProduct(product, { focusStock: false });
        this.fields.buyPrice.value = price;
        this.fields.quantity.value = quantity;
        this.update();
    }

    refreshSuggestions() {
        this.nameSuggestions.refresh();
    }

    update() {
        const total = toNumber(this.fields.buyPrice.value) * toNumber(this.fields.quantity.value);
        this.totalDisplay.textContent = money(total);
        this.element.dispatchEvent(new CustomEvent('row-updated', { bubbles: true }));
    }
}

class TotalBox {
    constructor(scope) {
        this.scope = scope;

        this.element = document.createElement('div');
        this.element.className = 'total-box';

        const label = document.createElement('span');
        label.className = 'total-label';
        label.textContent = t('invoice.grandTotal');

        this.amountDisplay = document.createElement('span');
        this.amountDisplay.className = 'total-amount';
        this.amountDisplay.textContent = '0.00';

        this.element.append(label, this.amountDisplay);
    }

    calculate() {
        let sum = 0;
        for (const span of this.scope.querySelectorAll('.price-count')) {
            const value = parseFloat(span.textContent);
            if (!Number.isNaN(value)) sum += value;
        }
        this.amountDisplay.textContent = money(sum);
    }
}

class InvoiceSection {
    constructor({ mode = 'sale', onOpenInvoice = null } = {}) {
        this.currentId = null;
        this.mode = mode === 'view' ? 'view' : normalizeInvoiceType(mode);
        this.invoiceType = mode === 'view' ? 'sale' : this.mode;
        this.onOpenInvoice = onOpenInvoice;
        this.rows = [];
        this.products = [];
        this.suppliers = [];

        this.element = document.createElement('div');
        this.element.className = 'invoice-section';

        this.form = document.createElement('div');
        this.form.className = 'invoice-form';

        this.headInvoice = new HeadInvoice();
        this.headInvoice.top.enableSupplierSuggestions(() => this.suppliers);

        this.rowsContainer = document.createElement('div');
        this.rowsContainer.className = 'invoice-rows';

        this.totalBox = new TotalBox(this.rowsContainer);
        this.plusBox = new PlusBox(t('common.addRow'), () => this.addNewRow());

        this.saveBtn = new SubmitBox(t('invoice.save'), () => this.save());
        this.newBtn = new SpecialBox(t('common.new'), () => this.reset());

        this.status = document.createElement('p');
        this.status.className = 'invoice-status';

        this.saved = document.createElement('section');
        this.saved.className = 'invoice-saved';

        this.rowsContainer.addEventListener('row-updated', () => {
            this.totalBox.calculate();
        });

        this.form.append(
            this.headInvoice.element,
            this.rowsContainer,
            this.totalBox.element,
            this.plusBox.element
        );

        this.element.append(this.form, this.saved, this.status);

        this.addNewRow();
        this.loadProducts();
        if (this.invoiceType === 'purchase') this.loadSuppliers();
        this.setMode(this.mode);
    }

    setMode(mode) {
        const next = mode === 'view' ? 'view' : normalizeInvoiceType(mode);

        if (next !== 'view' && next !== this.invoiceType) {
            this.resetForType(next);
        }

        this.mode = next;
        this.form.hidden = next === 'view';
        this.saved.hidden = next !== 'view';

        if (next !== 'view') {
            this.invoiceType = next;
            this.headInvoice.top.setType(next);
        }
        this.headInvoice.bottom.element.hidden = this.invoiceType === 'purchase';

        if (next === 'view') {
            this.loadSaved();
        }
    }

    resetForType(type) {
        this.invoiceType = normalizeInvoiceType(type);
        this.currentId = null;
        this.headInvoice.top.setType(this.invoiceType);
        this.headInvoice.bottom.element.hidden = this.invoiceType === 'purchase';
        this.headInvoice.top.clear();
        this.clearRows();
        this.setStatus(
            t('invoice.newType', { type: invoiceTypeLabel(this.invoiceType).toLowerCase() })
        );
    }

    async loadProducts() {
        try {
            this.products = await getDataBackend('product');
        } catch (err) {
            console.error('Could not load products for invoice suggestions:', err);
            this.products = [];
        }

        for (const row of this.rows) {
            row.refreshSuggestions();
            if (row instanceof PurchaseInvoiceRecord) {
                row.hydrateProductDetails();
            }
        }
    }

    async loadSuppliers() {
        try {
            this.suppliers = await getDataBackend('supplier');
        } catch (err) {
            console.error('Could not load suppliers for invoice suggestions:', err);
            this.suppliers = [];
        }
        this.headInvoice.top.refreshSupplierSuggestions();
    }

    setStatus(text, isError = false) {
        this.status.textContent = text;
        this.status.classList.toggle('invoice-status--error', isError);
    }

    addNewRow() {
        let row;
        if (this.invoiceType === 'purchase') {
            row = new PurchaseInvoiceRecord(() => this.products);
        } else {
            const priceKey = INVOICE_TYPES[this.invoiceType].priceKey;
            row = new InvoiceRecord(
                () => this.products,
                (product) => product[priceKey]
            );
        }
        this.rows.push(row);
        this.rowsContainer.appendChild(row.element);
        this.totalBox.calculate();
        return row;
    }

    clearRows() {
        this.rows = [];
        this.rowsContainer.replaceChildren();
        this.addNewRow();
    }

    collectInvoice() {
        const items = this.rows
            .filter((row) => !row.isEmpty)
            .map((row) => row.value);

        if (items.length === 0) {
            this.setStatus(t('invoice.addItemFirst'), true);
            return null;
        }
        if (items.some((item) => item.productName === '')) {
            this.setStatus(t('invoice.itemNeedsName'), true);
            return null;
        }
        if (items.some((item) => item.price < 0 || item.quantity <= 0)) {
            this.setStatus(t('invoice.itemNeedsValues'), true);
            return null;
        }

        return {
            id: this.currentId ?? 0,
            type: this.invoiceType,
            ...this.headInvoice.top.value,
            items,
        };
    }

    // Purchase rows carry the full product record. The invoice save already
    // moves stock for products that existed when it ran. This method then
    // updates those products and inserts the new ones, using the row's Stock
    // as the starting stock for a product that did not exist yet.
    async syncPurchaseProducts() {
        if (this.invoiceType !== 'purchase') return '';

        const rows = this.rows.filter(
            (row) => row instanceof PurchaseInvoiceRecord && !row.isEmpty
        );
        if (rows.length === 0) return '';

        let products;
        try {
            products = await getDataBackend('product');
        } catch (err) {
            console.error('Could not reload products after saving the invoice:', err);
            return t('invoice.syncFailed');
        }
        this.products = products;

        const findExisting = (name) => {
            const term = String(name ?? '').trim().toLowerCase();
            if (!term) return null;
            return products.find(
                (product) => String(product?.name ?? '').trim().toLowerCase() === term
            ) ?? null;
        };

        const groups = new Map();
        for (const row of rows) {
            const value = row.productValue;
            if (!value.name) continue;

            const existing = findExisting(value.name);
            const key = existing ? `id:${existing.id}` : `name:${value.name.toLowerCase()}`;

            let group = groups.get(key);
            if (!group) {
                group = { existing, value, quantity: 0 };
                groups.set(key, group);
            }
            group.quantity += value.quantity;
        }

        let savedNew = 0;
        let savedExisting = 0;
        let failures = 0;

        for (const group of groups.values()) {
            const { existing, value, quantity } = group;
            const record = { ...value };

            if (existing) {
                const sameName =
                    String(existing.name ?? '').trim().toLowerCase() ===
                    value.name.trim().toLowerCase();

                record.id = existing.id;
                // The invoice already added the row's stock when the name
                // matched. A renamed product was not found during the invoice
                // save, so its purchased quantity is added here instead.
                record.quantity = sameName
                    ? toNumber(existing.quantity)
                    : toNumber(existing.quantity) + quantity;
            } else {
                // The invoice could not move stock for a product that did not
                // exist yet, so the purchased quantity becomes its stock.
                record.quantity = quantity;
            }

            try {
                await saveDataBackend('product', record);
                if (existing) {
                    savedExisting += 1;
                } else {
                    savedNew += 1;
                }
            } catch (err) {
                console.error('Could not save invoice product:', value.name, err);
                failures += 1;
            }
        }

        await this.loadProducts();

        const notes = [];
        if (savedExisting > 0) {
            notes.push(tPlural('invoice.syncUpdated', savedExisting));
        }
        if (savedNew > 0) {
            notes.push(tPlural('invoice.syncCreated', savedNew));
        }
        if (failures > 0) {
            notes.push(tPlural('invoice.syncFailedItem', failures));
        }

        return notes.length > 0
            ? t('invoice.syncNote', { notes: notes.join(t('common.listSeparator')) })
            : '';
    }

    async saveNewSupplier(invoice) {
        const name = String(invoice.customerName ?? '').trim();
        if (!name) return '';

        let suppliers = this.suppliers;
        try {
            suppliers = await getDataBackend('supplier');
            this.suppliers = suppliers;
        } catch (err) {
            console.error('Could not refresh suppliers before saving:', err);
        }

        const exists = suppliers.some(
            (supplier) => String(supplier?.name ?? '').trim().toLowerCase() === name.toLowerCase()
        );
        if (exists) return '';

        try {
            const response = await saveDataBackend('supplier', {
                name,
                phone: String(invoice.customerPhone ?? '').trim(),
            });
            if (Array.isArray(response?.saved)) {
                this.suppliers.push(...response.saved);
            }
            return t('invoice.supplierSaved');
        } catch (err) {
            console.error('Could not save the new supplier:', err);
            return t('invoice.supplierFailed');
        }
    }

    async save() {
        const invoice = this.collectInvoice();
        if (!invoice) return;

        this.saveBtn.element.disabled = true;
        this.setStatus(t('common.saving'));

        try {
            const response = await saveInvoiceBackend(invoice);
            const saved = response.invoice;
            const isPurchase = normalizeInvoiceType(saved.type) === 'purchase';
            const supplierNote = isPurchase ? await this.saveNewSupplier(saved) : '';
            const productNote = isPurchase ? await this.syncPurchaseProducts() : '';
            this.currentId = saved.id;
            this.invoiceType = normalizeInvoiceType(saved.type);
            this.headInvoice.top.setType(this.invoiceType);
            this.setStatus(
                [
                    t('invoice.savedStatus', {
                        type: invoiceTypeLabel(saved.type).toLowerCase(),
                        id: saved.id,
                    }),
                    supplierNote,
                    productNote,
                ]
                    .filter(Boolean)
                    .join(' ')
            );
            await this.loadProducts();
        } catch (err) {
            console.error(err);
            this.setStatus(err.message || t('invoice.saveFailed'), true);
        } finally {
            this.saveBtn.element.disabled = false;
        }
    }

    reset() {
        this.resetForType(this.invoiceType);
    }

    loadInvoice(invoice) {
        const type = normalizeInvoiceType(invoice.type);
        this.invoiceType = type;
        this.mode = type;
        this.form.hidden = false;
        this.saved.hidden = true;
        this.headInvoice.top.setType(type);
        this.headInvoice.bottom.element.hidden = type === 'purchase';

        this.currentId = invoice.id;
        this.headInvoice.top.setValue(invoice);

        this.rows = [];
        this.rowsContainer.replaceChildren();

        const items = Array.isArray(invoice.items) && invoice.items.length > 0
            ? invoice.items
            : [{}];

        for (const item of items) {
            const row = this.addNewRow();
            row.setValue(item);
        }

        this.totalBox.calculate();
        this.setStatus(
            t('invoice.editing', { type: invoiceTypeLabel(type).toLowerCase(), id: invoice.id })
        );
        this.element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    async loadSaved() {
        try {
            const invoices = await getInvoicesBackend();
            this.renderSaved(invoices);
        } catch (err) {
            console.error(err);
            this.renderSaved([], err.message || t('invoice.savedFailed'));
        }
    }

    renderSaved(invoices, error = '') {
        const title = document.createElement('h2');
        title.textContent = t('invoice.savedTitle');

        const message = document.createElement('p');
        message.className = 'invoice-saved-message';

        if (error) {
            message.textContent = error;
            message.classList.add('invoice-saved-message--error');
            this.saved.replaceChildren(title, message);
            return;
        }

        if (invoices.length === 0) {
            message.textContent = t('invoice.savedEmpty');
            this.saved.replaceChildren(title, message);
            return;
        }

        const table = document.createElement('table');
        table.className = 'invoice-saved-table';

        const thead = document.createElement('thead');
        const headRow = document.createElement('tr');
        for (const label of [
            t('invoice.table.id'),
            t('invoice.table.date'),
            t('invoice.table.type'),
            t('invoice.table.party'),
            t('invoice.table.items'),
            t('invoice.table.total'),
            t('invoice.table.actions'),
        ]) {
            const th = document.createElement('th');
            th.scope = 'col';
            th.textContent = label;
            headRow.appendChild(th);
        }
        thead.appendChild(headRow);

        const tbody = document.createElement('tbody');
        for (const invoice of invoices) {
            const row = document.createElement('tr');

            const id = document.createElement('td');
            id.textContent = String(invoice.id);

            const date = document.createElement('td');
            date.textContent = formatDate(invoice.createdAt);

            const type = document.createElement('td');
            const typeBadge = document.createElement('span');
            typeBadge.className = `invoice-type invoice-type--${normalizeInvoiceType(invoice.type)}`;
            typeBadge.textContent = t(`invoice.type.${normalizeInvoiceType(invoice.type)}`);
            type.appendChild(typeBadge);

            const customer = document.createElement('td');
            customer.textContent = invoice.customerName || '—';
            if (invoice.customerPhone) {
                customer.textContent += ` (${invoice.customerPhone})`;
            }

            const items = document.createElement('td');
            items.className = 'invoice-num';
            items.textContent = String(Array.isArray(invoice.items) ? invoice.items.length : 0);

            const total = document.createElement('td');
            total.className = 'invoice-num';
            total.textContent = money(invoice.total);

            const actions = document.createElement('td');
            actions.className = 'invoice-actions';

            const open = document.createElement('button');
            open.type = 'button';
            open.className = 'invoice-link';
            open.textContent = t('common.open');
            open.setAttribute('aria-label', t('invoice.openAria', { id: invoice.id }));
            open.addEventListener('click', () => {
                if (this.onOpenInvoice) {
                    this.onOpenInvoice(invoice);
                } else {
                    this.loadInvoice(invoice);
                }
            });

            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'invoice-link invoice-link--danger';
            remove.textContent = t('common.delete');
            remove.setAttribute('aria-label', t('invoice.deleteAria', { id: invoice.id }));
            remove.addEventListener('click', () => this.remove(invoice.id));

            actions.append(open, remove);
            row.append(id, date, type, customer, items, total, actions);
            tbody.appendChild(row);
        }

        table.append(thead, tbody);
        this.saved.replaceChildren(title, table);
    }

    async remove(id) {
        if (!window.confirm(t('invoice.confirmDelete', { id }))) {
            return;
        }

        try {
            await deleteInvoiceBackend(id);
            if (this.currentId === id) {
                this.reset();
            }
            this.setStatus(t('invoice.deleted', { id }));
            await this.loadSaved();
            await this.loadProducts();
        } catch (err) {
            console.error(err);
            this.setStatus(err.message || t('invoice.deleteFailed'), true);
        }
    }
}

const takeQueuedInvoice = (type) => {
    const invoice = queuedInvoice;
    queuedInvoice = null;
    return invoice && normalizeInvoiceType(invoice.type) === type ? invoice : null;
};

export function createInvoicePd(onNavigate) {
    const back = new SpecialBox(t('common.back'), () => onNavigate('home'));
    const purchase = new SpecialBox(t('invoice.purchase'), () => onNavigate('PurchaseInvoicePd'));
    const sale = new SpecialBox(t('invoice.sale'), () => onNavigate('SaleInvoicePd'));
    const view = new SpecialBox(t('invoice.viewAll'), () => onNavigate('ViewInvoicePd'));

    return new OptionList(
        [back, purchase, sale, view],
        'entity-pd invoice-options'
    ).element;
}

export function createInvoiceFormPd(type, onNavigate) {
    const invoiceType = normalizeInvoiceType(type);

    const invoicePd = document.createElement('div');
    invoicePd.className = 'invoice-pd invoice-form-pd';

    const header = document.createElement('div');
    header.className = 'invoice-header';

    const back = new SpecialBox(t('common.back'), () => onNavigate('invoice'));
    const name = new NameBox(invoiceTypeLabel(invoiceType));
    const print = new SpecialBox(t('common.print'), () => window.print());

    const section = new InvoiceSection({ mode: invoiceType });

    const queued = takeQueuedInvoice(invoiceType);
    if (queued) section.loadInvoice(queued);

    header.append(
        back.element,
        name.element,
        section.saveBtn.element,
        section.newBtn.element,
        print.element
    );

    invoicePd.append(header, section.element);
    return invoicePd;
}

export function createInvoiceViewPd(onNavigate) {
    const invoicePd = document.createElement('div');
    invoicePd.className = 'invoice-pd invoice-view-pd';

    const header = document.createElement('div');
    header.className = 'invoice-header';

    const back = new SpecialBox(t('common.back'), () => onNavigate('invoice'));
    const name = new NameBox(t('invoice.viewAll'));

    const section = new InvoiceSection({
        mode: 'view',
        onOpenInvoice: (invoice) => {
            queuedInvoice = invoice;
            const next = normalizeInvoiceType(invoice.type) === 'purchase'
                ? 'PurchaseInvoicePd'
                : 'SaleInvoicePd';
            onNavigate(next);
        },
    });

    header.append(back.element, name.element);
    invoicePd.append(header, section.element);
    return invoicePd;
}
