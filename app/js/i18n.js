// Language support for the frontend.
//
// Every visible string lives in one of the dictionaries below. Screens call
// `t(key, vars)` instead of writing English text, so switching the language
// only changes the current language, never the layout code.
//
// The choice is stored in localStorage, applied to <html lang dir> and
// announced to subscribers (the App rebuilds itself so already rendered
// screens switch instantly).

const STORAGE_KEY = 'editshop.language';

const EN = {
    'app.title': 'NGARSH CALCULATOR',

    'nav.home': 'HOME',
    'nav.about': 'ABOUT',
    'nav.settings': 'SETTINGS',

    'home.invoice': 'INVOICE',
    'home.customer': 'CUSTOMER',
    'home.products': 'PRODUCTS',
    'home.supplier': 'SUPPLIER',

    'entity.product': 'Product',
    'entity.products': 'Products',
    'entity.customer': 'Customer',
    'entity.customers': 'Customers',
    'entity.supplier': 'Supplier',
    'entity.suppliers': 'Suppliers',

    'field.name': 'Name',
    'field.productName': 'Product name',
    'field.telephone': 'Telephone',
    'field.phone': 'Phone',
    'field.code': 'Code',
    'field.productCode': 'Product code',
    'field.buyPrice': 'Buy price',
    'field.purchasePrice': 'Purchase price',
    'field.sellPrice': 'Sell price',
    'field.salePrice': 'Sale price',
    'field.stock': 'Stock',
    'field.supplier': 'Supplier',
    'field.dollarPrice': 'Dollar price',
    'field.expiryDate': 'Expiry date',
    'field.expiry': 'Expiry',
    'field.productionDate': 'Production date',
    'field.produced': 'Produced',

    'topbar.add': 'Add {entity}',
    'topbar.view': 'View {entity}',
    'topbar.search': 'Search {entity}',
    'topbar.edit': 'Edit {entity}',

    'entityPage.add': 'Add {entity}',
    'entityPage.view': 'View {entities}',
    'entityPage.search': 'Search {entity}',
    'entityPage.edit': 'Edit {entity}',

    'common.addItem': 'ADD ITEM',
    'common.submit': 'Submit',
    'common.back': 'Back',
    'common.save': 'Save',
    'common.saveAll': 'Save All',
    'common.saving': 'Saving…',
    'common.saved': 'Saved.',
    'common.saveFailed': 'Save failed.',
    'common.addRow': 'Add Row',
    'common.new': 'New',
    'common.print': 'Print',
    'common.open': 'Open',
    'common.delete': 'Delete',
    'common.edit': 'Edit',
    'common.search': 'Search',
    'common.searching': 'Searching…',
    'common.enterTerm': 'Please enter a search term.',
    'common.fetchFailed': 'Error fetching results. Please try again.',
    'common.listSeparator': ', ',

    'app.loading': 'Loading…',
    'app.pageNotFound': 'Page not found',
    'app.pageFailed': 'Failed to load page.',

    'add.nothing': 'Nothing to save. Fill at least one row.',
    'add.saved': 'Saved {count} {entity} record(s).',
    'add.failed': 'Could not save. Please try again.',
    'add.unknownEntity': 'Unknown entity: {entity}',

    'view.empty': 'No records yet.',
    'view.failed': 'Could not load data. Please try again.',
    'view.searchPlaceholder': 'Search {entity}…',
    'view.searchAria': 'Search {entity}',
    'view.noResults': 'No {entities} found for "{term}".',
    'view.actions': 'Actions',
    'view.editAria': 'Edit {name}',
    'view.deleteAria': 'Delete {name}',
    'view.confirmDelete': 'Delete {name}? This cannot be undone.',
    'view.deleted': 'Deleted {name}.',
    'view.deleteFailed': 'Could not delete the record.',

    'search.placeholder': 'Search {entity} by name…',
    'search.aria': 'Search {entity}',
    'search.hint': 'Enter a name and press Search.',
    'search.noResults': 'No {entity} found for "{term}".',

    'edit.placeholder': 'Search {entity} to edit…',
    'edit.aria': 'Search {entity}',
    'edit.fieldLabel': 'name',
    'edit.hint': 'Search for a record to edit.',
    'edit.noResults': 'No {entity} found for "{term}".',

    'suggest.productList': 'Product suggestions',
    'suggest.supplierList': 'Supplier suggestions',

    'about.title': 'About',
    'about.text':
        'This app is designed for you to manage your shop: invoices, customers, products and suppliers.',

    'settings.title': 'Settings',
    'settings.intro': 'Change how the app looks and behaves.',
    'settings.language.legend': 'Language',
    'settings.language.hint': 'Choose the language used across the app.',
    'settings.language.saved': 'Your choice is saved on this computer.',
    'settings.language.current': 'Current language: {language}',

    'language.en': 'English',
    'language.fa': 'Persian',

    'invoice.sale': 'Sale Invoice',
    'invoice.purchase': 'Purchase Invoice',
    'invoice.viewAll': 'View Invoices',
    'invoice.party.customer': 'Customer',
    'invoice.party.supplier': 'Supplier',
    'invoice.partyName': '{party} Name',
    'invoice.partyTelephone': '{party} Telephone',
    'invoice.column.product': 'Product',
    'invoice.column.price': 'Price',
    'invoice.column.count': 'Count',
    'invoice.column.total': 'Total',
    'invoice.stock': 'stock {count}',
    'invoice.grandTotal': 'GRAND TOTAL:',
    'invoice.save': 'Save Invoice',
    'invoice.savedTitle': 'Saved Invoices',
    'invoice.savedEmpty': 'No saved invoices yet.',
    'invoice.savedFailed': 'Could not load saved invoices.',
    'invoice.table.id': '#',
    'invoice.table.date': 'Date',
    'invoice.table.type': 'Type',
    'invoice.table.party': 'Party',
    'invoice.table.items': 'Items',
    'invoice.table.total': 'Total',
    'invoice.table.actions': 'Actions',
    'invoice.type.sale': 'Sale',
    'invoice.type.purchase': 'Purchase',
    'invoice.openAria': 'Open invoice {id}',
    'invoice.deleteAria': 'Delete invoice {id}',
    'invoice.confirmDelete': 'Delete invoice #{id}? This cannot be undone.',
    'invoice.deleted': 'Deleted invoice #{id}.',
    'invoice.deleteFailed': 'Could not delete the invoice.',
    'invoice.newType': 'New {type}.',
    'invoice.addItemFirst': 'Add at least one product before saving.',
    'invoice.itemNeedsName': 'Every item needs a product name.',
    'invoice.itemNeedsValues':
        'Each item needs a price of 0 or more and a count above 0.',
    'invoice.savedStatus': 'Saved {type} #{id}.',
    'invoice.saveFailed': 'Could not save the invoice.',
    'invoice.editing': 'Editing {type} #{id}.',
    'invoice.syncFailed': 'The products could not be updated.',
    'invoice.syncUpdated.one': '{count} product updated',
    'invoice.syncUpdated.other': '{count} products updated',
    'invoice.syncCreated.one': '{count} new product saved',
    'invoice.syncCreated.other': '{count} new products saved',
    'invoice.syncFailedItem.one': '{count} product could not be saved',
    'invoice.syncFailedItem.other': '{count} products could not be saved',
    'invoice.syncNote': '{notes}.',
    'invoice.supplierSaved': 'New supplier saved.',
    'invoice.supplierFailed': 'The supplier could not be saved.',

    'api.unknownEntity': 'Unknown entity: {entity}',
    'api.timeout': 'The backend at {base} did not answer in time.',
    'api.unreachable': 'Could not reach the backend at {base}. Is the Go server running?',
    'api.requestFailed': 'Request failed with status {status}.',
    'api.server.invoiceNotFound': 'Invoice not found.',
    'api.server.methodNotAllowed': 'This action is not allowed.',
    'api.server.databaseError': 'Database error.',
    'api.server.unknownEntity': 'Unknown entity (expected product, customer or supplier).',
    'api.server.bodyTooLarge': 'The request is too large.',
    'api.server.invalidJson': 'The server could not read the data.',
    'api.server.nothingToSave': 'There is nothing to save.',
    'api.server.emptyRecord': 'A record cannot be empty.',
    'api.server.idMismatch': 'The invoice id does not match the address.',
    'api.server.recordNotFound': 'Record not found.',
};

