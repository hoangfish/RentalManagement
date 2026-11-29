import { BaseView } from './BaseView.js';
import { ROUTES, ROLES, APP_NAME } from '../../Common/constant.js';
import { SocketClient } from '../../Protocols/SocketIO/socketclient.js';
import { escapeHtml } from './components/dom.js';
import { icons } from './components/icons.js';

// Placeholder for the signed-in area. The tenant search page and the landlord
// "post a room" page will replace the content of this screen later.

  onMount() {
    const { userController, router } = this.ctx;
    const socket = SocketClient.getInstance();

    const paintStatus = (status) => {
      const live = this.$('#live');
      live.classList.toggle('on', status === 'connected');
      live.querySelector('span').textContent = status === 'connected' ? 'Live' : 'Offline';
    };
    paintStatus(socket.status);
    this.listen(socket, 'statusChanged', paintStatus);

    this.$('#logout-btn').addEventListener('click', () => userController.logoutUser());
    this.listen(userController, 'logoutSuccess', () => router.navigate(ROUTES.LOGIN));
  }
}
