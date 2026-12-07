// Product-name autocomplete for a text input.
//
// The input is wrapped in a positioned box so a listbox can open underneath it.
// Names are filtered by prefix as the user types, and the list can be used
// with the mouse, the arrow keys, Enter and Escape. Lookups are local: the
// caller supplies the product records, so typing never calls the API.

import { t } from './i18n.js';

let nextListId = 0;

const MAX_RESULTS = 50;

export function attachProductSuggestions(input, options = {}) {
    const {
        getProducts = () => [],
        onChoose = null,
        getMeta = null,
        listLabel = t('suggest.productList'),
    } = options;

    const listId = `product-name-list-${++nextListId}`;

    const holder = document.createElement('div');
    holder.className = 'name-suggest-field';

    const suggestions = document.createElement('div');
    suggestions.className = 'name-suggestions';
    suggestions.id = listId;
    suggestions.setAttribute('role', 'listbox');
    suggestions.setAttribute('aria-label', listLabel);
    suggestions.hidden = true;

    input.setAttribute('autocomplete', 'off');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', listId);

    input.parentNode.insertBefore(holder, input);
    holder.append(input, suggestions);

    let matches = [];
    let activeIndex = -1;
    let requestId = 0;

    const hide = () => {
        suggestions.hidden = true;
        suggestions.replaceChildren();
        matches = [];
        activeIndex = -1;
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
    };

    const choose = (product) => {
        input.value = String(product?.name ?? '');
        hide();
        if (onChoose) onChoose(product);
    };

    const render = (products) => {
        matches = products;
        activeIndex = -1;
        suggestions.replaceChildren();

        if (products.length === 0) {
            hide();
            return;
        }

        products.forEach((product, index) => {
            const option = document.createElement('button');
            option.type = 'button';
            option.className = 'name-suggestion';
            option.id = `${listId}-option-${index}`;
            option.setAttribute('role', 'option');
            option.setAttribute('aria-selected', 'false');

            const name = document.createElement('span');
            name.className = 'name-suggestion-name';
            name.textContent = String(product?.name ?? '');

            const metaText = getMeta ? String(getMeta(product) ?? '').trim() : '';
            if (metaText) {
                const meta = document.createElement('span');
                meta.className = 'name-suggestion-meta';
                meta.textContent = metaText;
                option.append(name, meta);
            } else {
                option.append(name);
            }

            option.addEventListener('mousedown', (event) => event.preventDefault());
            option.addEventListener('click', () => choose(product));
            suggestions.appendChild(option);
        });

        suggestions.hidden = false;
        input.setAttribute('aria-expanded', 'true');
    };

    const refresh = async () => {
        if (document.activeElement !== input) return;

        const current = ++requestId;

        let products;
        try {
            products = await getProducts();
        } catch (err) {
            console.error('Could not load suggestions:', err);
            return;
        }

        if (current !== requestId || document.activeElement !== input) return;

        const term = input.value.trim().toLowerCase();
        const found = [];

        for (const product of Array.isArray(products) ? products : []) {
            const name = String(product?.name ?? '').trim();
            if (!name) continue;
            if (term && !name.toLowerCase().startsWith(term)) continue;

            found.push(product);
            if (found.length === MAX_RESULTS) break;
        }

        render(found);
    };

    const setActive = (index) => {
        const options = [...suggestions.querySelectorAll('.name-suggestion')];
        if (options.length === 0) return;

        activeIndex = (index + options.length) % options.length;
        options.forEach((option, optionIndex) => {
            const active = optionIndex === activeIndex;
            option.classList.toggle('is-active', active);
            option.setAttribute('aria-selected', String(active));
        });

        const activeOption = options[activeIndex];
        input.setAttribute('aria-activedescendant', activeOption.id);
        activeOption.scrollIntoView?.({ block: 'nearest' });
    };

    const handleKeydown = (event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if (suggestions.hidden) {
                refresh();
                return;
            }

            event.preventDefault();
            event.stopImmediatePropagation();
            if (matches.length === 0) return;

            if (event.key === 'ArrowDown') {
                setActive(activeIndex + 1);
            } else {
                setActive(activeIndex <= 0 ? matches.length - 1 : activeIndex - 1);
            }
            return;
        }

        if (event.key === 'Enter' && !suggestions.hidden && activeIndex >= 0) {
            const product = matches[activeIndex];
            if (product) {
                event.preventDefault();
                event.stopImmediatePropagation();
                choose(product);
            }
            return;
        }

        if (event.key === 'Escape' && !suggestions.hidden) {
            event.preventDefault();
            event.stopImmediatePropagation();
            hide();
            return;
        }

        if (event.key === 'Tab') {
            hide();
        }
    };

    input.addEventListener('focus', refresh);
    input.addEventListener('click', refresh);
    input.addEventListener('input', refresh);
    input.addEventListener('blur', hide);
    input.addEventListener('keydown', handleKeydown);

    return { refresh, hide };
}
