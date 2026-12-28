const express = require('express');
const router = express.Router();
const { registerUser, loginUser, logoutUser, getMe, getConfig, googleLogin, updateProfile, changePassword } = require('../controllers/UserController');
const { protect } = require('../middlewares/auth');
const { authLimiter } = require('../middlewares/rateLimit');

router.route('/register').post(authLimiter, registerUser);
router.route('/login').post(authLimiter, loginUser);
router.route('/google').post(authLimiter, googleLogin);
router.route('/config').get(getConfig);
router.route('/logout').post(logoutUser);
router.route('/me').get(protect, getMe).patch(protect, updateProfile);
router.route('/password').post(authLimiter, protect, changePassword);

module.exports = router;
