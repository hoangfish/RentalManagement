import { Emitter } from '../../Common/signal.js';

// The tenant's latest search: where they searched from and which rooms matched.
// Emits 'changed' whenever new results arrive.


  setResults({ results = [], center = null, radiusKm = 3, total = 0 } = {}) {
    this.#results = results;
    this.#center = center;
    this.#radiusKm = radiusKm;
    this.#total = total;
    this.#loaded = true;
    this.emit('changed');
  }

  find(id) { return this.#results.find((r) => r.id === id) || null; }

  clear() { this.setResults(); this.#loaded = false; }
}
