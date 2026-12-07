// Shared entity metadata.
//
// Field keys and input types are declared once here. Each screen picks the
// translation key it needs from `labels`, so Add, View, Search and Edit cannot
// drift apart when a field is added or renamed. Labels are i18n keys; screens
// resolve them with t() so the text follows the chosen language.

const humanFields = [
    {
        key: 'name',
        type: 'text',
        labels: { add: 'field.name', edit: 'field.name', view: 'field.name', search: 'field.name' },
    },
    {
        key: 'phone',
        type: 'tel',
        labels: { add: 'field.telephone', edit: 'field.phone', view: 'field.phone', search: 'field.phone' },
    },
];

export const ENTITY_FIELDS = {
    product: [
        {
            key: 'name',
            type: 'text',
            labels: {
                add: 'field.productName',
                edit: 'field.productName',
                view: 'field.name',
                search: 'field.name',
            },
        },
        {
            key: 'code',
            type: 'text',
            labels: { add: 'field.code', edit: 'field.productCode', view: 'field.code', search: 'field.code' },
        },
        {
            key: 'buyPrice',
            type: 'number',
            labels: {
                add: 'field.buyPrice',
                edit: 'field.purchasePrice',
                view: 'field.buyPrice',
                search: 'field.buyPrice',
            },
        },
        {
            key: 'sellPrice',
            type: 'number',
            labels: {
                add: 'field.sellPrice',
                edit: 'field.salePrice',
                view: 'field.sellPrice',
                search: 'field.sellPrice',
            },
        },
        {
            key: 'quantity',
            type: 'number',
            labels: { add: 'field.stock', edit: 'field.stock', view: 'field.stock', search: 'field.stock' },
        },
        {
            key: 'supplier',
            type: 'text',
            labels: { add: 'field.supplier', edit: 'field.supplier', view: 'field.supplier', search: 'field.supplier' },
        },
        {
            key: 'dollarPrice',
            type: 'number',
            labels: { add: 'field.dollarPrice', edit: 'field.dollarPrice', view: 'field.dollarPrice' },
        },
        {
            key: 'expiry',
            type: 'date',
            labels: { add: 'field.expiryDate', edit: 'field.expiryDate', view: 'field.expiry' },
        },
        {
            key: 'produced',
            type: 'date',
            labels: { add: 'field.productionDate', edit: 'field.productionDate', view: 'field.produced' },
        },
    ],
    customer: humanFields,
    supplier: humanFields,
};

export const ENTITIES = Object.keys(ENTITY_FIELDS);

// Only these fields are shown in search results.
const SEARCH_KEYS = {
    product: ['name', 'code', 'buyPrice', 'sellPrice', 'quantity', 'supplier'],
    customer: ['name', 'phone'],
    supplier: ['name', 'phone'],
};

export function isEntity(name) {
    return Object.hasOwn(ENTITY_FIELDS, String(name ?? '').toLowerCase());
}

export function fieldsFor(entityName) {
    return ENTITY_FIELDS[entityName] ?? [];
}

export function searchFieldsFor(entityName) {
    const keys = new Set(SEARCH_KEYS[entityName] ?? []);
    return fieldsFor(entityName).filter((field) => keys.has(field.key));
}
