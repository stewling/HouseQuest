"""Async HTTP API client for HouseQuest."""

from __future__ import annotations

from typing import Any

import aiohttp


class HouseQuestError(Exception):
    """Base error for HouseQuest API."""


class HouseQuestAuthError(HouseQuestError):
    """Raised when the HouseQuest API key is invalid or revoked."""


class HouseQuestConnectionError(HouseQuestError):
    """Raised when HouseQuest cannot be reached."""


class HouseQuestApiClient:
    """Async client talking to a local HouseQuest server."""

    def __init__(
        self,
        session: aiohttp.ClientSession,
        base_url: str,
        api_key: str,
    ) -> None:
        self._session = session
        self._base_url = base_url.rstrip("/")
        self._api_key = api_key.strip()

    @property
    def _headers(self) -> dict[str, str]:
        return {
            "X-API-Key": self._api_key,
            "Content-Type": "application/json",
            "Accept": "application/json",
        }

    async def _request(
        self,
        method: str,
        path: str,
        payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        url = f"{self._base_url}{path}"
        timeout = aiohttp.ClientTimeout(total=15)
        try:
            async with self._session.request(
                method,
                url,
                headers=self._headers,
                json=payload,
                timeout=timeout,
            ) as resp:
                if resp.status == 401:
                    raise HouseQuestAuthError("Invalid or revoked HouseQuest API key")
                data = await resp.json(content_type=None)
                if resp.status >= 400:
                    err_msg = data.get("error", f"HTTP {resp.status}") if isinstance(data, dict) else f"HTTP {resp.status}"
                    raise HouseQuestError(err_msg)
                return data if isinstance(data, dict) else {}
        except HouseQuestError:
            raise
        except (aiohttp.ClientError, TimeoutError) as err:
            raise HouseQuestConnectionError(f"Cannot connect to HouseQuest at {self._base_url}: {err}") from err

    async def async_get_state(self) -> dict[str, Any]:
        """Fetch full household state from /api/ha/state."""
        return await self._request("GET", "/api/ha/state")

    async def async_complete_chore(
        self,
        chore_id: int,
        player: str | int,
        split_with: str | int | None = None,
        note: str = "",
    ) -> dict[str, Any]:
        """Complete a chore on behalf of a specific household member."""
        payload: dict[str, Any] = {"note": note}
        if isinstance(player, int):
            payload["user_id"] = player
        else:
            payload["player"] = str(player)

        if split_with is not None and str(split_with).strip():
            if isinstance(split_with, int):
                payload["split_with_user_id"] = split_with
            else:
                payload["split_with"] = str(split_with)

        return await self._request("POST", f"/api/ha/chores/{chore_id}/complete", payload)

    async def async_complete_todo(
        self,
        todo_id: int,
        player: str | int,
        note: str = "",
    ) -> dict[str, Any]:
        """Complete a One-Off To-Do or Recurring Quest on behalf of a member."""
        payload: dict[str, Any] = {"note": note}
        if isinstance(player, int):
            payload["user_id"] = player
        else:
            payload["player"] = str(player)

        return await self._request("POST", f"/api/ha/todos/{todo_id}/complete", payload)

    async def async_start_holiday(
        self,
        title: str = "Home Assistant Holiday Mode",
        start_date: str | None = None,
        end_date: str | None = None,
        scope: str = "household",
        player: str | None = None,
    ) -> dict[str, Any]:
        """Enable Holiday / Away Mode."""
        payload: dict[str, Any] = {"title": title, "scope": scope}
        if start_date:
            payload["start_date"] = start_date
        if end_date:
            payload["end_date"] = end_date
        if player:
            payload["player"] = player
        return await self._request("POST", "/api/ha/holidays", payload)

    async def async_end_holiday(self) -> dict[str, Any]:
        """End any active whole-household Holiday Mode early."""
        return await self._request("POST", "/api/ha/holidays/end-active", {})

    async def async_add_shopping_item(
        self,
        name: str,
        quantity: str = "",
        category: str = "Groceries",
        notes: str = "",
        player: str | None = None,
    ) -> dict[str, Any]:
        """Add an item to the Shared Household Shopping List."""
        payload: dict[str, Any] = {
            "name": name,
            "quantity": quantity,
            "category": category,
            "notes": notes,
        }
        if player:
            payload["player"] = player
        return await self._request("POST", "/api/ha/shopping", payload)

    async def async_update_shopping_item(
        self,
        item_id: int,
        name: str | None = None,
        is_checked: bool | None = None,
        notes: str | None = None,
    ) -> dict[str, Any]:
        """Update or check off an item on the Shared Household Shopping List."""
        payload: dict[str, Any] = {}
        if name is not None:
            payload["name"] = name
        if is_checked is not None:
            payload["is_checked"] = is_checked
        if notes is not None:
            payload["notes"] = notes
        return await self._request("PATCH", f"/api/ha/shopping/{item_id}", payload)

    async def async_delete_shopping_item(self, item_id: int) -> dict[str, Any]:
        """Delete an item from the Shared Household Shopping List."""
        return await self._request("DELETE", f"/api/ha/shopping/{item_id}")
