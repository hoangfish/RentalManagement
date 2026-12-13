const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const C = require('../controllers/RoomController');
const { protect } = require('../middlewares/auth');
const { restrictTo, assignRoomId, loadOwnedRoom } = require('../middlewares/role');
const { uploadRoomFiles } = require('../config/storage');
const { ROLES } = require('../common/constant');

const landlord = restrictTo(ROLES.LANDLORD);
const tenant = restrictTo(ROLES.TENANT);

// Each search can call the free map services, so keep it modest per IP.
const searchLimiter = rateLimit({
    windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false,
    message: { success: false, message: 'Too many searches. Please wait a moment' },
});



module.exports = router;
