import { OptionList, SpecialBox } from './box.js';
import { t } from './i18n.js';

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export function createEntityPd(entityName, onNavigate) {
    const entity = t(`entity.${entityName}`);
    const entities = t(`entity.${entityName}s`);
    const route = capitalize(entityName);

    // Like the invoice menu, the entity menu only offers the entry points:
    // Back, Add and View. Search and Edit live inside the View list.
    const back = new SpecialBox(t('common.back'), () => onNavigate('home'));
    const add = new SpecialBox(t('entityPage.add', { entity }), () => onNavigate(`Add${route}Pd`));
    const view = new SpecialBox(t('entityPage.view', { entities }), () => onNavigate(`View${route}Pd`));

    return new OptionList(
        [back, add, view],
        'entity-pd'
    ).element;
}
