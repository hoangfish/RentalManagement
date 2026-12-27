const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const C = require('../controllers/ChatController');


router.use(protect);

router.get('/conversations', C.listConversations);
router.post('/conversations', restrictTo(ROLES.TENANT), C.startConversation); // only tenants start a chat
router.get('/conversations/:id', C.getConversation);
router.get('/conversations/:id/messages', C.getMessages);
router.post('/conversations/:id/messages', sendLimiter, C.sendMessage);
router.post('/conversations/:id/read', C.markRead);

module.exports = router;
