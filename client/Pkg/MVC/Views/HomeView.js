import { BaseView } from './BaseView.js';
import { ROUTES, ROLES, APP_NAME } from '../../Common/constant.js';
import { SocketClient } from '../../Protocols/SocketIO/socketclient.js';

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
