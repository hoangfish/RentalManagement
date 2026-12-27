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
        try { list = JSON.parse(raw); } catch { errors.amenities = 'Amenities are invalid'; return []; }
    }
    if (!Array.isArray(list) || list.some((x) => typeof x !== 'string' || !AMENITIES.includes(x))) {
        errors.amenities = 'Amenities are invalid';
        return [];
    }
    return [...new Set(list)];
}


        return plan;
    } catch { return undefined; }
}

module.exports = { validateRoomInput, parseOrder, parsePanoramaPlan, toInt, toNumber };
