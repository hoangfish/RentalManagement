import { BaseView } from './BaseView.js';
import { APP_NAME, ROUTES, AMENITIES, URL_SERVER_BACKEND, homeRouteFor } from '../../Common/constant.js';
import { HttpClientImpl } from '../../Protocols/Http/httpclientimpl.js';
import { appBar, wireAppBar } from './components/appBar.js';
import { escapeHtml as esc } from './components/dom.js';
import { formatMoney } from './components/format.js';
import { toast } from './components/toast.js';

const API = `${URL_SERVER_BACKEND}/api/v1`;
const get = (path) => HttpClientImpl.getInstance().sendGetRequest(API + path);
const post = (path, body) => HttpClientImpl.getInstance().sendPostRequest(API + path, body);

export async function wireFavorite(button) {
  if (!button) return;
  const id = button.dataset.fav;
  const paint = (saved) => { button.textContent = saved ? 'Saved ♥' : 'Save'; };
  button.onclick = async () => {
    const r = await post(`/favorites/${encodeURIComponent(id)}`, {});
    if (r.success) paint(r.data.saved);
    toast(r.message);
  };
  const res = await get('/favorites');
  if (res.success) paint(res.data.some((room) => room.id === id));
}

class Page extends BaseView {
  render() {
    const user = this.ctx.userController.getUserModel();
    return `<div class="app-shell">${appBar({ title: `${APP_NAME} – ${this.heading}`, user })}
      <main class="app-body"><a class="back-inline" href="#${homeRouteFor(user.role)}">Back</a>
        <div id="page"><p class="muted">Loading…</p></div></main></div>`;
  }
  onMount() { wireAppBar(this); this.load(); }
}

// [key, label, options]; no options = text box
const QUESTIONS = [
  ['age', 'Age'], ['gender', 'Gender', ['Female', 'Male', 'Other']], ['major', 'University / major'],
  ['budgetMin', 'Lowest budget (đ/month)'], ['budgetMax', 'Highest budget (đ/month)'], ['area', 'Preferred district or area'],
  ['maxDistance', 'Maximum distance (km)'], ['moveIn', 'Move-in date'], ['roomType', 'Room type', ['Single', 'Shared']], ['minArea', 'Minimum area (m²)'],
  ['sleep', 'Sleep schedule', ['Early bird', 'Night owl', 'Flexible']], ['cleanliness', 'Cleanliness', ['Very tidy', 'Average', 'Relaxed']],
  ['smoking', 'Smoking', ['No', 'Yes']], ['pets', 'Pets', ['No pets', 'I like pets', 'I have a pet']], ['guests', 'Guests', ['Rarely', 'Sometimes', 'Often']],
  ['noise', 'Noise', ['Quiet', 'Moderate', 'Lively']], ['study', 'Study habits', ['At home', 'Library or café', 'Mixed']], ['wants', 'What you want in a roommate'],
];
const LABEL = Object.fromEntries([...QUESTIONS, ['amenities', 'Amenities']].map(([k, l]) => [k, l]));
const TYPES = { age: 'number', budgetMin: 'number', budgetMax: 'number', maxDistance: 'number', minArea: 'number', moveIn: 'date' };

export class SeekerView extends Page {
  title = `My preferences – ${APP_NAME}`;
  heading = 'My preferences';

