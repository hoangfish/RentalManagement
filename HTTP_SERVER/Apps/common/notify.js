const { getDb } = require('../config/db');
module.exports = (userId, text) => getDb().collection('notifications').add({ userId, text, read: false, createdAt: new Date() });
