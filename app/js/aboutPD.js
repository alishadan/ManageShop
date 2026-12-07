import { t } from './i18n.js';

export function createAboutPd() {
    const wrapper = document.createElement('div');
    wrapper.className = 'about-pd';

    const title = document.createElement('h2');
    title.textContent = t('about.title');

    const text = document.createElement('p');
    text.textContent = t('about.text');

    wrapper.append(title, text);
    return wrapper;
}
