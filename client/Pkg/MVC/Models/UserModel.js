import { Emitter } from '../../Common/signal.js';

// Holds the signed-in user's data. Emits 'changed' whenever it is updated or cleared.
export class UserModel extends Emitter {
  #id = '';
  #firstName = '';
  #lastName = '';
  #email = '';
  #phone = '';
  #role = '';
  #token = '';



  setToken(token) {
    this.#token = token || '';
  }

  clear() {
    this.setToken('');
    this.setUser();
  }
}
