'use strict';

class AppError extends Error {
  constructor(statusCode, message, errors = undefined) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
  }
}

class ConflictError extends AppError {
  constructor(message = 'Conflict.') {
    super(409, message);
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized. Please log in again.') {
    super(401, message);
  }
}

module.exports = {
  AppError,
  ConflictError,
  UnauthorizedError,
};
