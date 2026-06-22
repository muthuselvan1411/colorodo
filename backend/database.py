import sqlite3

DB_NAME = "agencies.db"


def get_connection():
    return sqlite3.connect(DB_NAME)


def create_tables():

    conn = get_connection()
    cur = conn.cursor()

    # Inactive Agencies
    cur.execute("""
        CREATE TABLE IF NOT EXISTS agencies(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            county TEXT,
            agency_name TEXT,
            agency_url TEXT UNIQUE,
            scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    # Leads
    cur.execute("""
        CREATE TABLE IF NOT EXISTS leads(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            county TEXT,
            agency_name TEXT,
            agency_url TEXT UNIQUE,
            scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    # Processed URLs
    cur.execute("""
        CREATE TABLE IF NOT EXISTS processed_urls(
            url TEXT PRIMARY KEY
        )
    """)

    conn.commit()
    conn.close()


# ----------------------------
# Agencies
# ----------------------------

def save_agency(data):

    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        INSERT OR IGNORE INTO agencies
        (
            county,
            agency_name,
            agency_url
        )
        VALUES (?, ?, ?)
    """, (
        data["county"],
        data["agency_name"],
        data["agency_url"]
    ))

    conn.commit()
    conn.close()


def get_all_agencies():

    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            id,
            county,
            agency_name,
            agency_url,
            scraped_at
        FROM agencies
        ORDER BY id DESC
    """)

    rows = cur.fetchall()

    conn.close()

    return rows


# ----------------------------
# Leads
# ----------------------------

def save_lead(data):

    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        INSERT OR IGNORE INTO leads
        (
            county,
            agency_name,
            agency_url
        )
        VALUES (?, ?, ?)
    """, (
        data["county"],
        data["agency_name"],
        data["agency_url"]
    ))

    conn.commit()
    conn.close()


def get_all_leads():

    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            id,
            county,
            agency_name,
            agency_url,
            scraped_at
        FROM leads
        ORDER BY id DESC
    """)

    rows = cur.fetchall()

    conn.close()

    return rows


# ----------------------------
# Processed URLs
# ----------------------------

def save_processed_url(url):

    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        INSERT OR IGNORE INTO processed_urls(url)
        VALUES(?)
    """, (url,))

    conn.commit()
    conn.close()


def is_processed(url):

    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT 1
        FROM processed_urls
        WHERE url = ?
    """, (url,))

    result = cur.fetchone()

    conn.close()

    return result is not None


# ----------------------------
# Maintenance
# ----------------------------

def clear_database():

    conn = get_connection()
    cur = conn.cursor()

    cur.execute("DELETE FROM agencies")
    cur.execute("DELETE FROM leads")
    cur.execute("DELETE FROM processed_urls")

    conn.commit()
    conn.close()


def get_stats():

    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT COUNT(*)
        FROM agencies
    """)

    found = cur.fetchone()[0]

    cur.execute("""
        SELECT COUNT(*)
        FROM leads
    """)

    lead_count = cur.fetchone()[0]

    cur.execute("""
        SELECT COUNT(*)
        FROM processed_urls
    """)

    processed = cur.fetchone()[0]

    conn.close()

    return {
        "found": found,
        "leads": lead_count,
        "processed": processed
    }