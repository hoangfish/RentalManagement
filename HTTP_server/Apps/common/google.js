// Verifies a Google OAuth access token (from "Sign in with Google" in the browser).
// No extra npm package needed: we ask Google itself whether the token is real and was issued to OUR app.
const { AppError } = require('./errors');

const googleClientId = () => String(process.env.GOOGLE_CLIENT_ID || '').trim();

const getJson = async (url, headers) => {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new AppError(401, 'Google sign-in failed. Please try again');
    return res.json();
};

async function verifyGoogleAccessToken(accessToken) {
    const clientId = googleClientId();
    if (!clientId) throw new AppError(503, 'Google sign-in is not set up on the server (GOOGLE_CLIENT_ID)');
    if (typeof accessToken !== 'string' || accessToken.length < 20 || accessToken.length > 4096) {
        throw new AppError(400, 'Missing Google token');
    }

    let info, profile;


module.exports = { verifyGoogleAccessToken, googleClientId };
