const { AMENITIES, PANORAMA_LABEL_MAX } = require('./constant');

const clean = (v) => String(v ?? '').trim().replace(/[ \t]+/g, ' ');

// "4.500.000", "4,500,000" and "4500000" all mean 4500000
const toInt = (v) => {
    const s = String(v ?? '').replace(/[.,\s]/g, '');
    return /^\d+$/.test(s) ? Number(s) : NaN;
};

const toNumber = (v) => {
    const s = String(v ?? '').trim().replace(',', '.');
    return s !== '' && /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
};

function parseAmenities(raw, errors) {
    if (raw === undefined || raw === '') return [];
    let list = raw;
    if (typeof raw === 'string') {


// photoOrder = JSON array of existing photo ids and "new" placeholders. null = not sent.
function parseOrder(raw) {
    if (raw === undefined || raw === '') return null;
    try {
        const list = JSON.parse(raw);
        return Array.isArray(list) && list.every((x) => typeof x === 'string') ? list : undefined;
    } catch { return undefined; }
}

// panoramaPlan = JSON array describing the final list of 360° photos, in order:
//   [{ "id": "<existing id>" | "new", "label": "Living room" }, ...]
// The n-th "new" is the n-th uploaded file in the `panoramas` field.
// Returns null when not sent (= keep what is there), undefined when malformed, else [{ id, label }].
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
