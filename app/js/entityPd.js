import { OptionList, SpecialBox } from './box.js';

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export function createEntityPd(entityName, onNavigate) {
    const entity = capitalize(entityName);

    const back = new SpecialBox('Back', () => onNavigate('home'));
    const add = new SpecialBox(`Add ${entity}`, () => onNavigate(`Add${entity}Pd`));
    const view = new SpecialBox(`View ${entity}s`, () => onNavigate(`View${entity}Pd`));
    const search = new SpecialBox(`Search ${entity}`, () => onNavigate(`Search${entity}Pd`));
    const edit = new SpecialBox(`Edit ${entity}`, () => onNavigate(`Edit${entity}Pd`));

    return new OptionList(
        [back, add, view, search, edit],
        'entity-pd'
    ).element;
}
