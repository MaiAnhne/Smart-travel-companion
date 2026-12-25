import json
import os
from contextlib import contextmanager


def mysql_enabled() -> bool:
    return bool(os.getenv("MYSQL_HOST"))


@contextmanager
def mysql_cursor():
    import pymysql

    connection = pymysql.connect(
        host=os.environ["MYSQL_HOST"], port=int(os.getenv("MYSQL_PORT", "3306")),
        user=os.environ["MYSQL_USER"], password=os.environ["MYSQL_PASSWORD"],
        database=os.environ["MYSQL_DATABASE"], charset="utf8mb4", autocommit=True,
        connect_timeout=4, read_timeout=5, write_timeout=5,
        cursorclass=pymysql.cursors.DictCursor,
    )
    try:
        with connection.cursor() as cursor:
            yield cursor
    finally:
        connection.close()


def initialize_mysql(places):
    if not mysql_enabled():
        return
    with mysql_cursor() as cursor:
        cursor.execute("""CREATE TABLE IF NOT EXISTS destinations (
            id VARCHAR(48) PRIMARY KEY, position INT NOT NULL, document JSON NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4""")
        cursor.execute("""CREATE TABLE IF NOT EXISTS users (
            id BIGINT AUTO_INCREMENT PRIMARY KEY, full_name VARCHAR(100) NOT NULL,
            email VARCHAR(254) NOT NULL UNIQUE, password_hash VARCHAR(100) NOT NULL,
            is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at DATETIME NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs""")
        cursor.executemany(
            """INSERT INTO destinations (id, position, document) VALUES (%s, %s, %s) AS seed
            ON DUPLICATE KEY UPDATE position = seed.position, document = seed.document""",
            [(place["id"], index, json.dumps(place, ensure_ascii=False)) for index, place in enumerate(places)],
        )