  async load() {
    const res = await get('/seeker');
    const box = this.$('#page');
    if (!box) return;
    if (!res.success) { box.textContent = res.message; return; }
    const p = res.data;
    const share = (k) => `<span><input type="checkbox" name="shared" value="${k}" ${p.shared?.includes(k) ? 'checked' : ''}> Show to others</span>`;
    const control = ([k, label, options]) => `<label>${label}${options
      ? `<select class="pano-label" name="${k}"><option value="">—</option>${options.map((o) => `<option ${p[k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`
      : `<input class="pano-label" name="${k}" type="${TYPES[k] || 'text'}" value="${esc(p[k] || '')}">`}</label>${share(k)}`;
    const filled = QUESTIONS.filter(([k]) => p[k]).length;
    box.innerHTML = `<form class="card account-card">
      <h3>Profile, lifestyle and rental preferences</h3>
      <p class="muted">${Math.round((filled / QUESTIONS.length) * 100)}% complete</p>
      ${QUESTIONS.map(control).join('')}
      <p>Amenities you need: ${AMENITIES.map((a) => `<label><input type="checkbox" name="amenities" value="${esc(a)}" ${p.amenities?.includes(a) ? 'checked' : ''}> ${esc(a)}</label> `).join('')}</p>${share('amenities')}
      <label><input type="checkbox" name="visible" ${p.visible ? 'checked' : ''}> Let others find me as a roommate</label>
      <button class="btn btn-primary">Save</button></form>`;
    box.firstElementChild.onsubmit = async (e) => {
      e.preventDefault();
      const data = new FormData(e.target);
      const body = { ...Object.fromEntries(data), visible: data.has('visible'), shared: data.getAll('shared'), amenities: data.getAll('amenities') };
      const r = await HttpClientImpl.getInstance().sendPutRequest(`${API}/seeker`, body);
      toast(r.message);
      if (r.success) this.load();
    };
  }
}

export class SavedView extends Page {
  title = `Saved rooms – ${APP_NAME}`;
  heading = 'Saved rooms';

  async load() {
    const res = await get('/favorites');
    const box = this.$('#page');
    if (!box) return;
    box.innerHTML = !res.success ? `<p>${esc(res.message)}</p>` : res.data.map((r) => `
      <article class="card admin-row"><div><b>${esc(r.title)}</b><p class="muted">${esc(r.address)}</p><p>${formatMoney(r.price)} đ/month</p></div>
        <a class="btn btn-primary btn-sm" href="#${ROUTES.ROOM_VIEW}?id=${encodeURIComponent(r.id)}">View</a></article>`).join('')
      || '<p class="muted">No saved rooms yet. Press Save on a room to keep it here.</p>';
  }
}

export class RoommatesView extends Page {
  title = `Roommates – ${APP_NAME}`;
  heading = 'Roommates';
  #open = null; // the accepted request whose chat is shown
  #timer = 0;

  onMount() {
    super.onMount();
    this.$('#page').onclick = (e) => this.click(e.target.closest('[data-act]'));
    this.$('#page').onsubmit = (e) => this.send(e);
    this.#timer = setInterval(() => { if (this.#open) this.refreshChat(); }, 5000);
  }

  destroy() { clearInterval(this.#timer); super.destroy(); }

  lines(r) {
    return r.messages.map((m) => `<p><b>${m.mine ? 'You' : esc(r.name)}:</b> ${esc(m.text)}</p>`).join('') || '<p class="muted">Say hello.</p>';
  }

  async load() {
    const [reqs, people] = await Promise.all([get('/requests'), get('/match/people')]);
    const box = this.$('#page');
    if (!box) return;
    if (!reqs.success) { box.textContent = reqs.message; return; }
    const button = (id, act, text) => `<button type="button" class="btn btn-outline btn-sm" data-act="${act}" data-id="${esc(id)}">${text}</button>`;
    const mine = reqs.data.map((r) => `<article class="card admin-row"><div><b>${esc(r.name)}</b> <span class="muted">${r.mine ? 'sent' : 'received'} • ${r.status}</span><p>${esc(r.message)}</p></div>
      <div class="pano-actions">${r.status === 'pending' ? (r.mine ? button(r.id, 'cancel', 'Cancel') : button(r.id, 'accept', 'Accept') + button(r.id, 'decline', 'Decline')) : ''}
      ${r.status === 'accepted' ? button(r.id, 'chat', 'Chat') : ''}</div>
      ${r.id === this.#open ? `<div style="width:100%"><div id="thread">${this.lines(r)}</div><form class="pano-actions" data-id="${esc(r.id)}">
        <input class="pano-label" name="text" maxlength="1000" aria-label="Message" placeholder="Message"><button class="btn btn-primary btn-sm">Send</button></form></div>` : ''}</article>`).join('');
    const others = (people.data || []).map((u) => `<article class="card admin-row"><div><b>${esc(u.name)}</b> <span class="muted">${u.score}% match: ${esc(u.reasons.join(', '))}</span>
      <p class="muted">${Object.entries(u.info).filter(([, v]) => String(v)).map(([k, v]) => `${LABEL[k]}: ${esc(String(v))}`).join(' • ')}</p></div>
      <input class="pano-label" placeholder="Message (optional)" aria-label="Message" maxlength="500">${button(u.id, 'request', 'Send request')}</article>`).join('');
    box.innerHTML = `<h3>My requests</h3>${mine || '<p class="muted">No requests yet.</p>'}
      <h3>Suggested roommates</h3>${others || `<p class="muted">${people.success ? 'No one matches 50% or more yet.' : esc(people.message)}</p>`}
      <p><a href="#${ROUTES.SEEKER}">Edit what others see about me</a></p>`;
  }

  async click(btn) {
    if (!btn) return;
    const { act, id } = btn.dataset;
    if (act === 'chat') { this.#open = id; this.load(); return; }
    const r = act === 'request'
      ? await post('/requests', { to: id, message: btn.previousElementSibling.value })
      : await post(`/requests/${encodeURIComponent(id)}`, { action: act });
    toast(r.message);
    if (r.success) this.load();
  }

  async send(e) {
    e.preventDefault();
    const form = e.target;
    const r = await post(`/requests/${encodeURIComponent(form.dataset.id)}/messages`, { text: form.elements.text.value });
    if (!r.success) { toast(r.message); return; }
    form.reset();
    this.refreshChat();
  }

  async refreshChat() {
    const res = await get('/requests');
    const r = res.data?.find((x) => x.id === this.#open);
    const thread = this.$('#thread');
    if (r && thread) thread.innerHTML = this.lines(r);
  }
}

export class MatchView extends Page {
  title = `Rooms for you – ${APP_NAME}`;
  heading = 'Rooms for you';

  async load() {
    const res = await get('/match/rooms');
    const box = this.$('#page');
    if (!box) return;
    box.innerHTML = !res.success ? `<p>${esc(res.message)} <a href="#${ROUTES.SEEKER}">Open Preferences</a></p>` : res.data.map((r) => `
      <article class="card admin-row"><div><b>${esc(r.title)}</b> <span class="muted">${r.score}% match</span><p class="muted">${esc(r.address)}</p><p>${formatMoney(r.price)} đ/month. ${esc(r.reasons.join(', '))}</p></div>
        <a class="btn btn-primary btn-sm" href="#${ROUTES.ROOM_VIEW}?id=${encodeURIComponent(r.id)}">View</a></article>`).join('')
      || '<p class="muted">No rooms match yet. Try widening your preferences.</p>';
  }
}
