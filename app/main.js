import { BlackBox } from './js/box.js';
import { Pd } from './js/pd.js';
import { applyDocumentLanguage, onLanguageChange, t } from './js/i18n.js';

class Navigation {
    constructor(onNavigate) {
        this.home = new BlackBox(t('nav.home'), onNavigate, 'home');
        this.about = new BlackBox(t('nav.about'), onNavigate, 'about');
        this.settings = new BlackBox(t('nav.settings'), onNavigate, 'settings');

        this.element = document.createElement('div');
        this.element.className = 'navigation';
        this.element.append(this.home.element, this.about.element, this.settings.element);
    }
}

class Header {
    constructor(onNavigate) {
        this.navigation = new Navigation(onNavigate);

        this.element = document.createElement('header');
        this.element.className = 'header';

        this.titleElement = document.createElement('span');
        this.titleElement.className = 'title';
        this.titleElement.textContent = t('app.title');

        this.element.append(this.titleElement, this.navigation.element);
    }
}

class Body {
    constructor(onNavigate, initialType = 'home') {
        this.onNavigate = onNavigate;

        this.element = document.createElement('main');
        this.element.className = 'body_template';

        this.show(initialType);
    }

    show(type) {
        this.currentType = type;
        this.currentPd = new Pd(type, this.onNavigate);
        this.element.replaceChildren(this.currentPd.element);
    }
}

class App {
    constructor() {
        this.element = document.createElement('div');
        this.element.className = 'main';
        this.currentType = 'home';

        this.build('home');
    }

    // Builds the header and the body for `type`. Called again after a language
    // change so every label, placeholder and page is re-created in the new
    // language while the user stays on the same page.
    build(type) {
        this.currentType = type;

        const navigate = (next) => {
            this.currentType = next;
            this.body.show(next);
        };

        this.body = new Body(navigate, type);
        this.header = new Header(navigate);

        this.element.replaceChildren(this.header.element, this.body.element);
        document.title = t('app.title');
    }

    init() {
        applyDocumentLanguage();

        document.getElementById('app').appendChild(this.element);

        onLanguageChange(() => this.build(this.currentType));
    }
}

// Run the application
const myApp = new App();
myApp.init();
