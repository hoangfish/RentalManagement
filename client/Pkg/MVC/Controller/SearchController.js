import { Emitter } from '../../Common/signal.js';
import { URL_ROOMS, URL_ROOMS_SEARCH, DEFAULT_RADIUS_KM } from '../../Common/constant.js';
import { validateSearch, parsePriceRange, parseArea, firstError } from '../../Common/validators.js';
import { HttpClientImpl } from '../../Protocols/Http/httpclientimpl.js';
import { LOG, LogLevel } from '../../Utils/Logger/logger.js';
import { SearchModel } from '../Models/SearchModel.js';

const TAG = 'SearchController';

// Tenant side. Signals:
//   searchStarted()                 searchDone(model)          searchFailed(message, fieldErrors)
//   roomDetailsLoaded(room)         roomDetailsFailed(message)
//   contactLoaded(roomId, contact)  contactFailed(roomId, message)
export class SearchController extends Emitter {
  static #instance = null;
  static getInstance() {
    if (!SearchController.#instance) SearchController.#instance = new SearchController();
    return SearchController.#instance;
  }

  #seq = 0; // only the newest search may update the screen
  lastForm = null; // what the tenant typed last, so the form can be refilled when they come back from a room page

  constructor() {
    super();
    this.http = HttpClientImpl.getInstance();
    this.searchModel = new SearchModel();
  }

  getSearchModel() { return this.searchModel; }

  // form: { address, radiusKm, price, minArea, nearby: string[] }  (raw text from the form)
  async search(form) {
    this.lastForm = { ...form, nearby: [...(form.nearby || [])] };
    const errors = validateSearch(form);
    if (Object.keys(errors).length) {
      this.emit('searchFailed', firstError(errors), errors);
      return;
    }


  // One room for the room page (works for a pasted / refreshed link too).
  async loadRoomDetails(roomId) {
    const response = await this.http.sendGetRequest(`${URL_ROOMS}/${encodeURIComponent(roomId)}/details`);
    if (response.success) this.emit('roomDetailsLoaded', response.data.room);
    else this.emit('roomDetailsFailed', response.message);
  }

  // Counts a "View 3D" open (shown to the landlord). Best effort: never bothers the tenant.
  async recordView3d(roomId) {
    await this.http.sendPostRequest(`${URL_ROOMS}/${encodeURIComponent(roomId)}/view3d`, {});
  }

  async loadContact(roomId) {
    const response = await this.http.sendGetRequest(`${URL_ROOMS}/${encodeURIComponent(roomId)}/contact`);
    if (response.success) this.emit('contactLoaded', roomId, response.data);
    else this.emit('contactFailed', roomId, response.message);
  }

  clear() { this.#seq++; this.lastForm = null; this.searchModel.clear(); }
}
