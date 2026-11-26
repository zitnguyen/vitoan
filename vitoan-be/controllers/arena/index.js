const solo = require("./soloController");
const challenge = require("./challengeController");
const live = require("./liveController");
const service = require("../../services/arena/arenaService");

module.exports = { ...solo, ...challenge, ...live, ...service };
