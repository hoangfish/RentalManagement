// Firestore layout
//   users/{userId}                 -> profile + password hash
//   userIndex/email_<encoded>      -> { userId }   (guarantees unique emails)
//   userIndex/phone_<number>       -> { userId }   (guarantees unique phone numbers)
// The index documents are written in the same transaction as the user, so two people
// can never register the same email/phone at the same time.
const { getDb } = require('../config/db');
const { COLLECTIONS } = require('../common/constant');
const { AppError } = require('../common/errors');

const emailKey = (email) => `email_${encodeURIComponent(email)}`;
const phoneKey = (phone) => `phone_${phone}`;

const fromDoc = (doc) => (doc.exists ? { id: doc.id, ...doc.data() } : null);



module.exports = { UserModel };
