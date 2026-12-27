// "What is around this room?" using OpenStreetMap's Overpass API (free, no key).
// Returns which of 'school' | 'market' | 'bus' exist within WALK_M metres of a point.
// Be polite: one request at a time, at least MIN_GAP_MS apart. Results are stored on the room,
// so each room is looked up once (not on every search).
const { reason } = require('./netError');





// Throws if every server fails (callers treat that as "unknown", not as "nothing nearby").
async function fetchNearby({ lat, lng }) {
    return enqueue(async () => {
        const failures = [];
        for (const endpoint of ENDPOINTS) {
            try { return await ask(endpoint, lat, lng); } catch (err) { failures.push(`${new URL(endpoint).host}: ${reason(err)}`); }
        }
        throw new Error(failures.join('; '));
    });
}

module.exports = { fetchNearby, classify };
