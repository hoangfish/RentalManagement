import { URL_USER_CONFIG } from '../../Common/constant.js';
import { HttpClientImpl } from '../Http/httpclientimpl.js';
import { LOG, LogLevel } from '../../Utils/Logger/logger.js';

// "Sign in with Google" using Google Identity Services (the official script from Google).
// The Google client id is kept on the server (HTTP_SERVER/.env -> GOOGLE_CLIENT_ID) and fetched from there.
//
// Browsers only open the Google window when it is started right inside a click, so call prepare()
// when the screen opens (loads the script + client id) and signIn() in the click handler.
const GSI_SRC = 'https://accounts.google.com/gsi/client';
const TAG = 'GoogleAuth';

export class GoogleAuth {
  static #client = null;
  static #pending = null;
  static #preparing = null;
  static #error = '';

  static prepare() {
    if (GoogleAuth.#client) return Promise.resolve();
    GoogleAuth.#preparing ??= GoogleAuth.#setup().finally(() => { GoogleAuth.#preparing = null; });
    return GoogleAuth.#preparing;
  }

  static async #setup() {
    GoogleAuth.#error = '';
    const config = await HttpClientImpl.getInstance().sendGetRequest(URL_USER_CONFIG);
    if (!config.success) { GoogleAuth.#error = config.message; return; }
    const clientId = config.data?.googleClientId;
    if (!clientId) {
      GoogleAuth.#error = 'Google sign-in is not set up yet (the server needs GOOGLE_CLIENT_ID – see the README)';
      return;
    }
    try {
      await GoogleAuth.#loadScript();
    } catch {
      GoogleAuth.#error = 'Could not load Google sign-in. Please check your connection';
      return;
    }
    GoogleAuth.#client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      callback: (response) => {
        const p = GoogleAuth.#pending; GoogleAuth.#pending = null;
        if (!p) return;
        if (response.error || !response.access_token) p.reject(new Error('Google sign-in failed. Please try again'));
        else p.resolve(response.access_token);
      },
      error_callback: (err) => {
        const p = GoogleAuth.#pending; GoogleAuth.#pending = null;
        if (!p) return;
        if (err?.type === 'popup_closed') p.reject(Object.assign(new Error('Cancelled'), { cancelled: true }));
        else if (err?.type === 'popup_failed_to_open') p.reject(new Error('The Google window was blocked. Please allow pop-ups for this site'));
        else p.reject(new Error('Google sign-in failed. Please try again'));
      },
    });
    LOG(LogLevel.INFO, 'Google sign-in ready', TAG);
  }

  static #loadScript() {
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GSI_SRC;
      script.async = true;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  // Resolves with a Google access token. Rejects with an Error ({ cancelled: true } if the window was closed).
  static signIn() {
    return new Promise((resolve, reject) => {
      if (!GoogleAuth.#client) {
        GoogleAuth.prepare(); // try again in the background for the next click
        return reject(new Error(GoogleAuth.#error || 'Google sign-in is still loading. Please try again in a moment'));
      }
      GoogleAuth.#pending = { resolve, reject };
      GoogleAuth.#client.requestAccessToken({ prompt: 'select_account' });
    });
  }
}
