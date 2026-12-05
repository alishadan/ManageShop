export function createAboutPd() {
    const wrapper = document.createElement('div');
    wrapper.className = 'about-pd';

    const title = document.createElement('h2');
    title.textContent = 'About';

    const text = document.createElement('p');
    text.textContent =
        'This app is designed for you to manage your shop: invoices, customers, products and suppliers.';

    wrapper.append(title, text);
    return wrapper;
}
