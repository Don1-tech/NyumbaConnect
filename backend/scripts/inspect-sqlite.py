import sqlite3
import json

connection = sqlite3.connect("data/nyumbaconnect.db")
tables = [
    row[0]
    for row in connection.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table' "
        "AND name NOT LIKE 'sqlite_%' ORDER BY name"
    )
]

result = {}
for table in tables:
    escaped = table.replace('"', '""')
    result[table] = connection.execute(
        'SELECT COUNT(*) FROM "' + escaped + '"'
    ).fetchone()[0]

print(json.dumps(result, indent=2))
