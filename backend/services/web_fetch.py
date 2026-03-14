"""
Web fetch service: search the web and fetch page content.
- web_search: Google (falls back to DuckDuckGo) → returns structured result list
- fetch_url: fetch any URL → returns clean readable text
"""

import logging
import re
import requests
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

MAX_CONTENT_LENGTH = 6000
TIMEOUT = 15
MAX_SEARCH_RESULTS = 8

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/122.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}


# ---------------------------------------------------------------------------
# Search
# ---------------------------------------------------------------------------

def web_search(query: str) -> dict:
    """
    Search with Google (falls back to DuckDuckGo if blocked).
    Returns {"query", "engine", "results": [...], "content": str, "error"}.
    Each result: {"title", "url", "snippet"}.
    content is a formatted numbered list ready for the AI to read.
    """
    # Try Google first
    result = _google_search(query)
    if result["error"] is None and result["results"]:
        return result

    # Fall back to DuckDuckGo
    logger.info(f"[web_search] Google failed ({result['error']}), falling back to DuckDuckGo")
    return _ddg_search(query)


def _google_search(query: str) -> dict:
    url = f"https://www.google.com/search?q={requests.utils.quote(query)}&hl=en&gl=us&num=10"
    try:
        resp = requests.get(url, headers=HEADERS, timeout=TIMEOUT)
        if resp.status_code != 200:
            return {"query": query, "engine": "google", "results": [], "content": "", "error": f"HTTP {resp.status_code}"}

        # Detect CAPTCHA / consent / region redirect
        if any(x in resp.url for x in ["consent.google", "sorry/index", "google.com.hk", "google.com.sg"]):
            return {"query": query, "engine": "google", "results": [], "content": "", "error": "Google blocked/redirected"}

        soup = BeautifulSoup(resp.text, "html.parser")
        results = _parse_google(soup)

        if not results:
            return {"query": query, "engine": "google", "results": [], "content": "", "error": "No results parsed"}

        content = _format_results(query, results, "Google")
        return {"query": query, "engine": "google", "results": results, "content": content, "error": None}

    except Exception as e:
        return {"query": query, "engine": "google", "results": [], "content": "", "error": str(e)}


def _ddg_search(query: str) -> dict:
    url = f"https://html.duckduckgo.com/html/?q={requests.utils.quote(query)}"
    try:
        resp = requests.get(url, headers=HEADERS, timeout=TIMEOUT)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
        results = _parse_ddg(soup)

        if not results:
            return {"query": query, "engine": "duckduckgo", "results": [], "content": "", "error": "No results parsed"}

        content = _format_results(query, results, "DuckDuckGo")
        return {"query": query, "engine": "duckduckgo", "results": results, "content": content, "error": None}

    except Exception as e:
        return {"query": query, "engine": "duckduckgo", "results": [], "content": "", "error": str(e)}


def _parse_google(soup: BeautifulSoup) -> list:
    results = []
    for div in soup.select("div.g, div[data-sokoban-container]"):
        title_tag = div.find("h3")
        link_tag = div.find("a")
        if not title_tag or not link_tag:
            continue

        href = link_tag.get("href", "")
        # Extract actual URL from Google's /url?q= redirect
        if href.startswith("/url?q="):
            url = href[7:].split("&")[0]
            url = requests.utils.unquote(url)
        elif href.startswith("http"):
            url = href
        else:
            continue

        if "google.com" in url:
            continue

        title = title_tag.get_text().strip()
        # Try to get snippet
        snippet = ""
        for cls in ["VwiC3b", "s3v9rd", "IsZvec", "lEBKkf"]:
            tag = div.find(class_=re.compile(cls))
            if tag:
                snippet = tag.get_text().strip()[:200]
                break

        if title and url.startswith("http"):
            results.append({"title": title, "url": url, "snippet": snippet})
        if len(results) >= MAX_SEARCH_RESULTS:
            break

    return results


def _parse_ddg(soup: BeautifulSoup) -> list:
    results = []
    for a in soup.select("a.result__a"):
        href = a.get("href", "")
        title = a.get_text().strip()

        # DDG encodes the real URL in ?uddg= parameter
        url = _extract_ddg_url(href)
        if not url:
            continue

        snippet_tag = a.find_next("a", class_="result__snippet")
        snippet = snippet_tag.get_text().strip()[:200] if snippet_tag else ""

        if title and not _is_ad_url(url):
            results.append({"title": title, "url": url, "snippet": snippet})
        if len(results) >= MAX_SEARCH_RESULTS:
            break
    return results


def _extract_ddg_url(href: str) -> str:
    """Extract the real destination URL from a DuckDuckGo redirect link."""
    if href.startswith("http") and "duckduckgo.com/l/" not in href:
        return href
    # Parse uddg= parameter
    match = re.search(r"[?&]uddg=([^&]+)", href)
    if match:
        url = requests.utils.unquote(match.group(1))
        if url.startswith("http"):
            return url
    return ""


def _is_ad_url(url: str) -> bool:
    """Filter out obvious ad tracker domains."""
    ad_domains = ["duckduckgo.com/y.js", "bing.com/aclick", "doubleclick.net"]
    return any(d in url for d in ad_domains)


def _format_results(query: str, results: list, engine: str) -> str:
    lines = [f"Search results for '{query}' (via {engine}):\n"]
    for i, r in enumerate(results, 1):
        lines.append(f"{i}. {r['title']}")
        lines.append(f"   URL: {r['url']}")
        if r["snippet"]:
            lines.append(f"   {r['snippet']}")
        lines.append("")
    lines.append("Pick the most relevant URL above and call fetch_webpage on it to read the full content.")
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# Page fetch
# ---------------------------------------------------------------------------

def fetch_url(url: str) -> dict:
    """
    Fetch a URL and return {"url", "title", "content", "error"}.
    content is clean readable text, truncated to MAX_CONTENT_LENGTH.
    """
    try:
        resp = requests.get(url, headers=HEADERS, timeout=TIMEOUT)
        resp.raise_for_status()

        soup = BeautifulSoup(resp.text, "html.parser")

        for tag in soup(["script", "style", "nav", "footer", "header",
                         "aside", "form", "button", "iframe", "noscript"]):
            tag.decompose()

        title = soup.title.string.strip() if soup.title else url
        main = soup.find("main") or soup.find("article") or soup.body or soup
        text = main.get_text(separator="\n")

        lines = [line.strip() for line in text.splitlines()]
        lines = [l for l in lines if l]
        content = "\n".join(lines)

        if len(content) > MAX_CONTENT_LENGTH:
            content = content[:MAX_CONTENT_LENGTH] + f"\n... (truncated at {MAX_CONTENT_LENGTH} chars)"

        return {"url": url, "title": title, "content": content, "error": None}

    except requests.exceptions.Timeout:
        return {"url": url, "title": "", "content": "", "error": f"Timed out after {TIMEOUT}s"}
    except requests.exceptions.HTTPError as e:
        return {"url": url, "title": "", "content": "", "error": f"HTTP {e.response.status_code}"}
    except Exception as e:
        logger.error(f"Web fetch error for {url}: {e}")
        return {"url": url, "title": "", "content": "", "error": str(e)}
