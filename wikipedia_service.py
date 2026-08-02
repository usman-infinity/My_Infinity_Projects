"""Wikipedia service wrapper using the wikipedia-api library.

Provides a small, reusable client with search, summary and page methods
that return consistent, JSON-serializable results.

No API key is required.
"""
from typing import Any, Dict, List, Optional
import logging

import wikipediaapi
import requests


logger = logging.getLogger(__name__)


class WikipediaError(Exception):
    pass


class WikipediaClient:
    """Simple wrapper around wikipediaapi.Wikipedia.

    Methods return dicts with the following keys where applicable:
    - title, summary, url, categories, content, exists
    """

    def __init__(self, language: str = "en") -> None:
        self.language = language
        # wikipediaapi requires a user_agent on some installs/versions
        self.user_agent = f"research-assistant/1.0 (https://example.local)"
        self.wiki = wikipediaapi.Wikipedia(
            language=language,
            extract_format=wikipediaapi.ExtractFormat.WIKI,
            user_agent=self.user_agent,
        )

    def _normalize_categories(self, cats: Dict[str, Any]) -> List[str]:
        # wikipediaapi returns a dict of {name: CategoryPage}
        names = []
        for k in cats.keys():
            # strip leading "Category:" if present
            if k.startswith("Category:"):
                names.append(k.split("Category:", 1)[1].strip())
            else:
                names.append(k)
        return names

    def search(self, query: str, limit: int = 10) -> List[Dict[str, Any]]:
        """Search Wikipedia and return a list of lightweight result dicts."""
        if not query:
            return []
        # Use the MediaWiki API search for predictable results
        api_url = f"https://{self.language}.wikipedia.org/w/api.php"
        params = {
            "action": "query",
            "list": "search",
            "srsearch": query,
            "srlimit": limit,
            "format": "json",
        }
        headers = {"User-Agent": getattr(self, "user_agent", "research-assistant/1.0")}
        try:
            r = requests.get(api_url, params=params, timeout=10, headers=headers)
            r.raise_for_status()
            data = r.json()
        except Exception as exc:  # pragma: no cover - network
            logger.exception("Wikipedia search failed using MediaWiki API")
            raise WikipediaError(str(exc))

        results = []
        for item in data.get("query", {}).get("search", []):
            title = item.get("title")
            snippet = (item.get("snippet") or "").replace("<span class=\"searchmatch\">", "").replace("</span>", "")
            url = f"https://{self.language}.wikipedia.org/wiki/{title.replace(' ', '_')}" if title else ""
            results.append({"title": title, "summary": snippet, "url": url, "exists": True if title else False})

        return results

    def summary(self, title: str) -> Dict[str, Any]:
        """Return a concise summary for a page title."""
        if not title:
            raise WikipediaError("Missing title")
        try:
            page = self.wiki.page(title)
        except Exception as exc:  # pragma: no cover - network
            logger.exception("Wikipedia summary fetch failed")
            raise WikipediaError(str(exc))

        if not page or not page.exists():
            return {"title": title, "summary": "", "url": "", "categories": [], "exists": False}

        cats = self._normalize_categories(page.categories or {})
        return {
            "title": page.title,
            "summary": page.summary or "",
            "url": page.fullurl or f"https://{self.language}.wikipedia.org/wiki/{page.title.replace(' ', '_')}",
            "categories": cats,
            "exists": True,
        }

    def page(self, title: str, include_content: bool = False, related_limit: int = 10) -> Dict[str, Any]:
        """Return rich page info. """
        if not title:
            raise WikipediaError("Missing title")
        try:
            page = self.wiki.page(title)
        except Exception as exc:  # pragma: no cover - network
            logger.exception("Wikipedia page fetch failed")
            raise WikipediaError(str(exc))

        if not page or not page.exists():
            return {"title": title, "summary": "", "url": "", "categories": [], "content": "", "exists": False}

        cats = self._normalize_categories(page.categories or {})

        # determine whether this is likely a disambiguation page
        summary_lower = (page.summary or "").lower()
        is_disambiguation = any("disambiguation" in c.lower() for c in cats) or "may refer to" in summary_lower

        # related pages: links from this page
        related = []
        try:
            for i, (k, v) in enumerate((page.links or {}).items()):
                if i >= related_limit:
                    break
                related.append(k)
        except Exception:
            related = []

        content = page.text if include_content else ""

        return {
            "title": page.title,
            "summary": page.summary or "",
            "url": page.fullurl or f"https://{self.language}.wikipedia.org/wiki/{page.title.replace(' ', '_')}",
            "categories": cats,
            "content": content,
            "exists": True,
            "disambiguation": is_disambiguation,
            "related": related,
        }


__all__ = ["WikipediaClient", "WikipediaError"]
