import os
import time
import uuid
from contextlib import contextmanager

from redis import Redis

# Expiring leases also release slots when a worker exits during an API call.
ACQUIRE = """
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
if redis.call('ZCARD', KEYS[1]) < tonumber(ARGV[2]) then
  redis.call('ZADD', KEYS[1], ARGV[3], ARGV[4])
  redis.call('EXPIRE', KEYS[1], 310)
  return 1
end
return 0
"""


@contextmanager
def model_slot():
    broker = Redis.from_url(os.environ["REDIS_URL"], socket_timeout=5)
    token = str(uuid.uuid4())
    key = "talentlens:gemini:slots"
    cap = max(1, int(os.getenv("GEMINI_MAX_CONCURRENCY", "4")))
    end = time.monotonic() + 90
    try:
        while time.monotonic() < end:
            now = time.time()
            if broker.eval(ACQUIRE, 1, key, now, cap, now + 300, token):
                try:
                    yield
                finally:
                    broker.zrem(key, token)
                return
            time.sleep(0.25)
        raise TimeoutError("Model capacity is busy")
    finally:
        broker.close()