const FA = {
    'app.title': 'ماشین حساب نگارش',

    'nav.home': 'خانه',
    'nav.about': 'درباره',
    'nav.settings': 'تنظیمات',

    'home.invoice': 'فاکتور',
    'home.customer': 'مشتری',
    'home.products': 'محصولات',
    'home.supplier': 'تأمین‌کننده',

    'entity.product': 'محصول',
    'entity.products': 'محصولات',
    'entity.customer': 'مشتری',
    'entity.customers': 'مشتریان',
    'entity.supplier': 'تأمین‌کننده',
    'entity.suppliers': 'تأمین‌کنندگان',

    'field.name': 'نام',
    'field.productName': 'نام محصول',
    'field.telephone': 'تلفن',
    'field.phone': 'تلفن',
    'field.code': 'کد',
    'field.productCode': 'کد محصول',
    'field.buyPrice': 'قیمت خرید',
    'field.purchasePrice': 'قیمت خرید',
    'field.sellPrice': 'قیمت فروش',
    'field.salePrice': 'قیمت فروش',
    'field.stock': 'موجودی',
    'field.supplier': 'تأمین‌کننده',
    'field.dollarPrice': 'قیمت دلار',
    'field.expiryDate': 'تاریخ انقضا',
    'field.expiry': 'انقضا',
    'field.productionDate': 'تاریخ تولید',
    'field.produced': 'تولید',

    'topbar.add': 'افزودن {entity}',
    'topbar.view': 'مشاهده {entity}',
    'topbar.search': 'جستجوی {entity}',
    'topbar.edit': 'ویرایش {entity}',

    'entityPage.add': 'افزودن {entity}',
    'entityPage.view': 'مشاهده {entities}',
    'entityPage.search': 'جستجوی {entity}',
    'entityPage.edit': 'ویرایش {entity}',

    'common.addItem': 'افزودن مورد',
    'common.submit': 'ثبت',
    'common.back': 'بازگشت',
    'common.save': 'ذخیره',
    'common.saveAll': 'ذخیره همه',
    'common.saving': 'در حال ذخیره…',
    'common.saved': 'ذخیره شد.',
    'common.saveFailed': 'ذخیره ناموفق بود.',
    'common.addRow': 'افزودن ردیف',
    'common.new': 'جدید',
    'common.print': 'چاپ',
    'common.open': 'باز کردن',
    'common.delete': 'حذف',
    'common.edit': 'ویرایش',
    'common.search': 'جستجو',
    'common.searching': 'در حال جستجو…',
    'common.enterTerm': 'لطفاً عبارتی برای جستجو وارد کنید.',
    'common.fetchFailed': 'خطا در دریافت نتایج. دوباره تلاش کنید.',
    'common.listSeparator': '، ',

    'app.loading': 'در حال بارگذاری…',
    'app.pageNotFound': 'صفحه پیدا نشد.',
    'app.pageFailed': 'بارگذاری صفحه ناموفق بود.',

    'add.nothing': 'چیزی برای ذخیره نیست. حداقل یک ردیف را پر کنید.',
    'add.saved': '{count} رکورد {entity} ذخیره شد.',
    'add.failed': 'ذخیره نشد. دوباره تلاش کنید.',
    'add.unknownEntity': 'موجودیت ناشناخته: {entity}',

    'view.empty': 'هنوز رکوردی وجود ندارد.',
    'view.failed': 'بارگذاری داده‌ها ناموفق بود. دوباره تلاش کنید.',
    'view.searchPlaceholder': 'جستجوی {entity}…',
    'view.searchAria': 'جستجوی {entity}',
    'view.noResults': 'موردی برای «{term}» در {entities} پیدا نشد.',
    'view.actions': 'عملیات',
    'view.editAria': 'ویرایش {name}',
    'view.deleteAria': 'حذف {name}',
    'view.confirmDelete': '«{name}» حذف شود؟ این کار قابل بازگشت نیست.',
    'view.deleted': '«{name}» حذف شد.',
    'view.deleteFailed': 'حذف رکورد ناموفق بود.',

    'search.placeholder': 'جستجوی {entity} بر اساس نام…',
    'search.aria': 'جستجوی {entity}',
    'search.hint': 'نامی وارد کنید و جستجو را بزنید.',
    'search.noResults': 'موردی برای «{term}» در {entity} پیدا نشد.',

    'edit.placeholder': 'جستجوی {entity} برای ویرایش…',
    'edit.aria': 'جستجوی {entity}',
    'edit.fieldLabel': 'نام',
    'edit.hint': 'برای ویرایش، یک رکورد را جستجو کنید.',
    'edit.noResults': 'موردی برای «{term}» در {entity} پیدا نشد.',

    'suggest.productList': 'پیشنهادهای محصول',
    'suggest.supplierList': 'پیشنهادهای تأمین‌کننده',

    'about.title': 'درباره',
    'about.text':
        'این برنامه برای مدیریت فروشگاه شما ساخته شده است: فاکتورها، مشتریان، محصولات و تأمین‌کنندگان.',

    'settings.title': 'تنظیمات',
    'settings.intro': 'نحوه نمایش و عملکرد برنامه را تغییر دهید.',
    'settings.language.legend': 'زبان',
    'settings.language.hint': 'زبانی که در سراسر برنامه استفاده می‌شود را انتخاب کنید.',
    'settings.language.saved': 'انتخاب شما روی این رایانه ذخیره می‌شود.',
    'settings.language.current': 'زبان فعلی: {language}',

    'language.en': 'انگلیسی',
    'language.fa': 'فارسی',

    'invoice.sale': 'فاکتور فروش',
    'invoice.purchase': 'فاکتور خرید',
    'invoice.viewAll': 'مشاهده فاکتورها',
    'invoice.party.customer': 'مشتری',
    'invoice.party.supplier': 'تأمین‌کننده',
    'invoice.partyName': 'نام {party}',
    'invoice.partyTelephone': 'تلفن {party}',
    'invoice.column.product': 'کالا',
    'invoice.column.price': 'قیمت',
    'invoice.column.count': 'تعداد',
    'invoice.column.total': 'جمع',
    'invoice.stock': 'موجودی {count}',
    'invoice.grandTotal': 'جمع کل:',
    'invoice.save': 'ذخیره فاکتور',
    'invoice.savedTitle': 'فاکتورهای ذخیره‌شده',
    'invoice.savedEmpty': 'هنوز فاکتوری ذخیره نشده است.',
    'invoice.savedFailed': 'بارگذاری فاکتورهای ذخیره‌شده ناموفق بود.',
    'invoice.table.id': '#',
    'invoice.table.date': 'تاریخ',
    'invoice.table.type': 'نوع',
    'invoice.table.party': 'طرف حساب',
    'invoice.table.items': 'اقلام',
    'invoice.table.total': 'جمع',
    'invoice.table.actions': 'عملیات',
    'invoice.type.sale': 'فروش',
    'invoice.type.purchase': 'خرید',
    'invoice.openAria': 'باز کردن فاکتور {id}',
    'invoice.deleteAria': 'حذف فاکتور {id}',
    'invoice.confirmDelete': 'فاکتور #{id} حذف شود؟ این کار قابل بازگشت نیست.',
    'invoice.deleted': 'فاکتور #{id} حذف شد.',
    'invoice.deleteFailed': 'حذف فاکتور ناموفق بود.',
    'invoice.newType': '{type} جدید.',
    'invoice.addItemFirst': 'پیش از ذخیره، حداقل یک کالا اضافه کنید.',
    'invoice.itemNeedsName': 'هر قلم به نام کالا نیاز دارد.',
    'invoice.itemNeedsValues': 'هر قلم باید قیمتی برابر یا بیشتر از صفر و تعدادی بیشتر از صفر داشته باشد.',
    'invoice.savedStatus': '{type} #{id} ذخیره شد.',
    'invoice.saveFailed': 'ذخیره فاکتور ناموفق بود.',
    'invoice.editing': 'در حال ویرایش {type} #{id}.',
    'invoice.syncFailed': 'محصولات به‌روزرسانی نشدند.',
    'invoice.syncUpdated.one': '{count} محصول به‌روزرسانی شد',
    'invoice.syncUpdated.other': '{count} محصول به‌روزرسانی شد',
    'invoice.syncCreated.one': '{count} محصول جدید ذخیره شد',
    'invoice.syncCreated.other': '{count} محصول جدید ذخیره شد',
    'invoice.syncFailedItem.one': '{count} محصول ذخیره نشد',
    'invoice.syncFailedItem.other': '{count} محصول ذخیره نشد',
    'invoice.syncNote': '{notes}.',
    'invoice.supplierSaved': 'تأمین‌کننده جدید ذخیره شد.',
    'invoice.supplierFailed': 'تأمین‌کننده ذخیره نشد.',

    'api.unknownEntity': 'موجودیت ناشناخته: {entity}',
    'api.timeout': 'بک‌اند در {base} به‌موقع پاسخ نداد.',
    'api.unreachable': 'ارتباط با بک‌اند در {base} برقرار نشد. آیا سرور Go در حال اجراست؟',
    'api.requestFailed': 'درخواست با وضعیت {status} ناموفق بود.',
    'api.server.invoiceNotFound': 'فاکتور پیدا نشد.',
    'api.server.methodNotAllowed': 'این عملیات مجاز نیست.',
    'api.server.databaseError': 'خطای پایگاه داده.',
    'api.server.unknownEntity': 'موجودیت ناشناخته (محصول، مشتری یا تأمین‌کننده انتظار می‌رود).',
    'api.server.bodyTooLarge': 'درخواست بیش از حد بزرگ است.',
    'api.server.invalidJson': 'سرور نتوانست داده‌ها را بخواند.',
    'api.server.nothingToSave': 'چیزی برای ذخیره وجود ندارد.',
    'api.server.emptyRecord': 'یک رکورد نمی‌تواند خالی باشد.',
    'api.server.idMismatch': 'شناسه فاکتور با نشانی مطابقت ندارد.',
    'api.server.recordNotFound': 'رکورد پیدا نشد.',
};

