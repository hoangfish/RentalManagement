// Tells SOCKET_SERVER to push something to people who are online.
// Best effort: if the socket server is down, nothing breaks – messages are already saved and
// the other person sees them the next time they open the chat.
const crypto = require('crypto');

const socketUrl = () => (process.env.SOCKET_INTERNAL_URL || 'http://localhost:3001').replace(/\/$/, '');

// Both servers already share JWT_SECRET, so the internal key is derived from it (no extra setting).
const internalKey = () =>
    crypto.createHmac('sha256', String(process.env.JWT_SECRET || '')).update('socket-internal').digest('hex');

// emits: [{ room: 'user:<id>', event: 'chat:message', payload }]
async function pushToSockets(emits) {
    try {
        await fetch(`${socketUrl()}/internal/emit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-internal-key': internalKey() },
            body: JSON.stringify({ emits }),
            signal: AbortSignal.timeout(2000),
        });
    } catch {
        /* socket server not running: fine */
    }
}

module.exports = { pushToSockets, internalKey };
