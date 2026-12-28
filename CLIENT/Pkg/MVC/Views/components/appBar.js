import { ROUTES, homeRouteFor } from '../../../Common/constant.js';
import { ChatController } from '../../Controller/ChatController.js';
import { SocketClient } from '../../../Protocols/SocketIO/socketclient.js';
import { HttpClientImpl } from '../../../Protocols/Http/httpclientimpl.js';
import { URL_SERVER_BACKEND } from '../../../Common/constant.js';
import { escapeHtml } from './dom.js';

// Red top bar shared by every signed-in screen: title, realtime status, log out, avatar.
export function appBar({ title, user }) {
  return `
    <header class="app-bar">
      <a class="app-bar-title" href="#${homeRouteFor(user.role)}">${escapeHtml(title)}</a>
      <div class="app-bar-right">
        ${user.role === 'tenant' ? `<a class="app-bar-link" href="#${ROUTES.SAVED}">Saved</a><a class="app-bar-link" href="#${ROUTES.MATCHES}">For you</a>` : ''}
        ${['tenant', 'student'].includes(user.role) ? `<a class="app-bar-link" href="#${ROUTES.SEEKER}">Preferences</a><a class="app-bar-link" href="#${ROUTES.ROOMMATES}">Roommates</a>` : ''}
        <a class="app-bar-link" href="#${ROUTES.PROFILE}">Notifications<b class="badge" id="note-badge" hidden></b></a>
        <a class="app-bar-link" href="#${ROUTES.MESSAGES}" id="msg-link">Messages<b class="badge" id="msg-badge" hidden></b></a>
        <span class="live" id="live" title="Realtime connection"><i></i><span>Offline</span></span>
        <button type="button" class="btn btn-light btn-sm" id="logout-btn">Log out</button>
        <a class="avatar" href="#${ROUTES.PROFILE}" title="My profile" aria-label="My profile">${escapeHtml(user.initials)}</a>
      </div>
    </header>`;
}

// Call from onMount() of a view that rendered appBar().
export function wireAppBar(view) {
  const { userController, router } = view.ctx;
  const socket = SocketClient.getInstance();

  const paintStatus = (status) => {
    const live = view.$('#live');
    if (!live) return;
    live.classList.toggle('on', status === 'connected');
    live.querySelector('span').textContent = status === 'connected' ? 'Live' : 'Offline';
  };
  paintStatus(socket.status);
  view.listen(socket, 'statusChanged', paintStatus);

  const chat = ChatController.getInstance();
  const paintBadge = (total) => {
    const badge = view.$('#msg-badge');
    if (!badge) return;
    badge.hidden = !total;
    badge.textContent = total > 99 ? '99+' : String(total);
  };
  paintBadge(chat.unreadTotal);
  view.listen(chat, 'unreadChanged', paintBadge);

  HttpClientImpl.getInstance().sendGetRequest(`${URL_SERVER_BACKEND}/api/v1/notifications`).then((res) => {
    const badge = view.$('#note-badge');
    const unread = res.data?.filter((n) => !n.read).length;
    if (badge && unread) { badge.hidden = false; badge.textContent = String(unread); }
  });

  view.$('#logout-btn').addEventListener('click', () => userController.logoutUser());
  view.listen(userController, 'logoutSuccess', () => router.navigate(ROUTES.LOGIN));
}
