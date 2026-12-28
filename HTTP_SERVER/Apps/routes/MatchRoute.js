// FR-17 room matching and FR-18 roommate matching: rule-based scores, no external AI service.
const router = require('express').Router();
const asyncHandler = require('../middlewares/async');
const { protect } = require('../middlewares/auth');
const { restrictTo } = require('../middlewares/role');
const { getDb } = require('../config/db');
const { COLLECTIONS } = require('../common/constant');
const { AppError } = require('../common/errors');
const { RoomModel } = require('../models/RoomModel');

const rank = require('../common/llm');

const THRESHOLD = 50;
const plain = (v) => String(v ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const has = (text, part) => String(part).split(/[,;\/]/).map(plain).filter(Boolean).some((p) => ` ${plain(text)} `.includes(` ${p} `));
// Full marks inside the budget, part marks up to 20% above it.
const priceFit = (price, lo, hi) => (price < lo ? 0.7 : !hi || price <= hi ? 1 : Math.max(0, 1 - (price / hi - 1) * 5));
// checks: [weight, value 0..1, reason]
const total = (checks) => {
    const max = checks.reduce((s, c) => s + c[0], 0);
    return { score: max ? Math.round(checks.reduce((s, c) => s + c[0] * c[1], 0) / max * 100) : 0,
        reasons: checks.filter((c) => c[1] >= 0.5).map((c) => c[2]) };
};

router.get('/match/rooms', protect, restrictTo('tenant'), asyncHandler(async (req, res) => {
    const p = req.user.seeker || {};
    const lo = Number(p.budgetMin) || 0, hi = Number(p.budgetMax) || 0, area = Number(p.minArea) || 0, wanted = p.amenities || [];
    if (!lo && !hi && !area && !p.area && !wanted.length) throw new AppError(400, 'Fill in your budget, area or amenities in Preferences first');
    const list = (await RoomModel.listActive()).map((room) => {
        const checks = [];
        if (lo || hi) checks.push([40, priceFit(room.price, lo, hi), lo && room.price < lo ? 'Below your budget' : hi && room.price > hi ? 'Slightly over your budget' : 'Within your budget']);
        if (p.area) checks.push([25, has(room.address, p.area) ? 1 : 0, 'In your preferred area']);
        if (area) checks.push([15, room.area >= area ? 1 : 0, 'Large enough']);
        if (wanted.length) checks.push([20, wanted.filter((a) => (room.amenities || []).includes(a)).length / wanted.length, 'Has most amenities you need']);
        return { ...RoomModel.toPublic(room), ...total(checks) };
    }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, 30);
    const me = { budgetMin: p.budgetMin, budgetMax: p.budgetMax, area: p.area, minArea: p.minArea, amenities: wanted, major: p.major, sleep: p.sleep, noise: p.noise, pets: p.pets, smoking: p.smoking, wants: p.wants };
    const data = await rank('room', me, list, (r) => ({ title: r.title, address: r.address, price: r.price, area: r.area,
        amenities: r.amenities, description: r.description.slice(0, 500), houseRules: r.houseRules }));
    res.json({ success: true, data });
}));

const HABITS = { sleep: 'sleep schedule', cleanliness: 'cleanliness', smoking: 'smoking', pets: 'pets', guests: 'guests', noise: 'noise', study: 'study habits' };

router.get('/match/people', protect, restrictTo('tenant', 'student'), asyncHandler(async (req, res) => {
    const me = req.user.seeker || {};
    if (!Object.keys(HABITS).every((k) => me[k])) throw new AppError(400, 'Complete the lifestyle questions in Preferences to see matches');
    const snap = await getDb().collection(COLLECTIONS.USERS).where('seeker.visible', '==', true).limit(100).get();
    const list = snap.docs.filter((d) => d.id !== req.user.id && !d.data().suspended).map((d) => {
        const u = d.data();
        // Score only what the candidate chose to share, so hidden answers never leak.
        const info = Object.fromEntries(u.seeker.shared.map((k) => [k, u.seeker[k]]));
        const checks = Object.entries(HABITS).map(([k, label]) => [10, info[k] && info[k] === me[k] ? 1 : 0, `Same ${label}`]);
        if (me.area) checks.push([15, info.area && has(info.area, me.area) ? 1 : 0, 'Same preferred area']);
        if (me.budgetMax) checks.push([15, info.budgetMax && Number(info.budgetMax) >= Number(me.budgetMin || 0)
            && Number(info.budgetMin || 0) <= Number(me.budgetMax) ? 1 : 0, 'Budgets overlap']);
        return { id: d.id, name: `${u.firstName} ${u.lastName}`, info, ...total(checks) };
    }).sort((a, b) => b.score - a.score);
    const { visible, shared, ...mine } = me;
    const data = (await rank('roommate', mine, list, (x) => x.info)).filter((x) => x.score >= THRESHOLD);
    res.json({ success: true, data });
}));

module.exports = router;
