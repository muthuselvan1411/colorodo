import asyncio
import httpx
from bs4 import BeautifulSoup

from database import (
    save_agency,
    save_lead,
    save_processed_url,
    is_processed
)

BASE_URL = "https://www.coloradobids.net"

HEADERS = {
    "User-Agent": "Mozilla/5.0"
}

SEM = asyncio.Semaphore(2)

IS_RUNNING = False


def get_county_links():

    import requests

    response = requests.get(
        f"{BASE_URL}/government-agencies/",
        headers=HEADERS,
        timeout=30
    )

    soup = BeautifulSoup(
        response.text,
        "html.parser"
    )

    counties = set()

    for a in soup.find_all(
        "a",
        href=True
    ):

        href = a["href"].strip()

        if not href.startswith(
            "https://www.coloradobids.net/government-agencies/"
        ):
            continue

        path = href.replace(
            "https://www.coloradobids.net/government-agencies/",
            ""
        )

        if (
            path.endswith("/")
            and path.count("/") == 1
        ):
            counties.add(href)

    return sorted(
        list(counties)
    )


def get_agency_links(
    county_url
):

    import requests

    response = requests.get(
        county_url,
        headers=HEADERS,
        timeout=30
    )

    soup = BeautifulSoup(
        response.text,
        "html.parser"
    )

    agencies = []
    seen = set()

    for a in soup.find_all(
        "a",
        href=True
    ):

        href = a["href"].strip()

        if not href.startswith(
            county_url
        ):
            continue

        remainder = href.replace(
            county_url,
            ""
        )

        if not remainder:
            continue

        if not remainder.endswith("/"):
            continue

        if href in seen:
            continue

        seen.add(href)

        agencies.append({
            "name": a.get_text(
                strip=True
            ),
            "url": href
        })

    return agencies


async def check_agency(
    client,
    agency,
    county_name,
    with_leads=False
):

    if not IS_RUNNING:
        return None

    if is_processed(
        agency["url"]
    ):
        return None

    async with SEM:

        try:
            await asyncio.sleep(1)
            response = await client.get(
                agency["url"],
                timeout=20
            )

            soup = BeautifulSoup(
                response.text,
                "html.parser"
            )

            text = soup.get_text(
                " ",
                strip=True
            )

            save_processed_url(
                agency["url"]
            )

            has_no_solicitation = (
                "No solicitation for the last 18 months."
                in text
            )

            # -----------------------
            # NORMAL MODE
            # -----------------------
            if (
                not with_leads
                and has_no_solicitation
            ):

                result = {
                    "county": county_name,
                    "agency_name": agency["name"],
                    "agency_url": agency["url"]
                }

                save_agency(
                    result
                )

                print(
                    f"FOUND -> {agency['name']}"
                )

                return result

            # -----------------------
            # LEAD MODE
            # -----------------------
            elif (
                with_leads
                and not has_no_solicitation
            ):

                lead = {
                    "county": county_name,
                    "agency_name": agency["name"],
                    "agency_url": agency["url"]
                }

                save_lead(
                    lead
                )

                print(
                    f"LEAD -> {agency['name']}"
                )

                return lead

        except Exception as e:

            print(
                f"ERROR: {agency['url']} {e}"
            )

        return None


async def process_county(
    county_name,
    agencies,
    with_leads=False
):

    async with httpx.AsyncClient(
        headers=HEADERS,
        follow_redirects=True
    ) as client:

        tasks = [

            check_agency(
                client,
                agency,
                county_name,
                with_leads
            )

            for agency in agencies
        ]

        results = await asyncio.gather(
            *tasks
        )

        return [
            r
            for r in results
            if r is not None
        ]


async def scrape_all(
    with_leads=False
):

    global IS_RUNNING

    IS_RUNNING = True

    all_results = []

    counties = get_county_links()

    print(
        f"\nFound {len(counties)} counties\n"
    )

    for county_url in counties:

        if not IS_RUNNING:

            print(
                "\nScraping aborted by user."
            )

            break

        county_name = (
            county_url
            .rstrip("/")
            .split("/")[-1]
            .replace(
                "-",
                " "
            )
            .title()
        )

        print(
            f"\n===== {county_name} ====="
        )

        agencies = get_agency_links(
            county_url
        )

        print(
            f"Found {len(agencies)} agencies"
        )

        county_results = await process_county(
            county_name,
            agencies,
            with_leads
        )

        all_results.extend(
            county_results
        )

        print(
            f"Matches: {len(county_results)}"
        )

    IS_RUNNING = False

    return all_results


if __name__ == "__main__":

    results = asyncio.run(
        scrape_all(
            with_leads=True
        )
    )

    print(
        f"\nTOTAL FOUND: {len(results)}"
    )

    for item in results:
        print(item)