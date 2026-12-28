// Reports (FR-08) and the admin pages (FR-29, FR-30)
const notify = require('../common/notify');
const router = require('express').Router();
const asyncHandler = require('../middlewares/async');
const { protect } = require('../middlewares/auth');
const { restrictTo } = require('../middlewares/role');
const { getDb } = require('../config/db');
const { COLLECTIONS } = require('../common/constant');
const { AppError } = require('../common/errors');
const { SAFE_ID } = require('../config/storage');

const col = (name) => getDb().collection(name);
const find = async (name, id) => {
    const doc = SAFE_ID.test(String(id)) ? await col(name).doc(String(id)).get() : null;
    if (!doc?.exists) throw new AppError(404, 'Not found');
    return { id: doc.id, ...doc.data() };
};
const REASONS = ['Scam', 'Wrong information', 'Inappropriate content', 'Other'];
const admin = [protect, restrictTo('admin')];

// type 'listing': targetId = room id. type 'chat': targetId = "<roomId>_<tenantId>", reports the other person.
router.post('/reports', protect, asyncHandler(async (req, res) => {
    const { type, targetId, reason } = req.body || {};
    const description = String(req.body?.description ?? '').trim().slice(0, 1000);
    if (!['listing', 'chat'].includes(type) || !REASONS.includes(reason)) throw new AppError(400, 'Please choose a reason');
    const [roomId, tenantId] = String(targetId).split('_');
    const room = await find(COLLECTIONS.ROOMS, roomId);
    let userId = room.ownerId;
    if (type === 'chat') {
        if (![tenantId, room.ownerId].includes(req.user.id)) throw new AppError(404, 'Not found');
        if (req.user.id === room.ownerId) userId = tenantId;
    }
    if (userId === req.user.id) throw new AppError(400, 'You cannot report your own content');
    const user = await find(COLLECTIONS.USERS, userId);
    const ref = col('reports').doc(`${req.user.id}_${type}_${type === 'chat' ? userId : roomId}`);
    if ((await ref.get()).exists) throw new AppError(409, 'You have already reported this');
    await ref.create({
        type, reason, description, status: 'open', createdAt: new Date(),
        reporter: req.user.email, userId, userEmail: user.email, roomId, roomTitle: room.title,
    });
    res.status(201).json({ success: true, message: 'Report sent. An admin will review it' });
}));

router.get('/admin/reports', admin, asyncHandler(async (req, res) => {
    const snap = await col('reports').where('status', '==', 'open').limit(200).get();
    res.json({ success: true, data: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
}));

router.get('/admin/users', admin, asyncHandler(async (req, res) => {
    const snap = await col(COLLECTIONS.USERS).limit(500).get();
    res.json({ success: true, data: snap.docs.map((d) => {
        const u = d.data();
        return { id: d.id, name: `${u.firstName} ${u.lastName}`, email: u.email, role: u.role, suspended: Boolean(u.suspended), suspendReason: u.suspendReason || '' };
    }) });
}));

async function setSuspended(userId, suspended, reason) {
    const user = await find(COLLECTIONS.USERS, userId);
    if (user.role === 'admin') throw new AppError(403, 'Admin accounts cannot be changed');
    await col(COLLECTIONS.USERS).doc(user.id).update({ suspended, suspendReason: suspended ? reason : '' });
    if (!suspended) return;
    const rooms = await col(COLLECTIONS.ROOMS).where('ownerId', '==', user.id).get();
    await Promise.all(rooms.docs.filter((d) => d.data().status === 'active').map((d) => d.ref.update({ status: 'hidden' })));
}

const needReason = (req) => {
    const reason = String(req.body?.reason ?? '').trim().slice(0, 300);
    if (!reason) throw new AppError(400, 'Please give a reason');
    return reason;
};

// Deleting keeps nothing that lets the person sign in; their listings are taken offline.
async function removeUser(userId) {
    const user = await find(COLLECTIONS.USERS, userId);
    if (user.role === 'admin') throw new AppError(403, 'Admin accounts cannot be changed');
    const rooms = await col(COLLECTIONS.ROOMS).where('ownerId', '==', user.id).get();
    await Promise.all(rooms.docs.map((d) => d.ref.update({ status: 'hidden', blocked: true })));
    await col(COLLECTIONS.USER_INDEX).doc(`email_${encodeURIComponent(user.email)}`).delete();
    if (user.phone) await col(COLLECTIONS.USER_INDEX).doc(`phone_${user.phone}`).delete();
    await col(COLLECTIONS.USERS).doc(user.id).delete();
}

router.post('/admin/users/:id', admin, asyncHandler(async (req, res) => {
    if (req.body?.remove === true) {
        needReason(req);
        await removeUser(req.params.id);
        return res.json({ success: true, message: 'Account deleted' });
    }
    const suspend = req.body?.suspended === true;
    await setSuspended(req.params.id, suspend, suspend ? needReason(req) : '');
    res.json({ success: true, message: suspend ? 'User suspended' : 'User reactivated' });
}));

router.post('/admin/reports/:id', admin, asyncHandler(async (req, res) => {
    const doc = await col('reports').doc(req.params.id).get();
    if (!doc.exists) throw new AppError(404, 'Report not found');
    const { action } = req.body || {};
    if (!['dismiss', 'changes', 'block', 'suspend'].includes(action)) throw new AppError(400, 'Invalid action');
    if (action === 'block') await col(COLLECTIONS.ROOMS).doc(doc.data().roomId).update({ status: 'hidden', blocked: true });
    if (action === 'suspend') await setSuspended(doc.data().userId, true, needReason(req));
    const report = doc.data();
    const note = action === 'changes' ? needReason(req) : '';
    const outcome = { dismiss: 'no action was needed', changes: 'the owner was asked to make changes', block: 'the listing was blocked', suspend: 'the account was suspended' }[action];
    const reporter = await col(COLLECTIONS.USERS).where('email', '==', report.reporter).limit(1).get();
    if (!reporter.empty) await notify(reporter.docs[0].id, `Your report about "${report.roomTitle}" was reviewed: ${outcome}`);
    if (action !== 'dismiss') await notify(report.userId, action === 'changes' ? `Please update "${report.roomTitle}": ${note}` : `After a report about "${report.roomTitle}", ${outcome}`);
    await doc.ref.update({ status: 'closed', action, closedAt: new Date() });
    res.json({ success: true, message: 'Report closed' });
}));

module.exports = router;
