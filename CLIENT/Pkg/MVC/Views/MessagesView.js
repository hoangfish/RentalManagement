import { BaseView } from './BaseView.js';
import { APP_NAME, ROUTES, ROLES, MESSAGE_MAX_LENGTH, assetUrl } from '../../Common/constant.js';
import { ChatController } from '../Controller/ChatController.js';
import { appBar, wireAppBar } from './components/appBar.js';
import { escapeHtml } from './components/dom.js';
import { formatMoney } from './components/format.js';
import { icons } from './components/icons.js';
import { toast } from './components/toast.js';

const initialsOf = (name) =>
  String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';

const sameDay = (a, b) => a.toDateString() === b.toDateString();
const clock = (d) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// "14:05" today, "Mon" this week, "12 Mar" otherwise – for the chat list
function shortTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  if (sameDay(d, now)) return clock(d);
  if (now - d < 6 * 864e5) return d.toLocaleDateString('en-GB', { weekday: 'short' });
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
const dayLabel = (d) => (sameDay(d, new Date()) ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }));

const BOOKING_TEXT = 'Hi, I’d like to book a viewing of this room. Which day and time would suit you?';

// Chat between a tenant and a room's landlord (both roles use this screen).
//   #/messages              list + the newest chat
//   #/messages?room=<id>    tenant: start / continue the chat about that room
//   #/messages?c=<id>       open one chat
export class MessagesView extends BaseView {
  title = `Messages – ${APP_NAME}`;
  #chat = ChatController.getInstance();
  #activeId = null;
  #filter = '';
  #listError = '';
  #sending = false;

  get #me() { return this.ctx.userController.getUserModel(); }
  get #isTenant() { return this.#me.role === ROLES.TENANT; }

  render() {
    const user = this.#me;
    return `
      <div class="app-shell chat-shell">
        ${appBar({ title: APP_NAME, user })}
        <main class="chat-layout" id="chat-layout" data-pane="list">
          <aside class="chat-list-pane" aria-label="Conversations">
            <div class="chat-search"><input type="search" id="chat-search" placeholder="Search conversations" aria-label="Search conversations" autocomplete="off"></div>
            <div class="chat-list" id="chat-list" aria-live="polite"></div>
          </aside>
          <section class="chat-main" id="chat-main"></section>
          <aside class="chat-room-pane" id="chat-room" aria-label="Room"></aside>
        </main>
      </div>`;
  }

