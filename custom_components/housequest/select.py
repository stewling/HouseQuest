"""Select entities allowing users to pick who completed a task in Home Assistant."""

from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.restore_state import RestoreEntity
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN, SPLIT_NONE_OPTION
from .coordinator import HouseQuestCoordinator


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up HouseQuest player selector entities."""
    coordinator: HouseQuestCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        [
            HouseQuestActivePlayerSelect(coordinator, entry),
            HouseQuestSplitPartnerSelect(coordinator, entry),
        ]
    )


class HouseQuestActivePlayerSelect(
    CoordinatorEntity[HouseQuestCoordinator], RestoreEntity, SelectEntity
):
    """Pick which household member receives credit when tapping any chore/quest button."""

    _attr_has_entity_name = True
    _attr_name = "Active Player"
    _attr_icon = "mdi:account-check"

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_active_player"
        self._attr_device_info = coordinator.device_info

    async def async_added_to_hass(self) -> None:
        """Restore previously chosen player across Home Assistant restarts."""
        await super().async_added_to_hass()
        last_state = await self.async_get_last_state()
        if last_state and last_state.state in self.options:
            self.coordinator.set_active_player(last_state.state)

    @property
    def options(self) -> list[str]:
        """List every household member synced from HouseQuest."""
        opts = self.coordinator.get_player_options()
        return opts or ["Unknown"]

    @property
    def current_option(self) -> str | None:
        """Return the currently selected player."""
        self.coordinator.ensure_valid_selections()
        return self.coordinator.active_player

    async def async_select_option(self, option: str) -> None:
        """Change the active player with one tap — zero account switching!"""
        self.coordinator.set_active_player(option)


class HouseQuestSplitPartnerSelect(
    CoordinatorEntity[HouseQuestCoordinator], SelectEntity
):
    """Optionally pick a second household member to split the next chore 50/50."""

    _attr_has_entity_name = True
    _attr_name = "Split Partner"
    _attr_icon = "mdi:account-multiple-check"

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_split_partner"
        self._attr_device_info = coordinator.device_info

    @property
    def options(self) -> list[str]:
        """Solo option plus all other household members."""
        players = self.coordinator.get_player_options()
        return [SPLIT_NONE_OPTION, *players]

    @property
    def current_option(self) -> str | None:
        """Return currently selected split partner (or None (Solo))."""
        self.coordinator.ensure_valid_selections()
        return self.coordinator.split_partner

    async def async_select_option(self, option: str) -> None:
        """Select a 50/50 chore split partner (resets to Solo after completion)."""
        self.coordinator.set_split_partner(option)
