'use strict';

const { validateRegistrationInput } = require('../utils/validation');

function createRegistrationController(registrationService) {
  async function registerTeam(req, res, next) {
    try {
      const validation = validateRegistrationInput(req.body);

      if (!validation.valid) {
        return res.status(400).json({
          ok: false,
          message: validation.message,
          errors: validation.errors,
        });
      }

      const created = await registrationService.createRegistration(validation.data);
      console.info(`[Registration] Created ${created.registrationId}`);

      return res.status(201).json({
        ok: true,
        registrationId: created.registrationId,
        team: {
          teamName: created.teamName,
          member1Name: created.member1Name,
          member1Gender: created.member1Gender,
          member2Name: created.member2Name,
          member2Gender: created.member2Gender,
          phone: created.phone,
          college: created.college,
          fee: created.fee,
          totalFee: created.totalFee,
          date: created.date,
          time: created.time,
        },
      });
    } catch (err) {
      return next(err);
    }
  }

  return {
    registerTeam,
  };
}

module.exports = {
  createRegistrationController,
};
