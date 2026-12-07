import { PlusBox, SubmitBox, TextBox, TopBar } from './box.js';
import { saveDataBackend } from './api.js';
import { fieldsFor, isEntity } from './entities.js';
import { t } from './i18n.js';

class EntityRecord {
    constructor(columns) {
        this.columns = columns;
        this.inputs = {};

        this.element = document.createElement('tr');

        for (const column of columns) {
            const label = t(column.labels.add);

            const cell = document.createElement('td');
            const input = document.createElement('input');
            input.type = column.type;
            input.name = column.key;
            input.placeholder = label;
            input.setAttribute('aria-label', label);

            cell.appendChild(input);
            this.element.appendChild(cell);
            this.inputs[column.key] = input;
        }
    }

    get isEmpty() {
        return Object.values(this.inputs).every((input) => input.value.trim() === '');
    }

    get value() {
        const record = {};

        for (const column of this.columns) {
            const raw = this.inputs[column.key].value.trim();

            if (column.type === 'number') {
                const number = Number(raw);
                record[column.key] = raw === '' || !Number.isFinite(number) ? null : number;
            } else {
                record[column.key] = raw;
            }
        }

        return record;
    }
}

export class AddEntitySection {
    constructor(entityType) {
        this.entityType = entityType;
        this.rowInstances = [];

        this.element = document.createElement('div');
        this.element.className = `add-entity-section add-${entityType}-section`;

        if (!isEntity(entityType)) {
            this.element.textContent = t('add.unknownEntity', { entity: entityType });
            return;
        }

        this.columns = fieldsFor(entityType);

        this.table = document.createElement('table');
        this.table.className = 'add-table';

        const thead = document.createElement('thead');
        const headRow = document.createElement('tr');
        for (const column of this.columns) {
            const th = document.createElement('th');
            th.scope = 'col';
            th.textContent = t(column.labels.add);
            headRow.appendChild(th);
        }
        thead.appendChild(headRow);

        this.tbody = document.createElement('tbody');
        this.table.append(thead, this.tbody);

        this.scroll = document.createElement('div');
        this.scroll.className = 'add-table-wrap';
        this.scroll.appendChild(this.table);

        this.plusBox = new PlusBox(t('common.addRow'), () => this.addRow());
        this.submitBtn = new SubmitBox(t('common.saveAll'), () => this.submit());

        this.result = new TextBox('');
        this.result.element.hidden = true;

        this.element.append(
            this.scroll,
            this.plusBox.element,
            this.result.element
        );

        this.addRow();
    }

    addRow() {
        const row = new EntityRecord(this.columns);
        this.rowInstances.push(row);
        this.tbody.appendChild(row.element);
        return row;
    }

    clearRows() {
        this.rowInstances = [];
        this.tbody.replaceChildren();
        this.addRow();
    }

    collectRecords() {
        return this.rowInstances
            .filter((row) => !row.isEmpty)
            .map((row) => row.value);
    }

    showResult(message, isError = false) {
        this.result.element.textContent = message;
        this.result.element.hidden = false;
        this.result.element.classList.toggle('text_box--error', isError);
    }

    async submit() {
        const records = this.collectRecords();
        if (records.length === 0) {
            this.showResult(t('add.nothing'), true);
            return;
        }

        this.submitBtn.element.disabled = true;
        this.showResult(t('common.saving'));

        try {
            await saveDataBackend(this.entityType, records);

            this.showResult(
                t('add.saved', {
                    count: records.length,
                    entity: t(`entity.${this.entityType}`).toLowerCase(),
                })
            );
            this.clearRows();
        } catch (err) {
            console.error(err);
            this.showResult(err.message || t('add.failed'), true);
        } finally {
            this.submitBtn.element.disabled = false;
        }
    }
}

export function AddEntity(entityType, onNavigate) {
    const addEntityPd = document.createElement('div');
    addEntityPd.className = 'add-entity-pd';

    const topBar = new TopBar('add', entityType, onNavigate);
    const section = new AddEntitySection(entityType);

    // Submit lives in the header next to Back, as described in the design.
    if (section.submitBtn) {
        topBar.element.insertBefore(section.submitBtn.element, topBar.backBtn.element);
    }

    addEntityPd.append(topBar.element, section.element);
    return addEntityPd;
}
