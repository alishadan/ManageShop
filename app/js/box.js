import { t } from './i18n.js';

export class SpecialBox {
    constructor(text, callback, route) {
        this.element = document.createElement('button');
        this.element.type = 'button';
        this.element.className = 'special_box';
        this.element.textContent = text;
        this.element.addEventListener('click', () => {
            if (callback) callback(route ?? text.toLowerCase());
        });
    }
}

// Stacked option menu used by the main page and every sub-main page. Each
// option gets its own div row so the choices read one per line instead of
// flowing across the page as inline boxes.
export class OptionList {
    constructor(boxes = [], extraClassName = '') {
        this.element = document.createElement('div');
        this.element.className = `pd__inner option-list${extraClassName ? ` ${extraClassName}` : ''}`;

        for (const box of boxes) {
            const row = document.createElement('div');
            row.className = 'option-row';
            row.appendChild(box.element);
            this.element.appendChild(row);
        }
    }
}

export class BlackBox {
    constructor(text, callback, route) {
        this.element = document.createElement('span');
        this.element.className = 'black_box';
        this.element.textContent = text;
        this.element.addEventListener('click', () => {
            if (callback) callback(route ?? text.toLowerCase());
        });
    }
}

export class NameBox {
    constructor(text) {
        this.element = document.createElement('div');
        this.element.className = 'name_box';
        this.element.textContent = text;
    }
}

export class RawBox {
    constructor(text) {
        this.element = document.createElement('span');
        this.element.className = 'raw_box';
        this.element.textContent = text;
    }
}

export class PlusBox {
    constructor(text, onAddCallback) {
        // Support both PlusBox(callback) and PlusBox(text, callback).
        if (typeof text === 'function') {
            onAddCallback = text;
            text = t('common.addItem');
        }

        this.onAddCallback = onAddCallback;

        this.element = document.createElement('button');
        this.element.type = 'button';
        this.element.className = 'plus_box';
        this.element.textContent = text;

        this.element.addEventListener('click', () => {
            if (typeof this.onAddCallback === 'function') {
                this.onAddCallback();
            }
        });
    }
}

export class SubmitBox {
    constructor(text, onAddCallback) {
        // Support both SubmitBox(callback) and SubmitBox(text, callback).
        if (typeof text === 'function') {
            onAddCallback = text;
            text = t('common.submit');
        }

        this.onAddCallback = onAddCallback;

        this.element = document.createElement('button');
        this.element.type = 'button';
        this.element.className = 'submit-box';
        this.element.textContent = text;

        this.element.addEventListener('click', () => {
            if (typeof this.onAddCallback === 'function') {
                this.onAddCallback();
            }
        });
    }
}

export class TextBox {
    constructor(data) {
        this.element = document.createElement('div');
        this.element.className = 'text_box';
        this.element.textContent = data;
    }
}

export class TopBar {
    constructor(actionKey, entityType, onNavigate, backRoute = '') {
        this.element = document.createElement('div');
        this.element.className = 'entity-header';

        // actionKey is one of add/view/search/edit; the page heading comes from
        // the translation that combines the action with the entity name.
        const entity = entityType ? t(`entity.${entityType}`) : '';
        this.name = new NameBox(t(`topbar.${actionKey}`, { entity }));
        this.backBtn = new SpecialBox(t('common.back'), () =>
            onNavigate(backRoute || entityType || 'home')
        );

        this.element.appendChild(this.name.element);
        this.element.appendChild(this.backBtn.element);
    }
}
