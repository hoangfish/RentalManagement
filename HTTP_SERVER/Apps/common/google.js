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
    try {
        // 1) Was this token issued to OUR app? (stops tokens that other websites got from Google)
        info = await getJson(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`);
        if (info.aud !== clientId && info.azp !== clientId) throw new AppError(401, 'Google sign-in failed. Please try again');
        // 2) Who is it?
        profile = await getJson('https://openidconnect.googleapis.com/v1/userinfo', { Authorization: `Bearer ${accessToken}` });
    } catch (err) {
        if (err instanceof AppError) throw err;
        throw new AppError(502, 'Could not reach Google. Please try again');
    }

    const email = String(profile.email || '').trim().toLowerCase();
    if (!email || profile.email_verified !== true || !profile.sub) {
        throw new AppError(401, 'Your Google email is not verified');
    }
    const fallback = email.split('@')[0];
    return {
        sub: String(profile.sub),
        email,
        firstName: String(profile.given_name || fallback).trim().slice(0, 50) || 'User',
        lastName: String(profile.family_name || '').trim().slice(0, 50) || '.',
    };
}

module.exports = { verifyGoogleAccessToken, googleClientId };
