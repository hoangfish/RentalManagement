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

  clear() { this.#seq++; this.lastForm = null; this.searchModel.clear(); }
}
