import { Emitter } from '../../Common/signal.js';

// Holds the signed-in user's chats. Emits 'changed' whenever the list changes.
//   conversation = { id, roomId, other:{id,name,role}, room:{...}|null, lastMessage, lastMessageAt, unread }
//   messages     = per conversation { list: message[] (oldest first), hasMore, loaded }
export class ChatModel extends Emitter {
  #conversations = new Map();
  #messages = new Map();

  // Newest first; chats just started (no message yet) stay on top.
  get conversations() {
    return [...this.#conversations.values()].sort((a, b) =>
      (b.lastMessageAt ? Date.parse(b.lastMessageAt) : Infinity) - (a.lastMessageAt ? Date.parse(a.lastMessageAt) : Infinity));
  }
  get unreadTotal() {
    let n = 0;
    for (const c of this.#conversations.values()) n += c.unread || 0;
    return n;
  }

  conversation(id) { return this.#conversations.get(id) || null; }

  // Replaces the whole list with the server's, but keeps chats that were just started here (still empty).
  setConversations(list) {
    const fresh = new Map(list.map((c) => [c.id, c]));
    for (const [id, c] of this.#conversations) if (!c.lastMessageAt && !fresh.has(id)) fresh.set(id, c);
    this.#conversations = fresh;
    this.emit('changed');
  }

  // Never let an older copy overwrite a newer one (REST answer and socket push can arrive in any order).
  upsert(conv) {
    const old = this.#conversations.get(conv.id);
    if (old?.lastMessageAt && conv.lastMessageAt && Date.parse(conv.lastMessageAt) < Date.parse(old.lastMessageAt)) return;
    this.#conversations.set(conv.id, conv);
    this.emit('changed');
  }

  setUnread(id, n) {
    const c = this.#conversations.get(id);
    if (!c || c.unread === n) return;
    c.unread = n;
    this.emit('changed');
  }

  messagesOf(id) { return this.#messages.get(id) || { list: [], hasMore: false, loaded: false }; }

  setMessages(id, list, hasMore) {
    this.#messages.set(id, { list, hasMore, loaded: true });
  }

  prependMessages(id, older, hasMore) {
    const cur = this.messagesOf(id);
    const known = new Set(cur.list.map((m) => m.id));
    this.#messages.set(id, { list: [...older.filter((m) => !known.has(m.id)), ...cur.list], hasMore, loaded: true });
  }

  // Returns false when we already have this message (e.g. the socket echo of what we just sent).
  addMessage(id, message) {
    const cur = this.#messages.get(id);
    if (!cur || !cur.loaded) return true; // not opened yet: it will be fetched with the rest when opened
    if (cur.list.some((m) => m.id === message.id)) return false;
    cur.list.push(message);
    return true;
  }

  clear() {
    this.#conversations.clear();
    this.#messages.clear();
    this.emit('changed');
  }
}
