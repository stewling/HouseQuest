"""DataUpdateCoordinator for HouseQuest."""

from __future__ import annotations

from datetime import timedelta
import logging
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed, HomeAssistantError
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .api import HouseQuestApiClient, HouseQuestAuthError, HouseQuestError
from .const import DEFAULT_SCAN_INTERVAL, DOMAIN, SPLIT_NONE_OPTION

_LOGGER = logging.getLogger(__name__)


class HouseQuestCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Manages polling HouseQuest and tracks dashboard player selection."""

    def __init__(
        self,
        hass: HomeAssistant,
        client: HouseQuestApiClient,
        entry_id: str,
        base_url: str,
        scan_interval: int = DEFAULT_SCAN_INTERVAL,
    ) -> None:
        super().__init__(
            hass,
            _LOGGER,
            name=DOMAIN,
            update_interval=timedelta(seconds=scan_interval),
        )
        self.client = client
        self.entry_id = entry_id
        self.base_url = base_url
        self.active_player: str | None = None
        self.split_partner: str = SPLIT_NONE_OPTION
        self.completion_note: str = ""

    @property
    def device_info(self) -> DeviceInfo:
        """Shared Home Assistant device representing this HouseQuest server."""
        household_name = (self.data or {}).get("household_name", "HouseQuest")
        return DeviceInfo(
            identifiers={(DOMAIN, self.entry_id)},
            name=household_name,
            manufacturer="HouseQuest",
            model="Household Chores & Pack Ripper",
            configuration_url=self.base_url,
        )

    def get_player_options(self) -> list[str]:
        """Return display labels for every household member."""
        users = (self.data or {}).get("users", [])
        return [u.get("label") or u.get("name") or u.get("username") for u in users]

    def ensure_valid_selections(self) -> None:
        """Keep active_player and split_partner aligned with current household users."""
        options = self.get_player_options()
        if not options:
            return
        if self.active_player not in options:
            self.active_player = options[0]
        if self.split_partner != SPLIT_NONE_OPTION and self.split_partner not in options:
            self.split_partner = SPLIT_NONE_OPTION

    def set_active_player(self, option: str) -> None:
        """Update who is currently selected to receive credit for completed tasks."""
        self.active_player = option
        if self.split_partner == option:
            self.split_partner = SPLIT_NONE_OPTION
        self.async_update_listeners()

    def set_split_partner(self, option: str) -> None:
        """Update optional 50/50 split partner."""
        self.split_partner = option
        self.async_update_listeners()

    def set_completion_note(self, note: str) -> None:
        """Update optional completion note to attach to the next completed task."""
        self.completion_note = note[:240]
        self.async_update_listeners()

    async def _async_update_data(self) -> dict[str, Any]:
        """Fetch latest state from HouseQuest."""
        try:
            data = await self.client.async_get_state()
        except HouseQuestAuthError as err:
            raise ConfigEntryAuthFailed(str(err)) from err
        except HouseQuestError as err:
            raise UpdateFailed(str(err)) from err

        self.data = data
        self.ensure_valid_selections()
        return data

    async def async_complete_chore(
        self,
        chore_id: int,
        player: str | None = None,
        split_with: str | None = None,
        note: str | None = None,
    ) -> dict[str, Any]:
        """Complete a chore as the given or currently selected Active Player."""
        self.ensure_valid_selections()
        chosen_player = player or self.active_player
        if not chosen_player:
            raise HomeAssistantError("No household player available in HouseQuest")

        chosen_split = split_with if split_with is not None else self.split_partner
        if not chosen_split or chosen_split == SPLIT_NONE_OPTION or chosen_split == chosen_player:
            chosen_split = None

        chosen_note = note if note is not None else self.completion_note

        try:
            result = await self.client.async_complete_chore(
                chore_id=chore_id,
                player=chosen_player,
                split_with=chosen_split,
                note=chosen_note,
            )
        except HouseQuestError as err:
            raise HomeAssistantError(f"HouseQuest error: {err}") from err

        # Reset transient note & split selection after completing from dashboard
        if note is None:
            self.completion_note = ""
        if split_with is None:
            self.split_partner = SPLIT_NONE_OPTION

        await self.async_request_refresh()
        return result

    async def async_complete_todo(
        self,
        todo_id: int,
        player: str | None = None,
        note: str | None = None,
    ) -> dict[str, Any]:
        """Complete a One-Off To-Do or Recurring Quest as the chosen Active Player."""
        self.ensure_valid_selections()
        chosen_player = player or self.active_player
        if not chosen_player:
            raise HomeAssistantError("No household player available in HouseQuest")

        chosen_note = note if note is not None else self.completion_note

        try:
            result = await self.client.async_complete_todo(
                todo_id=todo_id,
                player=chosen_player,
                note=chosen_note,
            )
        except HouseQuestError as err:
            raise HomeAssistantError(f"HouseQuest error: {err}") from err

        if note is None:
            self.completion_note = ""

        await self.async_request_refresh()
        return result
