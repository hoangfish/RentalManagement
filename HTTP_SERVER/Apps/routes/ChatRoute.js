const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const C = require('../controllers/ChatController');
const { protect } = require('../middlewares/auth');
const { restrictTo } = require('../middlewares/role');
const { ROLES } = require('../common/constant');

const sendLimiter = rateLimit({
    windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false,
    message: { success: false, message: 'You are sending messages too fast. Please wait a moment' },
});

router.use(protect);

router.get('/conversations', C.listConversations);
router.post('/conversations', restrictTo(ROLES.TENANT), C.startConversation); // only tenants start a chat
router.get('/conversations/:id', C.getConversation);
router.get('/conversations/:id/messages', C.getMessages);
router.post('/conversations/:id/messages', sendLimiter, C.sendMessage);
router.post('/conversations/:id/read', C.markRead);

module.exports = router;
