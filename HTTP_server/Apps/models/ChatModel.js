// Firestore layout
//   conversations/{roomId}_{tenantId}            one chat per tenant per room
//       roomId, tenantId, tenantName, landlordId, landlordName, participants[tenantId, landlordId],
//       lastMessage {text, senderId, createdAt} | null, lastMessageAt | null, unread { <userId>: n }, createdAt
//   conversations/{id}/messages/{messageId}      senderId, text, createdAt
// Queries only use one field (array-contains / orderBy), so no composite index has to be created.
const { FieldValue } = require('firebase-admin/firestore');
const { getDb } = require('../config/db');
const { COLLECTIONS, MESSAGES_PAGE } = require('../common/constant');
const { photoUrl } = require('../config/storage');

const col = () => getDb().collection(COLLECTIONS.CONVERSATIONS);
const toDate = (v) => (v && typeof v.toDate === 'function' ? v.toDate() : v instanceof Date ? v : null);
const iso = (v) => toDate(v)?.toISOString() ?? null;
const fromDoc = (doc) => (doc.exists ? { id: doc.id, ...doc.data() } : null);

const conversationId = (roomId, tenantId) => `${roomId}_${tenantId}`;

const roomSummary = (room) => {
    if (!room) return null;
    const cover = room.photos?.[0];
    return {
        id: room.id,
        title: room.title,
        price: room.price,
        area: room.area,
        address: room.address,
        status: room.status,
        hasPanorama: Boolean(room.panoramas?.length),
        coverUrl: cover ? photoUrl(room.id, cover.file) : null,
    };
};

class ChatModel {
    static id = conversationId;

    static async findById(id) {
        return fromDoc(await col().doc(String(id)).get());
    }

    // Creates the conversation when it does not exist yet (safe if two requests race).
    static async ensure({ room, tenant }) {
        const id = conversationId(room.id, tenant.id);
        const ref = col().doc(id);
        const snap = await ref.get();
        if (snap.exists) return fromDoc(snap);
        const data = {
            roomId: room.id,
            tenantId: tenant.id,
            tenantName: `${tenant.firstName} ${tenant.lastName}`.trim(),
            landlordId: room.ownerId,
            landlordName: room.ownerName,
            participants: [tenant.id, room.ownerId],
            lastMessage: null,
            lastMessageAt: null,
            unread: { [tenant.id]: 0, [room.ownerId]: 0 },
            createdAt: new Date(),
        };
        try { await ref.create(data); } catch (err) { if (err.code !== 6) throw err; } // 6 = already exists
        return { id, ...data };
    }

    // Conversations that have at least one message, newest first.
    static async listFor(userId) {
        const snap = await col().where('participants', 'array-contains', userId).limit(200).get();
        return snap.docs.map(fromDoc)
            .filter((c) => c.lastMessageAt)
            .sort((a, b) => toDate(b.lastMessageAt) - toDate(a.lastMessageAt));
    }

    static async rooms(roomIds) {
        const ids = [...new Set(roomIds)];
        if (!ids.length) return new Map();
        const refs = ids.map((id) => getDb().collection(COLLECTIONS.ROOMS).doc(id));
        const docs = await getDb().getAll(...refs);
        return new Map(docs.filter((d) => d.exists).map((d) => [d.id, { id: d.id, ...d.data() }]));
    }

    static async messages(conversationId_, { before } = {}) {
        let q = col().doc(conversationId_).collection('messages').orderBy('createdAt', 'desc');
        if (before) q = q.startAfter(new Date(before));
        const snap = await q.limit(MESSAGES_PAGE).get();
        const list = snap.docs.map((d) => ChatModel.messageToPublic(conversationId_, { id: d.id, ...d.data() })).reverse();
        return { messages: list, hasMore: snap.size === MESSAGES_PAGE };
    }

    static async addMessage(conv, senderId, text) {
        const otherId = conv.participants.find((p) => p !== senderId);
        const convRef = col().doc(conv.id);
        const msgRef = convRef.collection('messages').doc();
        const now = new Date();
        const message = { senderId, text, createdAt: now };
        const batch = getDb().batch();
        batch.set(msgRef, message);
        batch.update(convRef, {
            lastMessage: { text: text.slice(0, 200), senderId, createdAt: now },
            lastMessageAt: now,
            [`unread.${otherId}`]: FieldValue.increment(1),
            [`unread.${senderId}`]: 0,
        });
        await batch.commit();
        const unread = { ...(conv.unread || {}), [otherId]: ((conv.unread || {})[otherId] || 0) + 1, [senderId]: 0 };
        const updated = { ...conv, lastMessage: { text: text.slice(0, 200), senderId, createdAt: now }, lastMessageAt: now, unread };
        return { message: ChatModel.messageToPublic(conv.id, { id: msgRef.id, ...message }), conversation: updated, otherId };
    }

    static async markRead(conv, userId) {
        if (!(conv.unread && conv.unread[userId])) return;
        await col().doc(conv.id).update({ [`unread.${userId}`]: 0 });
    }

    static messageToPublic(conversationId_, m) {
        return { id: m.id, conversationId: conversationId_, senderId: m.senderId, text: m.text, createdAt: iso(m.createdAt) };
    }

    // The conversation as one person sees it (the other person's name, their own unread count).
    static toPublic(conv, viewerId, room) {
        const isTenant = conv.tenantId === viewerId;
        return {
            id: conv.id,
            roomId: conv.roomId,
            other: isTenant
                ? { id: conv.landlordId, name: conv.landlordName || 'Landlord', role: 'landlord' }
                : { id: conv.tenantId, name: conv.tenantName || 'Tenant', role: 'tenant' },
            room: roomSummary(room),
            lastMessage: conv.lastMessage
                ? { text: conv.lastMessage.text, senderId: conv.lastMessage.senderId, createdAt: iso(conv.lastMessage.createdAt) }
                : null,
            lastMessageAt: iso(conv.lastMessageAt),
            unread: (conv.unread && conv.unread[viewerId]) || 0,
        };
    }
}

module.exports = { ChatModel };
