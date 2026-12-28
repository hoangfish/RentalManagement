import { BaseView } from './BaseView.js';
import { APP_NAME, URL_USER_ME, URL_SERVER_BACKEND, homeRouteFor } from '../../Common/constant.js';
import { HttpClientImpl } from '../../Protocols/Http/httpclientimpl.js';
import { appBar, wireAppBar } from './components/appBar.js';
import { escapeHtml } from './components/dom.js';
import { toast } from './components/toast.js';

const API = `${URL_SERVER_BACKEND}/api/v1`;
const http = () => HttpClientImpl.getInstance();
const input = (name, label, type = 'text', value = '') =>
  `<label>${label}<input class="pano-label" name="${name}" type="${type}" value="${escapeHtml(value)}"></label>`;

export class ProfileView extends BaseView {
  title = `My profile – ${APP_NAME}`;

  render() {
    const user = this.ctx.userController.getUserModel();
    return `<div class="app-shell">${appBar({ title: `${APP_NAME} – My profile`, user })}
      <main class="app-body"><a class="back-inline" href="#${homeRouteFor(user.role)}">Back</a>
        <div id="profile"><p class="muted">Loading…</p></div></main></div>`;
  }

  async onMount() {
    wireAppBar(this);
    const res = await http().sendGetRequest(URL_USER_ME);
    const box = this.$('#profile');
    if (!box) return;
    if (!res.success) { box.textContent = res.message; return; }
    const u = res.data.user;
    box.innerHTML = `
      <form class="card account-card" id="info"><h3>Profile</h3>
        <p class="muted">${escapeHtml(u.email)}</p>
        ${input('firstName', 'First name', 'text', u.firstName)}${input('lastName', 'Last name', 'text', u.lastName)}
        ${input('phone', 'Phone number', 'tel', u.phone)}
        <button class="btn btn-primary">Save profile</button></form>
      <form class="card account-card" id="pass"><h3>${u.hasPassword ? 'Change password' : 'Set a password'}</h3>
        ${u.hasPassword ? input('currentPassword', 'Current password', 'password') : ''}
        ${input('newPassword', 'New password (8+ characters, letters and digits)', 'password')}
        ${input('confirm', 'Confirm new password', 'password')}
        <button class="btn btn-primary">Save password</button></form>`;
    const notes = await http().sendGetRequest(`${API}/notifications`);
    if (notes.success && this.$('#info')) {
      box.insertAdjacentHTML('afterbegin', `<section class="card account-card"><h3>Notifications</h3>${notes.data.slice(0, 20).map((n) =>
        `<p>${n.read ? '' : '<b>New:</b> '}${escapeHtml(n.text)}</p>`).join('') || '<p class="muted">Nothing yet.</p>'}</section>`);
      http().sendPostRequest(`${API}/notifications/read`, {});
    }
    const data = (form) => Object.fromEntries(new FormData(form));
    this.$('#info').onsubmit = async (e) => {
      e.preventDefault();
      const r = await http().sendPatchRequest(URL_USER_ME, data(e.target));
      if (r.success) this.ctx.userController.getUserModel().setUser(r.data.user);
      toast(r.message);
    };
    this.$('#pass').onsubmit = async (e) => {
      e.preventDefault();
      const form = e.target;
      const body = data(form);
      if (body.newPassword !== body.confirm) { toast('The new passwords do not match'); return; }
      const r = await http().sendPostRequest(`${API}/users/password`, body);
      toast(r.message);
      if (r.success) form.reset();
    };
  }
}

export class AdminView extends BaseView {
  title = `Admin – ${APP_NAME}`;
  #tab = 'reports';
  #rows = [];

  render() {
    return `<div class="app-shell">${appBar({ title: `${APP_NAME} – Admin`, user: this.ctx.userController.getUserModel() })}
      <main class="app-body wide">
        <div class="pano-actions"><button class="chip on" data-tab="reports">Reports</button><button class="chip" data-tab="users">Users</button></div>
        <input class="pano-label" id="search" type="search" placeholder="Search name, email, role or listing" aria-label="Search">
        <div id="list"></div></main></div>`;
  }

  onMount() {
    wireAppBar(this);
    this.$$('[data-tab]').forEach((b) => { b.onclick = () => {
      this.#tab = b.dataset.tab;
      this.$$('[data-tab]').forEach((x) => x.classList.toggle('on', x === b));
      this.load();
    }; });
    this.$('#search').oninput = () => this.paint();
    this.$('#list').onclick = (e) => this.act(e.target.closest('[data-act]'));
    this.load();
  }

  async load() {
    const tab = this.#tab;
    const res = await http().sendGetRequest(`${API}/admin/${tab}`);
    if (tab !== this.#tab || !this.$('#list')) return;
    if (!res.success) { toast(res.message); return; }
    this.#rows = res.data;
    this.paint();
  }

  paint() {
    const q = this.$('#search').value.toLowerCase();
    const button = (id, act, text) => `<button class="btn btn-outline btn-sm" data-id="${escapeHtml(id)}" data-act="${act}">${text}</button>`;
    const rows = this.#rows.filter((r) => Object.values(r).join(' ').toLowerCase().includes(q));
    this.$('#list').innerHTML = rows.map((r) => (this.#tab === 'users'
      ? `<article class="card admin-row"><div><b>${escapeHtml(r.name)}</b> (${escapeHtml(r.role)})<p class="muted">${escapeHtml(r.email)}
          ${r.suspended ? ` – suspended: ${escapeHtml(r.suspendReason)}` : ''}</p></div>
          ${r.role === 'admin' ? '' : button(r.id, r.suspended ? 'reactivate' : 'suspend-user', r.suspended ? 'Reactivate' : 'Suspend') + button(r.id, 'delete-user', 'Delete')}</article>`
      : `<article class="card admin-row"><div><b>${escapeHtml(r.reason)}</b> – ${escapeHtml(r.roomTitle)}
          <p>${escapeHtml(r.description)}</p><p class="muted">Reported: ${escapeHtml(r.userEmail)} • by ${escapeHtml(r.reporter)}</p></div>
          <div class="pano-actions">${button(r.id, 'dismiss', 'Dismiss')}${button(r.id, 'changes', 'Request changes')}${button(r.id, 'block', 'Block listing')}${button(r.id, 'suspend', 'Suspend user')}</div></article>`
    )).join('') || '<p class="muted">Nothing to show.</p>';
  }

  async act(btn) {
    if (!btn) return;
    const { id, act } = btn.dataset;
    // Suspending needs a reason: the first click shows a box for it, the second confirms.
    let reason = '';
    if (['suspend', 'suspend-user', 'delete-user', 'changes'].includes(act)) {
      const row = btn.closest('.admin-row');
      const box = row.querySelector('.reason');
      if (!box) { row.insertAdjacentHTML('beforeend', '<input class="pano-label reason" placeholder="Write the reason, then press the same button again" aria-label="Reason">'); return; }
      reason = box.value;
    }
    const users = this.#tab === 'users';
    const res = await http().sendPostRequest(`${API}/admin/${this.#tab}/${encodeURIComponent(id)}`,
      users ? { suspended: act === 'suspend-user', remove: act === 'delete-user', reason } : { action: act, reason });
    toast(res.message);
    if (res.success) this.load();
  }
}
