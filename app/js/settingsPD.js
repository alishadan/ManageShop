// Settings page: currently the app language.
//
// Changing the language calls setLanguage(), which persists the choice and
// notifies the App. The App rebuilds the header and the current page, so this
// page appears again in the new language with the chosen option highlighted.

import { LANGUAGES, getLanguage, languageName, setLanguage, t } from './i18n.js';

function createLanguageOption(language) {
    const active = language.code === getLanguage();

    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'language-option';
    option.classList.toggle('is-active', active);
    option.setAttribute('role', 'radio');
    option.setAttribute('aria-checked', String(active));

    const native = document.createElement('span');
    native.className = 'language-option-native';
    native.textContent = language.nativeName;
    // Each language shows its own name in its own direction, while the option
    // row itself follows the direction of the page.
    native.lang = language.code;
    native.dir = language.dir;

    const translated = document.createElement('span');
    translated.className = 'language-option-name';
    translated.textContent = t(`language.${language.code}`);
    // Hide the translation caption when it repeats the native name.
    translated.hidden = translated.textContent === native.textContent;
    translated.lang = getLanguage();

    const check = document.createElement('span');
    check.className = 'language-option-check';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = active ? '✓' : '';

    const labels = document.createElement('span');
    labels.className = 'language-option-labels';
    labels.append(native, translated);

    option.append(check, labels);
    option.addEventListener('click', () => setLanguage(language.code));

    return option;
}

export function createSettingsPd() {
    const wrapper = document.createElement('div');
    wrapper.className = 'settings-pd';

    const title = document.createElement('h2');
    title.textContent = t('settings.title');

    const intro = document.createElement('p');
    intro.className = 'settings-intro';
    intro.textContent = t('settings.intro');

    const section = document.createElement('section');
    section.className = 'settings-section';

    const heading = document.createElement('h3');
    heading.className = 'settings-heading';
    heading.id = 'settings-language-heading';
    heading.textContent = t('settings.language.legend');

    const hint = document.createElement('p');
    hint.className = 'settings-hint';
    hint.textContent = t('settings.language.hint');

    const options = document.createElement('div');
    options.className = 'language-options';
    options.setAttribute('role', 'radiogroup');
    options.setAttribute('aria-labelledby', heading.id);

    for (const language of LANGUAGES) {
        options.appendChild(createLanguageOption(language));
    }

    const current = document.createElement('p');
    current.className = 'settings-current';
    current.textContent = t('settings.language.current', { language: languageName() });

    const note = document.createElement('p');
    note.className = 'settings-note';
    note.textContent = t('settings.language.saved');

    section.append(heading, hint, options, current, note);
    wrapper.append(title, intro, section);

    return wrapper;
}
