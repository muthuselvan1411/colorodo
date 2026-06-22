from fastapi import FastAPI, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import scraper
import sys
import os

from database import (
    create_tables,
    get_all_agencies,
    get_all_leads,
    clear_database,
    get_stats
)


class ScrapeRequest(BaseModel):
    with_leads: bool = False


def resource_path(relative_path):
    try:
        base_path = sys._MEIPASS
    except Exception:
        base_path = os.path.abspath(".")

    return os.path.join(
        base_path,
        relative_path
    )


app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

create_tables()


# ---------- API ROUTES ----------

@app.post("/scrape")
async def start_scrape(
    request: ScrapeRequest,
    background_tasks: BackgroundTasks
):

    if scraper.IS_RUNNING:
        return {
            "message": "Scraper already running"
        }

    background_tasks.add_task(
        scraper.scrape_all,
        request.with_leads
    )

    return {
        "message": "Scraping started",
        "with_leads": request.with_leads
    }


@app.post("/scrape/stop")
def stop_scrape():

    scraper.IS_RUNNING = False

    return {
        "message": "Stop signal sent"
    }


@app.get("/agencies")
def agencies():

    rows = get_all_agencies()

    return [
        {
            "id": r[0],
            "county": r[1],
            "agency_name": r[2],
            "agency_url": r[3],
            "scraped_at": r[4]
        }
        for r in rows
    ]


@app.get("/leads")
def leads():

    rows = get_all_leads()

    return [
        {
            "id": r[0],
            "county": r[1],
            "agency_name": r[2],
            "agency_url": r[3],
            "scraped_at": r[-1]
        }
        for r in rows
    ]


@app.delete("/agencies")
def delete_all():

    clear_database()

    return {
        "message": "Database Cleared"
    }


@app.get("/stats")
def stats():

    db_stats = get_stats()

    return {
        "found": db_stats.get(
            "found",
            0
        ),
        "leads": db_stats.get(
            "leads",
            0
        ),
        "processed": db_stats.get(
            "processed",
            0
        ),
        "is_running": scraper.IS_RUNNING
    }


# ---------- FRONTEND ----------

STATIC_DIR = resource_path(
    "static"
)

print(
    "STATIC DIR:",
    STATIC_DIR
)

app.mount(
    "/",
    StaticFiles(
        directory=STATIC_DIR,
        html=True
    ),
    name="frontend"
)