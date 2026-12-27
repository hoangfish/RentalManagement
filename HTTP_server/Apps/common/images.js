const fs = require('fs');
const path = require('path');
const { AppError } = require('./errors');
const {
    MAX_PHOTO_BYTES, PANORAMA_MIN_WIDTH, PANORAMA_MAX_WIDTH, PANORAMA_RATIO_TOLERANCE,
} = require('./constant');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Never trust the browser's mimetype: check the real file signature.
// Returns 'jpeg' | 'png' | 'webp' | null
function sniffType(buf) {
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
    if (buf.subarray(0, 8).equals(PNG_SIGNATURE)) return 'png';
    if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
    return null;
}

// Reads { width, height } from the file header without decoding the picture (no image library needed).
// Returns null when the header cannot be understood.


async function looksLikeImage(file) {
    const handle = await fs.promises.open(file.path, 'r');
    try {
        const buf = Buffer.alloc(12);
        await handle.read(buf, 0, 12, 0);
        return sniffType(buf) !== null;
    } finally {
        await handle.close();
    }
}

// Normal room photos: real image files, each under MAX_PHOTO_BYTES.
async function verifyImages(files) {
    for (const f of files) {
        if (!(await looksLikeImage(f))) {
            throw new AppError(400, 'One of the uploaded files is not a valid JPG, PNG or WebP image', {
                photos: 'One of the uploaded files is not a valid JPG, PNG or WebP image',
            });
        }
        if (f.size > MAX_PHOTO_BYTES) {
            throw new AppError(400, 'Each photo must be under 10 MB', { photos: 'Each photo must be under 10 MB' });
        }
    }
}

// 360° photos: real image files AND the right shape (2:1) and size, otherwise the viewer would show a stretched room.
async function verifyPanoramas(files) {
    for (const f of files) {
        const fail = (message) => new AppError(400, message, { panoramas: message });
        if (!(await looksLikeImage(f))) throw fail('The 360° photo is not a valid JPG, PNG or WebP image');
        const size = await readImageSize(f.path);
        if (!size || !size.width || !size.height) throw fail('We could not read the size of the 360° photo');

        const { width, height } = size;
        if (Math.abs(width / height - 2) > 2 * PANORAMA_RATIO_TOLERANCE) {
            throw fail(`A 360° photo must be twice as wide as it is tall (2:1). This one is ${width}×${height}`);
        }
        if (width < PANORAMA_MIN_WIDTH) {
            throw fail(`The 360° photo is too small (${width}×${height}). Use at least ${PANORAMA_MIN_WIDTH}×${PANORAMA_MIN_WIDTH / 2} px`);
        }
        if (width > PANORAMA_MAX_WIDTH) {
            throw fail(`The 360° photo is too large (${width}×${height}). Use at most ${PANORAMA_MAX_WIDTH}×${PANORAMA_MAX_WIDTH / 2} px`);
        }
    }
}

async function removeFiles(paths) {
    await Promise.all(paths.map((p) => fs.promises.unlink(p).catch(() => {})));
    // drop the room folder if it ended up empty
    const dirs = new Set(paths.map((p) => path.dirname(p)));
    await Promise.all([...dirs].map((d) => fs.promises.rmdir(d).catch(() => {})));
}

module.exports = { readImageSize, verifyImages, verifyPanoramas, removeFiles };
