import { OptionList, SpecialBox } from './box.js';
import { ENTITIES } from './entities.js';
import { createInvoicePd, createInvoiceFormPd, createInvoiceViewPd } from './invoice.js';
import { createAboutPd } from './aboutPD.js';
import { createEntityPd } from './entityPd.js';
import { AddEntity } from './AddEntity.js';
import { ViewEntity } from './viewEntity.js';
import { SearchEntity } from './searchEntity.js';
import { EditEntity } from './editEntity.js';

const ACTIONS = {
    add: AddEntity,
    view: ViewEntity,
    search: SearchEntity,
    edit: EditEntity,
};

function createMainPd(onNavigate) {
    const invoice = new SpecialBox('INVOICE', () => onNavigate('invoice'));
    const customer = new SpecialBox('CUSTOMER', () => onNavigate('customer'));
    const product = new SpecialBox('PRODUCTS', () => onNavigate('product'));
    const supplier = new SpecialBox('SUPPLIER', () => onNavigate('supplier'));

    return new OptionList([invoice, customer, product, supplier]).element;
}

// Returns a function that builds the page for `type`, or null when unknown.
// Matching is case-insensitive so "AddproductPd" and "AddProductPd" both work.
function viewFor(type, onNavigate) {
    if (type === 'home') return () => createMainPd(onNavigate);
    if (type === 'about') return () => createAboutPd();
    if (type === 'invoice') return () => createInvoicePd(onNavigate);

    const invoiceAction = /^(purchase|sale)invoicepd$/i.exec(type || '');
    if (invoiceAction) {
        return () => createInvoiceFormPd(invoiceAction[1].toLowerCase(), onNavigate);
    }
    if (/^viewinvoicepd$/i.test(type || '')) {
        return () => createInvoiceViewPd(onNavigate);
    }

    if (ENTITIES.includes(type)) {
        return () => createEntityPd(type, onNavigate);
    }

    const match = /^(add|view|search|edit)(product|customer|supplier)pd$/i.exec(type || '');
    if (match) {
        const action = ACTIONS[match[1].toLowerCase()];
        const entity = match[2].toLowerCase();
        return () => action(entity, onNavigate);
    }

    return null;
}

export class Pd {
    constructor(type, onNavigate) {
        this.element = this.build(type, onNavigate);
    }

    build(type, onNavigate) {
        const element = document.createElement('div');
        element.className = `pd pd--${type}`;

        const view = viewFor(type, onNavigate);
        if (!view) {
            element.textContent = 'Page not found';
            return element;
        }

        const content = view();

        if (content instanceof Promise) {
            const pending = document.createElement('div');
            pending.className = 'pd__pending';
            pending.textContent = 'Loading…';
            element.appendChild(pending);

            content
                .then((node) => pending.replaceWith(node))
                .catch((err) => {
                    console.error(`Failed to build "${type}" page:`, err);
                    pending.textContent = 'Failed to load page.';
                });
        } else if (content) {
            element.appendChild(content);
        }

        return element;
    }
}
