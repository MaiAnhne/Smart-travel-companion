import json
import logging
import os
from functools import lru_cache

logger = logging.getLogger(__name__)


@lru_cache(maxsize=1)
def _redis(url):
    from redis import Redis

    return Redis.from_url(url, decode_responses=True, socket_connect_timeout=1, socket_timeout=1)


def cached_search(key, load):
    url = os.getenv("REDIS_URL")
    if not url:
        return load()

    from redis.exceptions import RedisError

    client = _redis(url)
    try:
        hit = client.get(key)
        if hit is not None:
            return json.loads(hit)
    except (RedisError, ValueError):
        logger.warning("Destination cache unavailable", exc_info=False)
        return load()

    result = load()
    try:
        client.setex(key, 300, json.dumps(result, ensure_ascii=False))
    except RedisError:
        logger.warning("Could not update destination cache", exc_info=False)
    return result
