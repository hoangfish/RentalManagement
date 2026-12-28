// Counterpart of main.qml + main.cpp: creates the controllers, registers the screens, starts the app.
import { ROUTES, ROLES } from '../../Common/constant.js';
import { UserController } from '../Controller/UserController.js';
import { RoomController } from '../Controller/RoomController.js';
import { SearchController } from '../Controller/SearchController.js';
import { ChatController } from '../Controller/ChatController.js';
import { Router } from './Router.js';
import { IntroView } from './IntroView.js';
import { LoginView } from './LoginView.js';
import { RegisterView } from './RegisterView.js';
import { SearchView } from './SearchView.js';
import { RoomView } from './RoomView.js';
import { MessagesView } from './MessagesView.js';
import { MyRoomsView } from './MyRoomsView.js';
import { RoomFormView } from './RoomFormView.js';
import { ProfileView, AdminView } from './AccountViews.js';
import { SeekerView, SavedView, RoommatesView, MatchView } from './SeekerViews.js';
import { openReport } from './components/reportDialog.js';
import { LOG, LogLevel } from '../../Utils/Logger/logger.js';

async function bootstrap() {
  LOG(LogLevel.INFO, 'Start app', 'main');

  const userController = UserController.getInstance();
  const roomController = RoomController.getInstance();
  const searchController = SearchController.getInstance();
  const chatController = ChatController.getInstance();
  userController.on('logoutSuccess', () => { roomController.clear(); searchController.clear(); chatController.clear(); }); // never show one user's data to the next
  // Whenever someone signs in (password, Google or a restored session) load their chats for the unread badge.
  const userModel = userController.getUserModel();
  userModel.on('changed', () => { if (userModel.isLoggedIn) chatController.loadConversations(); });
  const router = new Router(document.getElementById('app'), { userController });

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-report]');
    if (b) openReport(b.dataset.report, b.dataset.id);
  });

  router
    .add(ROUTES.PROFILE, ProfileView, 'auth')
    .add(ROUTES.ADMIN, AdminView, 'admin')
    .add(ROUTES.SEEKER, SeekerView, 'seeker')
    .add(ROUTES.SAVED, SavedView, ROLES.TENANT)
    .add(ROUTES.ROOMMATES, RoommatesView, 'seeker')
    .add(ROUTES.MATCHES, MatchView, ROLES.TENANT)
    .add(ROUTES.INTRO, IntroView)
    .add(ROUTES.LOGIN, LoginView, 'guest')
    .add(ROUTES.REGISTER, RegisterView, 'guest')
    .add(ROUTES.HOME, SearchView, ROLES.TENANT)
    .add(ROUTES.ROOM_VIEW, RoomView, ROLES.TENANT)
    .add(ROUTES.MESSAGES, MessagesView, 'auth')
    .add(ROUTES.MY_ROOMS, MyRoomsView, ROLES.LANDLORD)
    .add(ROUTES.ROOM_NEW, RoomFormView, ROLES.LANDLORD)
    .add(ROUTES.ROOM_EDIT, RoomFormView, ROLES.LANDLORD);

  await userController.restoreSession(); // so a refresh keeps you signed in
  router.start();
}

bootstrap();
