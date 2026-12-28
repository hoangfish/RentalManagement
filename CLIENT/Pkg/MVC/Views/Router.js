import { ROUTES, ROLES, homeRouteFor } from '../../Common/constant.js';

// Counterpart of the StackView in main.qml: hash-based routing, e.g. index.html#/login
//   guard 'guest' -> only for signed-out users (login / register)
//   guard 'auth'  -> only for signed-in users
//   guard 'tenant' / 'landlord' -> only for signed-in users with that role (others go to their own home)
export class Router {
  #routes = new Map();
  #current = null;
  #currentPath = null;

  constructor(outlet, ctx) {
    this.outlet = outlet;
    this.ctx = { ...ctx, router: this };
    this.previousPath = null;
  }

  add(path, View, guard = null) {
    this.#routes.set(path, { View, guard });
    return this;
  }

  start() {
    window.addEventListener('hashchange', () => this.#resolve());
    this.#resolve();
  }

  navigate(path, params) {
    const query = params ? `?${new URLSearchParams(params)}` : '';
    const target = `#${path}${query}`;
    if (window.location.hash === target) this.#resolve();
    else window.location.hash = target;
  }

  // Close-style navigation: go back where we came from, or to the intro page.
  back() {
    this.navigate(this.previousPath || ROUTES.INTRO);
  }

  #redirect(path) {
    // replace() so the Back button does not bounce the user into the guard again
    window.location.replace(`${window.location.pathname}${window.location.search}#${path}`);
  }

  #parse() {
    const raw = window.location.hash.replace(/^#/, '') || '/';
    const [path, query = ''] = raw.split('?');
    return { path, params: Object.fromEntries(new URLSearchParams(query)) };
  }

  #resolve() {
    const { path, params } = this.#parse();
    const route = this.#routes.get(path);
    if (!route) return this.#redirect(ROUTES.INTRO);

    const user = this.ctx.userController.getUserModel();
    const loggedIn = this.ctx.userController.isLoggedIn();
    const areas = ['admin', 'seeker', ROLES.TENANT, ROLES.LANDLORD];
    const needsLogin = ['auth', ...areas].includes(route.guard);
    if (needsLogin && !loggedIn) return this.#redirect(ROUTES.LOGIN);
    if (route.guard === 'guest' && loggedIn) return this.#redirect(homeRouteFor(user.role));
    if (route.guard === 'seeker' && ![ROLES.TENANT, ROLES.STUDENT].includes(user.role)) return this.#redirect(homeRouteFor(user.role));
    if (route.guard !== 'seeker' && areas.includes(route.guard) && (user.role === ROLES.STUDENT ? ROLES.LANDLORD : user.role) !== route.guard) {
      return this.#redirect(homeRouteFor(user.role));
    }

    this.#current?.destroy();
    this.previousPath = this.#currentPath;
    this.#currentPath = path;
    this.#current = new route.View(this.ctx, params);
    this.#current.mount(this.outlet);
    window.scrollTo(0, 0);
  }
}
