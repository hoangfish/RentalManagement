const jwt = require('jsonwebtoken');
const asyncHandler = require('./async');
const { AppError } = require('../common/errors');
const { UserModel } = require('../models/UserModel');

const getSecret = () => {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 16) {
        throw new Error('JWT_SECRET is missing or too short. Set it in HTTP_SERVER/.env');
    }
    return secret;
};

const signToken = (user) =>
    jwt.sign({ sub: user.id, role: user.role }, getSecret(), {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    });



module.exports = { signToken, protect, getSecret };
