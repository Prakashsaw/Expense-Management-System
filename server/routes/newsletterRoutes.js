const express = require("express");
const { subscribeNewsletter } = require("../controllers/newsletterController");

const router = express.Router();

// Public visitor announcement subscription (validated + rate-limited + honeypot protected)
router.post("/subscribe", subscribeNewsletter);

module.exports = router;
