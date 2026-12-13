import sqlite3
import json
import sys

path = sys.argv[1] if len(sys.argv) > 1 else "data/nyumbaconnect.db"
connection = sqlite3.connect(path)
connection.row_factory = sqlite3.Row

tables = [
    row[0] for row in connection.execute(
        "SELECT name FROM sqlite_master WHERE type='table' "
        "AND name NOT LIKE 'sqlite_%' ORDER BY name"
    )
]
counts = {}
data = {}
for table in tables:
    escaped = table.replace('"', '""')
    count = connection.execute(
        'SELECT COUNT(*) FROM "' + escaped + '"'
    ).fetchone()[0]
    counts[table] = count
    data[table] = [dict(row) for row in connection.execute(
        'SELECT * FROM "' + escaped + '"'
    )]

print(json.dumps({"counts": counts, "tables": data}, ensure_ascii=False))
