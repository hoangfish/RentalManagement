require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');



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
