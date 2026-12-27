// Shared constants for the HTTP server (counterpart of Pkg/Common/constant.js on the client).

const ROLES = Object.freeze({
    TENANT: 'tenant',     // "Rent a room"
    LANDLORD: 'landlord', // "Rent out a room"
});

const COLLECTIONS = Object.freeze({
    USERS: 'users',
    USER_INDEX: 'userIndex', // unique-key documents (email / phone -> userId)
    ROOMS: 'rooms',
    CONVERSATIONS: 'conversations', // conversations/{roomId_tenantId}/messages/{id}
});

const ROOM_STATUS = Object.freeze({
    DRAFT: 'draft',     // saved, not visible to tenants
    ACTIVE: 'active',   // visible in search ("Visible")
    HIDDEN: 'hidden',   // landlord switched it off
    RENTED: 'rented',   // already rented out
});

// Keep in sync with CLIENT/Pkg/Common/constant.js


module.exports = {
    ROLES, COLLECTIONS, ROOM_STATUS, AMENITIES, NEARBY,
    MIN_PHOTOS, MAX_PHOTOS, MAX_PHOTO_BYTES,
    MAX_PANORAMAS, MAX_PANORAMA_BYTES, PANORAMA_MIN_WIDTH, PANORAMA_MAX_WIDTH, PANORAMA_RATIO_TOLERANCE, PANORAMA_LABEL_MAX,
    MESSAGE_MAX_LENGTH, MESSAGES_PAGE,
    PASSWORD_MIN_LENGTH, PASSWORD_MAX_BYTES, BCRYPT_ROUNDS,
};
