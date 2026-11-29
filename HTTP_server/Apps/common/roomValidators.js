const { AMENITIES, PANORAMA_LABEL_MAX } = require('./constant');

const clean = (v) => String(v ?? '').trim().replace(/[ \t]+/g, ' ');

// "4.500.000", "4,500,000" and "4500000" all mean 4500000

function parsePanoramaPlan(raw) {
    if (raw === undefined || raw === '') return null;
    try {
        const list = JSON.parse(raw);
        if (!Array.isArray(list)) return undefined;
        const plan = [];
        for (const item of list) {
            if (!item || typeof item !== 'object' || typeof item.id !== 'string') return undefined;
            const label = clean(item.label ?? '');
            if (label.length > PANORAMA_LABEL_MAX) return { tooLong: true };
            plan.push({ id: item.id, label });
        }
        return plan;
    } catch { return undefined; }
}

module.exports = { validateRoomInput, parseOrder, parsePanoramaPlan, toInt, toNumber };
