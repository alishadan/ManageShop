// Shared entity metadata.
//
// Field keys and input types are declared once here. Each screen picks the
// label it needs from `labels`, so Add, View, Search and Edit cannot drift
// apart when a field is added or renamed.

const humanFields = [
    {
        key: 'name',
        type: 'text',
        labels: { add: 'Name', edit: 'Name', view: 'Name', search: 'Name' },
    },
    {
        key: 'phone',
        type: 'tel',
        labels: { add: 'Telephone', edit: 'Phone', view: 'Phone', search: 'Phone' },
    },
];

export const ENTITY_FIELDS = {
    product: [
        {
            key: 'name',
            type: 'text',
            labels: { add: 'Product name', edit: 'Product name', view: 'Name', search: 'Name' },
        },
        {
            key: 'code',
            type: 'text',
            labels: { add: 'Code', edit: 'Product code', view: 'Code', search: 'Code' },
        },
        {
            key: 'buyPrice',
            type: 'number',
            labels: { add: 'Buy price', edit: 'Purchase price', view: 'Buy price', search: 'Buy price' },
        },
        {
            key: 'sellPrice',
            type: 'number',
            labels: { add: 'Sell price', edit: 'Sale price', view: 'Sell price', search: 'Sell price' },
        },
        {
            key: 'quantity',
            type: 'number',
            labels: { add: 'Stock', edit: 'Stock', view: 'Stock', search: 'Stock' },
        },
        {
            key: 'supplier',
            type: 'text',
            labels: { add: 'Supplier', edit: 'Supplier', view: 'Supplier', search: 'Supplier' },
        },
        {
            key: 'dollarPrice',
            type: 'number',
            labels: { add: 'Dollar price', edit: 'Dollar price', view: 'Dollar price' },
        },
        {
            key: 'expiry',
            type: 'date',
            labels: { add: 'Expiry date', edit: 'Expiry date', view: 'Expiry' },
        },
        {
            key: 'produced',
            type: 'date',
            labels: { add: 'Production date', edit: 'Production date', view: 'Produced' },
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
