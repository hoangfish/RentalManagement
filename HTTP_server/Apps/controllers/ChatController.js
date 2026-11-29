const asyncHandler = require('../middlewares/async');
const { AppError } = require('../common/errors');
const { RoomModel } = require('../models/RoomModel');
const { ChatModel } = require('../models/ChatModel');
const { ROOM_STATUS, MESSAGE_MAX_LENGTH } = require('../common/constant');
const { SAFE_ID } = require('../config/storage');
const { pushToSockets } = require('../common/socketNotify');

const CONV_ID = /^[A-Za-z0-9_-]{3,100}$/;

// Loads :id and makes sure the signed-in user is one of the two people in it.
const loadMine = async (req) => {
    const id = String(req.params.id || '');
    const conv = CONV_ID.test(id) ? await ChatModel.findById(id) : null;
    if (!conv || !conv.participants.includes(req.user.id)) throw new AppError(404, 'Conversation not found');
    return conv;
};

const present = async (conv, userId) => {
    const rooms = await ChatModel.rooms([conv.roomId]);
    return ChatModel.toPublic(conv, userId, rooms.get(conv.roomId));
};

// Chats that already have messages (newest first)
const listConversations = asyncHandler(async (req, res) => {
    const convs = await ChatModel.listFor(req.user.id);
    const rooms = await ChatModel.rooms(convs.map((c) => c.roomId));
    res.json({ success: true, data: { conversations: convs.map((c) => ChatModel.toPublic(c, req.user.id, rooms.get(c.roomId))) } });
});

// Tenant presses "Message" on a room: open (or create) the chat with that room's landlord.
const startConversation = asyncHandler(async (req, res) => {
    const roomId = String(req.body?.roomId ?? '');
    const room = SAFE_ID.test(roomId) ? await RoomModel.findById(roomId) : null;
    if (!room || room.status !== ROOM_STATUS.ACTIVE) throw new AppError(404, 'Room not found');
    if (room.ownerId === req.user.id) throw new AppError(400, 'You cannot message yourself');
    const conv = await ChatModel.ensure({ room, tenant: req.user });
    res.json({ success: true, data: { conversation: ChatModel.toPublic(conv, req.user.id, room) } });
});

const getConversation = asyncHandler(async (req, res) => {
    const conv = await loadMine(req);
    res.json({ success: true, data: { conversation: await present(conv, req.user.id) } });
});

const getMessages = asyncHandler(async (req, res) => {
    const conv = await loadMine(req);
    const before = req.query.before ? new Date(String(req.query.before)) : null;
    const result = await ChatModel.messages(conv.id, { before: before && !Number.isNaN(before.getTime()) ? before : null });
    res.json({ success: true, data: result });
});

const sendMessage = asyncHandler(async (req, res) => {
    const conv = await loadMine(req);
    const text = typeof req.body?.text === 'string' ? req.body.text.replace(/\r\n/g, '\n').trim() : '';
    if (!text) throw new AppError(400, 'Please type a message', { text: 'Please type a message' });
    if (text.length > MESSAGE_MAX_LENGTH) {
        const msg = `A message can have at most ${MESSAGE_MAX_LENGTH} characters`;
        throw new AppError(400, msg, { text: msg });
    }

    const { message, conversation, otherId } = await ChatModel.addMessage(conv, req.user.id, text);
    const rooms = await ChatModel.rooms([conv.roomId]);
    const room = rooms.get(conv.roomId);
    const forMe = ChatModel.toPublic(conversation, req.user.id, room);

    // Push to both people (the sender's other tabs/phones too). Not awaited: the reply must not wait for it.
    pushToSockets([
        { room: `user:${otherId}`, event: 'chat:message', payload: { conversation: ChatModel.toPublic(conversation, otherId, room), message } },
        { room: `user:${req.user.id}`, event: 'chat:message', payload: { conversation: forMe, message } },
    ]);

    res.status(201).json({ success: true, data: { message, conversation: forMe } });
});

const markRead = asyncHandler(async (req, res) => {
    const conv = await loadMine(req);
    await ChatModel.markRead(conv, req.user.id);
    res.json({ success: true });
});

module.exports = { listConversations, startConversation, getConversation, getMessages, sendMessage, markRead };