const DICTIONARIES = { en: EN, fa: FA };

export const LANGUAGES = [
    { code: 'en', nativeName: 'English', dir: 'ltr' },
    { code: 'fa', nativeName: 'فارسی', dir: 'rtl' },
];

const LANGUAGE_CODES = LANGUAGES.map((language) => language.code);

const isSupported = (code) => LANGUAGE_CODES.includes(String(code ?? '').toLowerCase());

function storedLanguage() {
    try {
        const value = localStorage.getItem(STORAGE_KEY);
        return isSupported(value) ? String(value).toLowerCase() : '';
    } catch {
        return '';
    }
}

function browserLanguage() {
    const candidates = Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];
    for (const candidate of candidates) {
        const code = String(candidate ?? '').toLowerCase().slice(0, 2);
        if (isSupported(code)) return code;
    }
    return 'en';
}

let currentLanguage = storedLanguage() || browserLanguage();

const listeners = new Set();

// Replaces {name} placeholders with values from `vars`. Unknown placeholders
// are left alone so a broken translation is visible instead of throwing.
function interpolate(text, vars) {
    if (!vars) return text;

    return text.replace(/\{(\w+)\}/g, (match, name) =>
        Object.hasOwn(vars, name) ? String(vars[name]) : match
    );
}

// Looks a key up in the current language, then in English, then shows the key
// itself. The fallback chain keeps the app usable if a translation is missing.
export function t(key, vars) {
    const dictionary = DICTIONARIES[currentLanguage] ?? EN;
    const text = dictionary[key] ?? EN[key];

    if (text == null) {
        console.warn(`Missing translation: ${key}`);
        return key;
    }

    return interpolate(text, vars);
}

