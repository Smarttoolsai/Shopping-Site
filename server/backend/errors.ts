/**
 * SERVER-SIDE ONLY: Safe application errors that never leak stack traces,
 * credentials, or internal database details to HTTP callers.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly exposeMessage: boolean;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    exposeMessage = true
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.exposeMessage = exposeMessage;
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(400, 'VALIDATION_ERROR', message, true);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required.') {
    super(401, 'UNAUTHORIZED', message, true);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action.') {
    super(403, 'FORBIDDEN', message, true);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Requested resource was not found.') {
    super(404, 'NOT_FOUND', message, true);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'A conflicting record already exists.') {
    super(409, 'CONFLICT', message, true);
  }
}

export class FeatureDisabledError extends AppError {
  constructor(featureName: string) {
    super(
      503,
      'FEATURE_DISABLED',
      `Feature "${featureName}" is currently disabled pending deployment prerequisites.`,
      true
    );
  }
}

export class UnsupportedOperationError extends AppError {
  constructor(operation: string, reason?: string) {
    super(
      501,
      'UNSUPPORTED_OPERATION',
      reason ? `${operation}: ${reason}` : `Operation "${operation}" is not supported.`,
      true
    );
  }
}

export interface SafeErrorBody {
  error: {
    code: string;
    message: string;
    requestId?: string;
  };
}

export function toSafeErrorResponse(
  err: unknown,
  requestId?: string
): { statusCode: number; body: SafeErrorBody } {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      body: {
        error: {
          code: err.code,
          message: err.exposeMessage ? err.message : 'Request could not be processed.',
          ...(requestId ? { requestId } : {}),
        },
      },
    };
  }
  return {
    statusCode: 500,
    body: {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred. Please try again later.',
        ...(requestId ? { requestId } : {}),
      },
    },
  };
}
