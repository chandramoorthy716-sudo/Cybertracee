'use strict';

const express = require('express');

function createRegistrationRouter({ controller, registrationLimiter }) {
  const router = express.Router();

  router.post('/register', registrationLimiter, controller.registerTeam);

  return router;
}

module.exports = {
  createRegistrationRouter,
};
