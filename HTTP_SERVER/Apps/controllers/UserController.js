const bcrypt = require('bcryptjs');
const asyncHandler = require('../middlewares/async');
const { signToken } = require('../middlewares/auth');
const { UserModel } = require('../models/UserModel');
const { BCRYPT_ROUNDS, ROLES } = require('../common/constant');
const { validateRegister, validateLogin, firstError, checkPassword, cleanName, normalizePhone, PHONE_RE } = require('../common/validators');
const { verifyGoogleAccessToken, googleClientId } = require('../common/google');
const { AppError } = require('../common/errors');

// Compared against when the account does not exist so that
// "unknown account" and "wrong password" take the same amount of time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

const roleLabel = (role) => ({ landlord: 'Rent out a room', student: 'Share my room' }[role] || 'Rent a room');

const sendSession = (res, status, message, user) =>
    res.status(status).json({
        success: true,
        message,
        data: { user: UserModel.toPublic(user), token: signToken(user) },
    });

const registerUser = asyncHandler(async (req, res) => {
    const { errors, value } = validateRegister(req.body);
    if (Object.keys(errors).length) {
        return res.status(400).json({ success: false, message: firstError(errors), errors });
    }

    const passwordHash = await bcrypt.hash(value.password, BCRYPT_ROUNDS);
    const user = await UserModel.create({
        firstName: value.firstName,
        lastName: value.lastName,
        email: value.email,
        phone: value.phone,
        role: value.role,
        passwordHash,
    });

    sendSession(res, 201, 'Registration successful', user);
});

const loginUser = asyncHandler(async (req, res) => {
    const { errors, value } = validateLogin(req.body);
    if (Object.keys(errors).length) {
        return res.status(400).json({ success: false, message: firstError(errors), errors });
    }

    const user = await UserModel.findByIdentifier(value.identifier, value.isEmail);
    // Google-only accounts have no password hash: compare against the dummy so timing stays the same.
    const isMatch = await bcrypt.compare(value.password, (user && user.passwordHash) || DUMMY_HASH) && Boolean(user && user.passwordHash);
    if (!user || !isMatch) {
        return res.status(401).json({ success: false, message: 'Incorrect email/phone number or password' });
    }

    // Only reveal the account's role once the password is proven correct.
    if (user.suspended) throw new AppError(403, 'This account is suspended');
    if (user.role !== 'admin' && user.role !== value.role) {
        return res.status(403).json({
            success: false,
            message: `This account is registered to "${roleLabel(user.role)}". Please select that option to sign in`,
        });
    }

    sendSession(res, 200, 'Login successful', user);
});

// Sessions are stateless JWTs, so the client simply discards its token.
const logoutUser = asyncHandler(async (req, res) => {
    res.status(200).json({ success: true, message: 'Logout successful' });
});

const getMe = asyncHandler(async (req, res) => {
    res.status(200).json({ success: true, data: { user: UserModel.toPublic(req.user) } });
});

// Public client settings (so the Google client id only has to be configured in one place).
const getConfig = asyncHandler(async (req, res) => {
    res.json({ success: true, data: { googleClientId: googleClientId() } });
});

// "Sign in with Google": the browser sends the access token Google gave it, we verify it with Google,
// then sign the person in (or create the account the first time).
const googleLogin = asyncHandler(async (req, res) => {
    const role = String(req.body?.role ?? '');
    if (!Object.values(ROLES).includes(role)) {
        return res.status(400).json({ success: false, message: 'Please choose what you want to do', errors: { role: 'Please choose what you want to do' } });
    }
    const profile = await verifyGoogleAccessToken(req.body?.accessToken);

    let user = await UserModel.findByIdentifier(profile.email, true);
    if (user) {
        if (user.suspended) throw new AppError(403, 'This account is suspended');
        if (user.role !== 'admin' && user.role !== role) {
            throw new AppError(403, `This account is registered to "${roleLabel(user.role)}". Please select that option to sign in`);
        }
        if (user.googleId && user.googleId !== profile.sub) {
            throw new AppError(409, 'This email is linked to a different Google account');
        }
        if (!user.googleId) {
            await UserModel.linkGoogle(user.id, profile.sub);
            user.googleId = profile.sub;
        }
        return sendSession(res, 200, 'Login successful', user);
    }

    user = await UserModel.create({
        firstName: profile.firstName, lastName: profile.lastName, email: profile.email,
        phone: '', passwordHash: null, role,
    }, { googleId: profile.sub });
    sendSession(res, 201, 'Registration successful', user);
});

const updateProfile = asyncHandler(async (req, res) => {
    const firstName = cleanName(req.body?.firstName);
    const lastName = cleanName(req.body?.lastName);
    const phone = normalizePhone(req.body?.phone);
    if (!firstName || !lastName || firstName.length > 50 || lastName.length > 50) throw new AppError(400, 'Please enter your first and last name (50 characters at most)');
    // Google accounts may stay without a phone number
    if (phone ? !PHONE_RE.test(phone) : req.user.phone) throw new AppError(400, 'Phone number must be 10-11 digits');
    const user = await UserModel.updateProfile(req.user, { firstName, lastName, phone });
    res.json({ success: true, message: 'Profile saved', data: { user: UserModel.toPublic(user) } });
});

const changePassword = asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (req.user.passwordHash && !(await bcrypt.compare(String(currentPassword ?? ''), req.user.passwordHash))) {
        throw new AppError(400, 'Current password is incorrect');
    }
    const errors = {};
    checkPassword(newPassword, errors);
    if (errors.password) throw new AppError(400, errors.password);
    await UserModel.setPassword(req.user.id, await bcrypt.hash(newPassword, BCRYPT_ROUNDS));
    res.json({ success: true, message: 'Password changed' });
});

module.exports = { updateProfile, changePassword, registerUser, loginUser, logoutUser, getMe, getConfig, googleLogin };
