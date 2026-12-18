import { HttpStatus } from '@nestjs/common';
import {
  mapRiotStatusToException,
  parseRetryAfterHeader,
  RiotApiException,
} from './riot.errors';

describe('riot.errors', () => {
  describe('parseRetryAfterHeader', () => {
    it('parses numeric seconds', () => {
      expect(parseRetryAfterHeader('5')).toBe(5);
    });

    it('falls back when missing', () => {
      expect(parseRetryAfterHeader(undefined, 3)).toBe(3);
    });

    it('parses HTTP-date into remaining seconds', () => {
      const future = new Date(Date.now() + 4500).toUTCString();
      const seconds = parseRetryAfterHeader(future);
      expect(seconds).toBeGreaterThanOrEqual(4);
      expect(seconds).toBeLessThanOrEqual(6);
    });

    it('caps large values', () => {
      expect(parseRetryAfterHeader('9999')).toBe(120);
    });
  });

  describe('mapRiotStatusToException', () => {
    it('maps 404', () => {
      const err = mapRiotStatusToException(404);
      expect(err).toBeInstanceOf(RiotApiException);
      expect(err.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(err.getResponse()).toMatchObject({
        error: 'riot_not_found',
        statusCode: 404,
      });
    });

    it('maps 401 and 403', () => {
      expect(mapRiotStatusToException(401).getStatus()).toBe(
        HttpStatus.UNAUTHORIZED,
      );
      expect(mapRiotStatusToException(403).getStatus()).toBe(
        HttpStatus.FORBIDDEN,
      );
    });

    it('maps 429 with retryAfterSeconds', () => {
      const err = mapRiotStatusToException(429, undefined, 7);
      expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect(err.getResponse()).toMatchObject({
        error: 'riot_rate_limited',
        retryAfterSeconds: 7,
      });
    });
  });
});