// Plural-aware lookup: `tPlural('invoice.syncUpdated', 2)` uses
// 'invoice.syncUpdated.other', while 1 uses '...one'.
export function tPlural(baseKey, count, vars) {
    const suffix = count === 1 ? 'one' : 'other';
    return t(`${baseKey}.${suffix}`, { count, ...vars });
}

export function getLanguage() {
    return currentLanguage;
}

export function isRTL() {
    return currentLanguage === 'fa';
}

// Locale used for dates and numbers. English keeps the browser default.
export function locale() {
    return isRTL() ? 'fa-IR' : undefined;
}

export function languageName(code = currentLanguage) {
    return t(`language.${code}`);
}

export function applyDocumentLanguage() {
    if (typeof document === 'undefined') return;

    const html = document.documentElement;
    html.lang = currentLanguage;
    html.dir = isRTL() ? 'rtl' : 'ltr';
}

export function setLanguage(code) {
    const next = String(code ?? '').toLowerCase();
    if (!isSupported(next) || next === currentLanguage) return;

    currentLanguage = next;

    try {
        localStorage.setItem(STORAGE_KEY, next);
    } catch {
        // Storage can be unavailable (private mode, file://); the app still
        // switches language for this session.
    }

    applyDocumentLanguage();
    for (const listener of [...listeners]) listener(next);
}

// Subscribes to language changes. Returns an unsubscribe function.
export function onLanguageChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
