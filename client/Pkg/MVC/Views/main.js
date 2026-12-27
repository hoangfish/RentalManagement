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

    .add(ROUTES.ROOM_NEW, RoomFormView, ROLES.LANDLORD)
    .add(ROUTES.ROOM_EDIT, RoomFormView, ROLES.LANDLORD);

  await userController.restoreSession(); // so a refresh keeps you signed in
  router.start();
}

bootstrap();
