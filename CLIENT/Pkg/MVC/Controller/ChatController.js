import { Emitter } from '../../Common/signal.js';
import { URL_CHAT_CONVERSATIONS, MESSAGE_MAX_LENGTH } from '../../Common/constant.js';
import { HttpClientImpl } from '../../Protocols/Http/httpclientimpl.js';
import { SocketClient } from '../../Protocols/SocketIO/socketclient.js';
import { LOG, LogLevel } from '../../Utils/Logger/logger.js';
import { ChatModel } from '../Models/ChatModel.js';

const TAG = 'ChatController';
const enc = encodeURIComponent;

// Signals:
//   conversationsChanged()           the list / unread counts changed
//   conversationsFailed(message)
//   unreadChanged(total)
//   messagesLoaded(id, { older })    messagesFailed(id, message)
//   messageAdded(id, message)        a new message is in an opened chat (sent by me or the other person)
//   sendFailed(id, message, text)
export class ChatController extends Emitter {
  static #instance = null;
  static getInstance() {
    if (!ChatController.#instance) ChatController.#instance = new ChatController();
    return ChatController.#instance;
  }

  #activeId = null;
  #lastUnread = 0;

  constructor() {
    super();
    this.http = HttpClientImpl.getInstance();
    this.model = new ChatModel();
    this.model.on('changed', () => {
      this.emit('conversationsChanged');
      const total = this.model.unreadTotal;
      if (total !== this.#lastUnread) { this.#lastUnread = total; this.emit('unreadChanged', total); }
    });

    const socket = SocketClient.getInstance();
    socket.on('chatMessage', (payload) => this.#onPush(payload));
    // After a lost connection we may have missed messages: refresh what is on screen.
    socket.on('statusChanged', (status) => {
      if (status !== 'connected' || (!this.model.conversations.length && !this.#activeId)) return;
      this.loadConversations();
      if (this.#activeId) this.loadMessages(this.#activeId, { refresh: true });
    });
  }

  getModel() { return this.model; }
  get unreadTotal() { return this.model.unreadTotal; }

  // The chat screen tells us which chat is open, so new messages in it are marked as read straight away.
  setActive(id) { this.#activeId = id; }

  clear() { this.#activeId = null; this.model.clear(); }

  async loadConversations() {
    const response = await this.http.sendGetRequest(URL_CHAT_CONVERSATIONS);
    if (response.success) this.model.setConversations(response.data.conversations);
    else this.emit('conversationsFailed', response.message);
  }

  // Tenant pressed "Message" on a room. Resolves with the conversation, or null (+ message).
  async startConversation(roomId) {
    const response = await this.http.sendPostRequest(URL_CHAT_CONVERSATIONS, { roomId });
    if (!response.success) return { conversation: null, message: response.message };
    this.model.upsert(response.data.conversation);
    return { conversation: response.data.conversation };
  }

  // A chat that is not in the list yet (e.g. opened from a link)
  async fetchConversation(id) {
    const response = await this.http.sendGetRequest(`${URL_CHAT_CONVERSATIONS}/${enc(id)}`);
    if (!response.success) return null;
    this.model.upsert(response.data.conversation);
    return response.data.conversation;
  }

  // refresh: replace what we have with the newest page. older: load the page before the oldest message.
  async loadMessages(id, { refresh = false, older = false } = {}) {
    const have = this.model.messagesOf(id);
    if (have.loaded && !refresh && !older) { this.emit('messagesLoaded', id, { older: false }); return; }

    let url = `${URL_CHAT_CONVERSATIONS}/${enc(id)}/messages`;
    if (older && have.list.length) url += `?before=${enc(have.list[0].createdAt)}`;
    const response = await this.http.sendGetRequest(url);
    if (!response.success) { this.emit('messagesFailed', id, response.message); return; }

    if (older) this.model.prependMessages(id, response.data.messages, response.data.hasMore);
    else this.model.setMessages(id, response.data.messages, response.data.hasMore);
    this.emit('messagesLoaded', id, { older });
  }

  // Resolves true when sent. On failure emits sendFailed so the screen can keep the text.
  async sendMessage(id, rawText) {
    const text = String(rawText ?? '').trim();
    if (!text) return false;
    if (text.length > MESSAGE_MAX_LENGTH) {
      this.emit('sendFailed', id, `A message can have at most ${MESSAGE_MAX_LENGTH} characters`, rawText);
      return false;
    }
    const response = await this.http.sendPostRequest(`${URL_CHAT_CONVERSATIONS}/${enc(id)}/messages`, { text });
    if (!response.success) {
      LOG(LogLevel.ERROR, `Send failed: ${response.message}`, TAG);
      this.emit('sendFailed', id, response.message, rawText);
      return false;
    }
    this.model.upsert(response.data.conversation);
    if (this.model.addMessage(id, response.data.message)) this.emit('messageAdded', id, response.data.message);
    return true;
  }

  async markRead(id) {
    const conv = this.model.conversation(id);
    if (!conv || !conv.unread) return;
    this.model.setUnread(id, 0);
    await this.http.sendPostRequest(`${URL_CHAT_CONVERSATIONS}/${enc(id)}/read`, {});
  }

  // A message arrived through the socket (from the other person, or from my other tab).
  #onPush({ conversation, message } = {}) {
    if (!conversation || !message) return;
    const fromOther = message.senderId === conversation.other.id;
    const watching = this.#activeId === conversation.id && document.visibilityState === 'visible';
    this.model.upsert(conversation);
    if (this.model.addMessage(conversation.id, message)) this.emit('messageAdded', conversation.id, message);
    if (watching && fromOther) this.markRead(conversation.id);
  }
}
