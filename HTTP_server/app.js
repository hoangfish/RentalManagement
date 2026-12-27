require('dotenv').config();
require('colors');
const express = require('express');
const http = require('http');
const cors = require('cors');
const compression = require('compression');
const helmet = require('helmet');

const DBConnection = require('./Apps/config/db');
const { getSecret } = require('./Apps/middlewares/auth');
const { AppError } = require('./Apps/common/errors');
const userRoutes = require('./Apps/routes/UserRoute');
const roomRoutes = require('./Apps/routes/RoomRoute');
const chatRoutes = require('./Apps/routes/ChatRoute');
const { UPLOAD_DIR } = require('./Apps/config/storage');

const app = express();

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',').map(s => s.trim()).filter(Boolean);

app.use(compression());
app.use(helmet());
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '100kb' }));

const versionOne = (routeName) => `/api/v1/${routeName}`;


start().catch((err) => {
    console.error('Could not start the server:'.red, err.message);
    process.exit(1);
});
