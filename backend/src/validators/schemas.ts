import { body } from 'express-validator';

export const registerValidator = [
  body('username')
    .trim()
    .isLength({ min: 3 })
    .withMessage('Username must be at least 3 characters long'),
  body('email')
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address'),
  body('password')
    .trim()
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),
];

export const loginValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required')
    .custom((val) => {
      if (val.includes('@')) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(val)) {
          throw new Error('Please enter a valid email address (e.g. name@example.com)');
        }
      }
      return true;
    }),
  body('password')
    .trim()
    .notEmpty()
    .withMessage('Password is required'),
];

export const sendOtpValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Please provide your registered email address or username'),
];

export const verifyOtpValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required'),
  body('otp')
    .trim()
    .isLength({ min: 6, max: 6 })
    .withMessage('Please enter a valid 6-digit verification code'),
];

export const resetPasswordValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required'),
  body('newPassword')
    .trim()
    .isLength({ min: 6 })
    .withMessage('New password must be at least 6 characters long'),
];

export const forgotPasswordValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Please provide your registered email address or username'),
  body('newPassword')
    .optional()
    .trim()
    .isLength({ min: 6 })
    .withMessage('New password must be at least 6 characters long'),
];

export const saveMatchValidator = [
  body('matchInfo.venueName')
    .optional({ checkFalsy: true })
    .trim(),
  body('matchInfo.date')
    .optional({ checkFalsy: true })
    .trim(),
  body('matchInfo.overs')
    .optional({ checkFalsy: true }),
  body('matchInfo.teamName')
    .optional({ checkFalsy: true })
    .trim(),
  body('matchInfo.opponentTeam')
    .optional({ checkFalsy: true })
    .trim(),
  body('myTeamBatting')
    .optional()
    .isArray()
    .withMessage('Batting scorecard must be an array'),
  body('myTeamBowling')
    .optional()
    .isArray()
    .withMessage('Bowling scorecard must be an array'),
  body('innings')
    .optional()
    .isArray()
    .withMessage('Innings scorecard must be an array'),
  body('teamABatting')
    .optional()
    .isArray()
    .withMessage('Team A batting must be an array'),
  body('teamBBatting')
    .optional()
    .isArray()
    .withMessage('Team B batting must be an array'),
];

export const createTournamentValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Tournament name is required'),
  body('startDate')
    .trim()
    .isISO8601()
    .withMessage('Please provide a valid ISO8601 start date'),
  body('endDate')
    .trim()
    .isISO8601()
    .withMessage('Please provide a valid ISO8601 end date'),
];

export const createTeamValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Team name is required'),
];

export const analystAskValidator = [
  body('question')
    .trim()
    .isLength({ min: 2, max: 600 })
    .withMessage('Please enter a cricket analytics question between 2 and 600 characters'),
  body('history')
    .optional()
    .isArray()
    .withMessage('Conversation history must be an array'),
];

export const matchPredictValidator = [
  body('teamAId')
    .trim()
    .isMongoId()
    .withMessage('Valid teamAId is required'),
  body('teamBId')
    .trim()
    .isMongoId()
    .withMessage('Valid teamBId is required'),
  body('overs')
    .optional()
    .isNumeric()
    .withMessage('Overs must be a number'),
];

export const fantasyBuildValidator = [
  body('budget')
    .optional()
    .isFloat({ min: 80, max: 150 })
    .withMessage('Fantasy budget must be between 80 and 150 credits'),
  body('teamIds')
    .optional()
    .isArray()
    .withMessage('teamIds must be an array'),
];

export const fantasyCompareValidator = [
  body('playerIds')
    .isArray({ min: 1, max: 11 })
    .withMessage('Select between 1 and 11 players to compare'),
];

export const simulatorRunValidator = [
  body('primary.preset')
    .isIn(['chase', 'batter_balls', 'bowler_over', 'collapse'])
    .withMessage('Invalid simulation preset'),
  body('primary.oversRemaining')
    .optional()
    .isFloat({ min: 0.1, max: 50 })
    .withMessage('oversRemaining must be between 0.1 and 50'),
  body('primary.ballsToFace')
    .optional()
    .isInt({ min: 1, max: 180 })
    .withMessage('ballsToFace must be between 1 and 180'),
];
