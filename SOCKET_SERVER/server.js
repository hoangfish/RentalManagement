require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 16) {
  console.error('JWT_SECRET is missing or too short. Set it in SOCKET_SERVER/.env (same value as HTTP_SERVER).');
  process.exit(1);
}

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',').map(s => s.trim()).filter(Boolean);

// Same key HTTP_SERVER derives from the shared JWT_SECRET (see HTTP_SERVER/Apps/common/socketNotify.js)
const internalKey = crypto.createHmac('sha256', secret).update('socket-internal').digest('hex');
const sameKey = (a) => {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(internalKey);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// Only HTTP_SERVER calls this: "push this event to these users".
function handleInternalEmit(req, res) {
  if (!sameKey(req.headers['x-internal-key'])) { res.writeHead(403); return res.end(); }
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 100 * 1024) { res.writeHead(413); res.end(); req.destroy(); }
  });
  req.on('end', () => {
    try {
      const { emits } = JSON.parse(body);
      for (const e of Array.isArray(emits) ? emits : []) {
        if (typeof e.room === 'string' && e.room.startsWith('user:') && typeof e.event === 'string') {
          io.to(e.room).emit(e.event, e.payload);
        }
      }
      res.writeHead(204);
    } catch {
      res.writeHead(400);
    }
    res.end();
  });
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true, message: 'ok' }));
  }
  if (req.method === 'POST' && req.url === '/internal/emit') return handleInternalEmit(req, res);
  res.writeHead(404);
  res.end();
});

const io = new Server(server, { cors: { origin: allowedOrigins } });

// Only clients holding a valid login token (issued by HTTP_SERVER) may connect.
io.use((socket, next) => {
  const token = socket.handshake.auth && socket.handshake.auth.token;
  if (!token) return next(new Error('Missing token'));
  try {
    const payload = jwt.verify(token, secret);
    socket.data.userId = payload.sub;
    socket.data.role = payload.role;
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

io.on('connection', (socket) => {
  const { userId, role } = socket.data;
  console.log(`Client connected: ${socket.id} (user ${userId}, ${role})`);

  // Private room per user: later used to push messages / notifications to one person.
  socket.join(`user:${userId}`);
  socket.emit('connected', { userId });

  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

const PORT = process.env.SOCKET_PORT || 3001;
server.listen(PORT, () => {
  console.log(`Socket server listening on port ${PORT}`);
});
