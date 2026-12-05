export class SpecialBox {
    constructor(text, callback) {
        this.element = document.createElement('button');
        this.element.type = 'button';
        this.element.className = 'special_box';
        this.element.textContent = text;
        this.element.addEventListener('click', () => {
            if (callback) callback(text.toLowerCase());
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
    constructor(text, callback) {
        this.element = document.createElement('span');
        this.element.className = 'black_box';
        this.element.textContent = text;
        this.element.addEventListener('click', () => {
            if (callback) callback(text.toLowerCase());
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
            text = 'ADD ITEM';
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
            text = 'Submit';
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
    constructor(action, entityType, onNavigate) {
        this.element = document.createElement('div');
        this.element.className = 'entity-header';

        const label = entityType ? entityType.charAt(0).toUpperCase() + entityType.slice(1) : '';
        this.name = new NameBox(`${action} ${label}`.trim());
        this.backBtn = new SpecialBox('Back', () => onNavigate(entityType || 'home'));

        this.element.appendChild(this.name.element);
        this.element.appendChild(this.backBtn.element);
    }
}