  onMount() {
    wireAppBar(this);
    const chat = this.#chat;

    this.paintList();
    this.paintMain();
    this.paintRoom();

    this.$('#chat-search').addEventListener('input', (e) => { this.#filter = e.target.value.trim().toLowerCase(); this.paintList(); });
    this.$('#chat-list').addEventListener('click', (e) => {
      const item = e.target.closest('[data-id]');
      if (item) this.select(item.dataset.id);
      else if (e.target.closest('[data-retry]')) { this.#listError = ''; this.paintList(); chat.loadConversations(); }
    });

    this.listen(chat, 'conversationsChanged', () => {
      this.paintList();
      if (this.#activeId) { this.paintHeader(); this.paintRoom(); }
    });
    this.listen(chat, 'conversationsFailed', (message) => { this.#listError = message; this.paintList(); });
    this.listen(chat, 'messagesLoaded', (id, { older }) => { if (id === this.#activeId) this.paintMessages({ older }); });
    this.listen(chat, 'messagesFailed', (id, message) => { if (id === this.#activeId) this.paintMessagesError(message); });
    this.listen(chat, 'messageAdded', (id) => { if (id === this.#activeId) this.paintMessages({ stick: true }); });
    this.listen(chat, 'sendFailed', (id, message, text) => {
      if (id !== this.#activeId) return;
      this.setSending(false);
      const input = this.$('#chat-input');
      if (input && !input.value) input.value = text;
      toast(message);
    });

    this.start();
  }

  destroy() {
    super.destroy();
    this.#chat.setActive(null);
  }

  // ---------- opening a chat ----------

  async start() {
    const chat = this.#chat;
    const { room, c } = this.params;
    await chat.loadConversations();

    if (room && this.#isTenant) {
      const { conversation, message } = await chat.startConversation(room);
      if (conversation) return this.select(conversation.id);
      toast(message || 'We could not open this chat');
    } else if (c) {
      const conv = chat.getModel().conversation(c) || await chat.fetchConversation(c);
      if (conv) return this.select(conv.id);
    }
    // Wide screens: show the newest chat straight away. Phones start on the list.
    const first = chat.getModel().conversations[0];
    if (first && window.matchMedia('(min-width: 900px)').matches) this.select(first.id);
  }

  select(id) {
    const conv = this.#chat.getModel().conversation(id);
    if (!conv) return;
    this.#activeId = id;
    this.#chat.setActive(id);
    this.$('#chat-layout').dataset.pane = 'chat';
    this.paintList();
    this.paintMain();
    this.paintRoom();

    const cached = this.#chat.getModel().messagesOf(id);
    if (cached.loaded) this.paintMessages({ stick: true });
    this.#chat.loadMessages(id, { refresh: cached.loaded });
    this.#chat.markRead(id);
  }

  // ---------- left: the list ----------

  paintList() {
    const box = this.$('#chat-list');
    if (!box) return;
    const all = this.#chat.getModel().conversations;
    const f = this.#filter;
    const list = f
      ? all.filter((c) => [c.other.name, c.room?.title, c.lastMessage?.text].some((t) => String(t || '').toLowerCase().includes(f)))
      : all;

    if (this.#listError && !all.length) {
      box.innerHTML = `<div class="chat-empty"><p class="muted">${escapeHtml(this.#listError)}</p><button type="button" class="btn btn-outline btn-sm" data-retry>Try again</button></div>`;
      return;
    }
    if (!list.length) {
      box.innerHTML = `<div class="chat-empty"><p class="muted">${f ? 'No conversation matches your search.' : this.#isTenant
        ? 'No conversations yet. Open a room and press Message to start one.'
        : 'No messages yet. When a tenant writes to you about a room, the chat appears here.'}</p></div>`;
      return;
    }
    const meId = this.#me.id;
    box.innerHTML = list.map((c) => {
      const last = c.lastMessage;
      const preview = last ? `${last.senderId === meId ? 'You: ' : ''}${last.text}` : 'No messages yet';
      return `
        <button type="button" class="chat-item${c.id === this.#activeId ? ' active' : ''}${c.unread ? ' unread' : ''}" data-id="${escapeHtml(c.id)}">
          <span class="avatar chat-avatar" aria-hidden="true">${escapeHtml(initialsOf(c.other.name))}</span>
          <span class="chat-item-text">
            <span class="chat-item-top"><span class="chat-item-name">${escapeHtml(c.other.name)}</span><span class="chat-item-time">${escapeHtml(shortTime(c.lastMessageAt))}</span></span>
            <span class="chat-item-room">${escapeHtml(c.room?.title || 'Room')}</span>
            <span class="chat-item-preview">${escapeHtml(preview)}${c.unread ? `<b class="badge" aria-label="${c.unread} unread">${c.unread > 99 ? '99+' : c.unread}</b>` : ''}</span>
          </span>
        </button>`;
    }).join('');
  }

  // ---------- middle: the conversation ----------

  paintMain() {
    const main = this.$('#chat-main');
    const conv = this.#activeId && this.#chat.getModel().conversation(this.#activeId);
    if (!conv) {
      main.innerHTML = `<div class="chat-placeholder">${icons.chat(40)}<p>Select a conversation to start chatting</p></div>`;
      return;
    }
    main.innerHTML = `
      <header class="chat-head" id="chat-head"></header>
      <div class="chat-messages" id="chat-messages" aria-live="polite"><p class="muted chat-note">Loading messages…</p></div>
      <div class="chat-compose">
        <textarea id="chat-input" rows="1" maxlength="${MESSAGE_MAX_LENGTH}" placeholder="Type a message…" aria-label="Type a message"></textarea>
        <button type="button" class="btn btn-primary" id="chat-send">Send</button>
      </div>`;
    this.paintHeader();

    const input = this.$('#chat-input');
    const grow = () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 120)}px`; };
    input.addEventListener('input', grow);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.send(); }
    });
    this.$('#chat-send').addEventListener('click', () => this.send());
    this.$('#chat-messages').addEventListener('click', (e) => {
      if (e.target.closest('[data-older]')) {
        e.target.closest('[data-older]').disabled = true;
        this.#chat.loadMessages(this.#activeId, { older: true });
      }
    });
    if (!window.matchMedia('(pointer: coarse)').matches) input.focus();
  }

  paintHeader() {
    const head = this.$('#chat-head');
    const conv = this.#chat.getModel().conversation(this.#activeId);
    if (!head || !conv) return;
    const room = conv.room;
    let action = '';
    if (room && this.#isTenant && room.status === 'active') {
      action = `<a class="hchip" href="#${ROUTES.ROOM_VIEW}?id=${encodeURIComponent(room.id)}">${room.hasPanorama ? 'View 3D' : 'View room'}</a>`;
    } else if (room && !this.#isTenant) {
      action = `<a class="hchip" href="#${ROUTES.ROOM_EDIT}?id=${encodeURIComponent(room.id)}">Edit room</a>`;
    }
    head.innerHTML = `
      <button type="button" class="icon-btn chat-back" id="chat-back" aria-label="Back to conversations">${icons.arrowLeft(20)}</button>
      <span class="avatar chat-avatar" aria-hidden="true">${escapeHtml(initialsOf(conv.other.name))}</span>
      <button type="button" class="btn btn-ghost btn-sm chat-report" data-report="chat" data-id="${escapeHtml(this.#activeId)}">Report</button>
      <div class="chat-head-text">
        <p class="chat-head-name">${escapeHtml(conv.other.name)}</p>
        <p class="chat-head-room">${escapeHtml(room?.title || 'Room')}</p>
      </div>
      ${action}`;
    // the back button is re-created, so re-attach it
    this.$('#chat-back').addEventListener('click', () => { this.$('#chat-layout').dataset.pane = 'list'; });
  }

  // stick: scroll to the newest message. older: keep the reader where they were.
  paintMessages({ stick = false, older = false } = {}) {
    const box = this.$('#chat-messages');
    if (!box) return;
    const { list, hasMore } = this.#chat.getModel().messagesOf(this.#activeId);
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    const prevHeight = box.scrollHeight;
    const meId = this.#me.id;

    if (!list.length) {
      box.innerHTML = `<p class="muted chat-note">${this.#isTenant ? 'Say hello to the landlord 👋 – ask about the room, the price or a viewing.' : 'No messages yet.'}</p>`;
      return;
    }
    let html = hasMore ? '<button type="button" class="hchip chat-older" data-older>Load earlier messages</button>' : '';
    let lastDay = null;
    for (const m of list) {
      const d = new Date(m.createdAt);
      if (!lastDay || !sameDay(lastDay, d)) html += `<p class="chat-day">${escapeHtml(dayLabel(d))}</p>`;
      lastDay = d;
      const mine = m.senderId === meId;
      html += `<div class="msg ${mine ? 'mine' : 'theirs'}"><div class="bubble">${escapeHtml(m.text)}</div><span class="msg-time">${escapeHtml(clock(d))}</span></div>`;
    }
    box.innerHTML = html;

    if (older) box.scrollTop = box.scrollHeight - prevHeight;
    else if (stick || nearBottom) box.scrollTop = box.scrollHeight;
  }

  paintMessagesError(message) {
    const box = this.$('#chat-messages');
    if (box) box.innerHTML = `<p class="muted chat-note">${escapeHtml(message)}</p>`;
  }

  setSending(busy) {
    this.#sending = busy;
    const btn = this.$('#chat-send');
    if (btn) { btn.disabled = busy; btn.textContent = busy ? 'Sending…' : 'Send'; }
  }

  async send() {
    if (this.#sending || !this.#activeId) return;
    const input = this.$('#chat-input');
    const text = input.value;
    if (!text.trim()) return;
    this.setSending(true);
    input.value = '';
    input.style.height = 'auto';
    const ok = await this.#chat.sendMessage(this.#activeId, text);
    if (ok) this.setSending(false);
    input.focus();
  }

  // ---------- right: the room ----------

  paintRoom() {
    const pane = this.$('#chat-room');
    const conv = this.#activeId && this.#chat.getModel().conversation(this.#activeId);
    if (!pane) return;
    if (!conv || !conv.room) { pane.innerHTML = ''; return; }
    const r = conv.room;
    const listed = r.status === 'active';
    const facts = [r.area ? `${r.area} m²` : '', r.address].filter(Boolean).join(' • ');

    let buttons = '';
    if (this.#isTenant) {
      buttons = listed
        ? `<button type="button" class="btn btn-primary btn-block" id="book-viewing">Book a viewing</button>
           <a class="hchip hchip-lg room-panel-link" href="#${ROUTES.ROOM_VIEW}?id=${encodeURIComponent(r.id)}">${r.hasPanorama ? 'View 3D' : 'View room'}</a>`
        : '<p class="muted small">This room is no longer listed.</p>';
    } else {
      buttons = `<a class="btn btn-primary btn-block" href="#${ROUTES.ROOM_EDIT}?id=${encodeURIComponent(r.id)}">Edit room</a>`;
    }

    pane.innerHTML = `
      <div class="card room-panel">
        ${r.coverUrl
          ? `<img class="room-panel-img" src="${escapeHtml(assetUrl(r.coverUrl))}" alt="">`
          : '<div class="room-panel-img room-panel-noimg">No photo</div>'}
        <p class="room-panel-title">${escapeHtml(r.title)}</p>
        <p class="room-panel-price">${formatMoney(r.price)} đ/month</p>
        <p class="muted small room-panel-facts">${escapeHtml(facts)}</p>
        ${buttons}
      </div>`;

    // "Book a viewing" writes the request into the message box; the tenant reads it and presses Send.
    this.$('#book-viewing')?.addEventListener('click', () => {
      const input = this.$('#chat-input');
      if (!input) return;
      this.$('#chat-layout').dataset.pane = 'chat';
      input.value = BOOKING_TEXT;
      input.dispatchEvent(new Event('input'));
      input.focus();
    });
  }
}
