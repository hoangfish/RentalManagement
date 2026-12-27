const asyncHandler = require('./async');
const { AppError } = require('../common/errors');
const { RoomModel } = require('../models/RoomModel');
const { SAFE_ID } = require('../config/storage');

// Use after `protect`


module.exports = { restrictTo, assignRoomId, loadOwnedRoom };
