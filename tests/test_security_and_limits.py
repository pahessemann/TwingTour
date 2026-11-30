import unittest

from backend.models.errors import ApiError
from backend.services import auth_service
from backend.services.rate_limit import RateLimiter


class SecurityTests(unittest.TestCase):
    def test_token_signed_with_public_default_secret_is_rejected(self):
        original = auth_service.TOKEN_SECRET
        try:
            auth_service.TOKEN_SECRET = "eurotwingo-dev-secret-change-me"
            forged = auth_service.create_token({"id": 1, "email": "pirate@example.fr", "display_name": "pirate"})
        finally:
            auth_service.TOKEN_SECRET = original
        with self.assertRaises(ApiError):
            auth_service.decode_token(forged)


class RateLimiterTests(unittest.TestCase):
    def test_blocks_after_limit_within_window(self):
        limiter = RateLimiter(limit=2, window_seconds=60)
        self.assertTrue(limiter.allow("ip"))
        self.assertTrue(limiter.allow("ip"))
        self.assertFalse(limiter.allow("ip"))

    def test_keys_are_counted_separately(self):
        limiter = RateLimiter(limit=1, window_seconds=60)
        self.assertTrue(limiter.allow("a"))
        self.assertTrue(limiter.allow("b"))