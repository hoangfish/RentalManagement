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

    const user = this.ctx.userController.getUserModel();
    const loggedIn = this.ctx.userController.isLoggedIn();
    const needsLogin = ['auth', ROLES.TENANT, ROLES.LANDLORD].includes(route.guard);
    if (needsLogin && !loggedIn) return this.#redirect(ROUTES.LOGIN);
    if (route.guard === 'guest' && loggedIn) return this.#redirect(homeRouteFor(user.role));
    if ([ROLES.TENANT, ROLES.LANDLORD].includes(route.guard) && user.role !== route.guard) {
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
