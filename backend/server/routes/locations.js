const express = require('express');
const { counties } = require('../services/locations');

const router = express.Router();

router.get('/', (_req, res) => {
  res.json({ data: counties });
});

module.exports = router;
