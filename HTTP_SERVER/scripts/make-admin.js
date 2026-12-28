// Usage (inside HTTP_SERVER): node scripts/make-admin.js someone@example.com   (register that account first)
require('dotenv').config();
const DBConnection = require('../Apps/config/db');
const { getDb } = require('../Apps/config/db');
const { UserModel } = require('../Apps/models/UserModel');

(async () => {
    await DBConnection();
    const user = await UserModel.findByIdentifier(String(process.argv[2] || '').trim().toLowerCase(), true);
    if (!user) throw new Error('No account with that email');
    await getDb().collection('users').doc(user.id).update({ role: 'admin' });
    console.log(`${user.email} is now an admin`);
    process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
