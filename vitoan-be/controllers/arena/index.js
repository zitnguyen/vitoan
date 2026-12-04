// Gom các controller đấu trường cho routes/arenaRoutes.js.
module.exports = {
  ...require("./soloController"),
  ...require("./challengeController"),
  ...require("./liveController"),
};
