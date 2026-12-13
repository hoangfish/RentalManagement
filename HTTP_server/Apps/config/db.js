// Firebase / Firestore connection (replaces the old MongoDB connection).
const fs = require('fs');
const path = require('path');
const { initializeApp, cert, applicationDefault } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

let db = null;

function buildCredential() {
    const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    if (keyPath) {
        const abs = path.resolve(keyPath);
        if (!fs.existsSync(abs)) {
            throw new Error(`Firebase service account file not found: ${abs}`);
        }
        return cert(JSON.parse(fs.readFileSync(abs, 'utf8')));
    }
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
        return cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON));
    }
    return applicationDefault();
}

module.exports = DBConnection;
module.exports.getDb = getDb;
