// FR-10/11 seeker profile + preferences, FR-16 favorites, FR-19 roommate requests, notifications
const router = require('express').Router();
const asyncHandler = require('../middlewares/async');
const { protect } = require('../middlewares/auth');
const { restrictTo } = require('../middlewares/role');
const { getDb } = require('../config/db');
const { COLLECTIONS, ROOM_STATUS } = require('../common/constant');
const { AppError } = require('../common/errors');
const { SAFE_ID } = require('../config/storage');
const { RoomModel } = require('../models/RoomModel');
const notify = require('../common/notify');

const users = () => getDb().collection(COLLECTIONS.USERS);
const requests = () => getDb().collection('roommateRequests');
const seeker = [protect, restrictTo('tenant', 'student')];
const FIELDS = ['age', 'gender', 'major', 'budgetMin', 'budgetMax', 'area', 'maxDistance', 'moveIn', 'roomType', 'minArea', 'amenities',
    'sleep', 'cleanliness', 'smoking', 'pets', 'guests', 'noise', 'study', 'wants'];
const WEEK = 7 * 24 * 3600 * 1000;
const fullName = (u) => `${u.firstName} ${u.lastName}`;

router.get('/seeker', seeker, (req, res) => res.json({ success: true, data: req.user.seeker || {} }));

router.put('/seeker', seeker, asyncHandler(async (req, res) => {
    const body = req.body || {};
    const data = { visible: body.visible === true, shared: (Array.isArray(body.shared) ? body.shared : []).filter((k) => FIELDS.includes(k)) };
    for (const key of FIELDS) {
        data[key] = key === 'amenities' ? (Array.isArray(body[key]) ? body[key] : []).slice(0, 20).map(String) : String(body[key] ?? '').trim().slice(0, 300);
    }
    if (data.age && !(data.age >= 16 && data.age <= 100)) throw new AppError(400, 'Age must be between 16 and 100');
    if (data.budgetMin && data.budgetMax && Number(data.budgetMin) > Number(data.budgetMax)) throw new AppError(400, 'Minimum budget is above the maximum');
    await users().doc(req.user.id).update({ seeker: data });
    res.json({ success: true, message: 'Saved' });
}));

router.get('/favorites', protect, restrictTo('tenant'), asyncHandler(async (req, res) => {
    const rooms = await Promise.all((req.user.favorites || []).map((id) => RoomModel.findById(id)));
    res.json({ success: true, data: rooms.filter((r) => r && r.status === ROOM_STATUS.ACTIVE).map((r) => RoomModel.toPublic(r)) });
}));

router.post('/favorites/:id', protect, restrictTo('tenant'), asyncHandler(async (req, res) => {
    const { id } = req.params;
    const list = req.user.favorites || [];
    const saved = !list.includes(id);
    if (saved && (!SAFE_ID.test(id) || !(await RoomModel.findById(id)))) throw new AppError(404, 'Room not found');
    await users().doc(req.user.id).update({ favorites: saved ? [...list, id].slice(-200) : list.filter((x) => x !== id) });
    res.json({ success: true, message: saved ? 'Saved to favorites' : 'Removed from favorites', data: { saved } });
}));

// Only people who switched "let others find me" on, and only the fields they chose to share.
router.get('/people', seeker, asyncHandler(async (req, res) => {
    const snap = await users().where('seeker.visible', '==', true).limit(100).get();
    res.json({ success: true, data: snap.docs.filter((d) => d.id !== req.user.id && !d.data().suspended).map((d) => {
        const u = d.data();
        return { id: d.id, name: fullName(u), info: Object.fromEntries(u.seeker.shared.map((k) => [k, u.seeker[k]])) };
    }) });
}));

const statusOf = (r) => (r.status === 'pending' && Date.now() - r.createdAt.toDate().getTime() > WEEK ? 'expired' : r.status);

router.get('/requests', seeker, asyncHandler(async (req, res) => {
    const snaps = await Promise.all(['from', 'to'].map((side) => requests().where(side, '==', req.user.id).get()));
    res.json({ success: true, data: snaps.flatMap((s) => s.docs).map((d) => {
        const r = d.data();
        const mine = r.from === req.user.id;
        return {
            id: d.id, mine, name: mine ? r.toName : r.fromName, message: r.message, status: statusOf(r),
            messages: (r.messages || []).map((m) => ({ mine: m.by === req.user.id, text: m.text })),
        };
    }) });
}));

router.post('/requests', seeker, asyncHandler(async (req, res) => {
    const to = String(req.body?.to ?? '');
    const target = SAFE_ID.test(to) && to !== req.user.id ? (await users().doc(to).get()).data() : null;
    if (!target?.seeker?.visible || target.suspended) throw new AppError(404, 'This person is not available');
    const ref = requests().doc(`${req.user.id}_${to}`);
    for (const doc of await Promise.all([ref.get(), requests().doc(`${to}_${req.user.id}`).get()])) {
        if (doc.exists && ['pending', 'accepted'].includes(statusOf(doc.data()))) throw new AppError(409, 'There is already a request between you two');
    }
    await ref.set({ from: req.user.id, to, fromName: fullName(req.user), toName: fullName(target),
        message: String(req.body.message ?? '').trim().slice(0, 500), status: 'pending', createdAt: new Date(), messages: [] });
    await notify(to, `${fullName(req.user)} sent you a roommate request`);
    res.status(201).json({ success: true, message: 'Request sent' });
}));

const loadRequest = async (req) => {
    const doc = SAFE_ID.test(req.params.id) ? await requests().doc(req.params.id).get() : null;
    const r = doc?.data();
    if (!r || ![r.from, r.to].includes(req.user.id)) throw new AppError(404, 'Request not found');
    return { ref: doc.ref, r };
};

router.post('/requests/:id', seeker, asyncHandler(async (req, res) => {
    const { ref, r } = await loadRequest(req);
    const next = { accept: 'accepted', decline: 'declined', cancel: 'cancelled' }[req.body?.action];
    const allowed = req.body?.action === 'cancel' ? r.from : r.to;
    if (!next || allowed !== req.user.id || statusOf(r) !== 'pending') throw new AppError(400, 'This request can no longer be changed');
    await ref.update({ status: next });
    if (next !== 'cancelled') await notify(r.from, `${r.toName} ${next} your roommate request`);
    res.json({ success: true, message: `Request ${next}` });
}));

router.post('/requests/:id/messages', seeker, asyncHandler(async (req, res) => {
    const { ref, r } = await loadRequest(req);
    const text = String(req.body?.text ?? '').trim().slice(0, 1000);
    if (r.status !== 'accepted' || !text) throw new AppError(400, 'Message not sent');
    await getDb().runTransaction(async (tx) => {
        const messages = (await tx.get(ref)).data().messages || [];
        tx.update(ref, { messages: [...messages, { by: req.user.id, text }].slice(-200) });
    });
    res.json({ success: true });
}));

router.get('/notifications', protect, asyncHandler(async (req, res) => {
    const snap = await getDb().collection('notifications').where('userId', '==', req.user.id).limit(200).get();
    const list = snap.docs.map((d) => ({ text: d.data().text, read: d.data().read, at: d.data().createdAt.toDate() })).sort((a, b) => b.at - a.at);
    res.json({ success: true, data: list });
}));

router.post('/notifications/read', protect, asyncHandler(async (req, res) => {
    const snap = await getDb().collection('notifications').where('userId', '==', req.user.id).limit(200).get();
    await Promise.all(snap.docs.filter((d) => !d.data().read).map((d) => d.ref.update({ read: true })));
    res.json({ success: true });
}));

module.exports = router;
