// Firebase / Firestore connection (replaces the old MongoDB connection).
const fs = require('fs');
const path = require('path');
const { initializeApp, cert, applicationDefault } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

let db = null;


module.exports = DBConnection;
module.exports.getDb = getDb;
