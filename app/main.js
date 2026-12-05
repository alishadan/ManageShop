import { BlackBox } from './js/box.js';
import { Pd } from './js/pd.js';

const TITLE = 'NGARSH CALCULATOR';

class Navigation {
    constructor(onNavigate) {
        this.home = new BlackBox('HOME', onNavigate);
        this.about = new BlackBox('ABOUT', onNavigate);

        this.element = document.createElement('div');
        this.element.className = 'navigation';
        this.element.append(this.home.element, this.about.element);
    }
}

class Header {
    constructor(onNavigate, title) {
        this.title = title;
        this.navigation = new Navigation(onNavigate);

        this.element = document.createElement('header');
        this.element.className = 'header';

        this.titleElement = document.createElement('span');
        this.titleElement.className = 'title';
        this.titleElement.textContent = this.title;

        this.element.append(this.titleElement, this.navigation.element);
    }
}

class Body {
    constructor(onNavigate) {
        this.onNavigate = onNavigate;

        this.element = document.createElement('main');
        this.element.className = 'body_template';

        this.show('home');
    }

    show(type) {
        this.currentPd = new Pd(type, this.onNavigate);
        this.element.replaceChildren(this.currentPd.element);
    }
}

class App {
    constructor() {
        this.element = document.createElement('div');
        this.element.className = 'main';

        this.body = new Body((type) => this.body.show(type));
        this.header = new Header((type) => this.body.show(type), TITLE);

        this.element.append(this.header.element, this.body.element);
    }

    init() {
        document.title = TITLE;
        document.getElementById('app').appendChild(this.element);
    }
}

// Run the application
const myApp = new App();
myApp.init();
