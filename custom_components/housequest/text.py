"""Text entity for attaching an optional Completion Note from Home Assistant."""

from __future__ import annotations

from homeassistant.components.text import TextEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import HouseQuestCoordinator


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up HouseQuest completion note input."""
    coordinator: HouseQuestCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([HouseQuestCompletionNoteText(coordinator, entry)])


class HouseQuestCompletionNoteText(
    CoordinatorEntity[HouseQuestCoordinator], TextEntity
):
    """Optional note attached to the next chore/quest completed from Home Assistant."""

    _attr_has_entity_name = True
    _attr_name = "Completion Note"
    _attr_icon = "mdi:note-text-outline"
    _attr_native_max = 240
    _attr_native_min = 0

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_completion_note"
        self._attr_device_info = coordinator.device_info

    @property
    def native_value(self) -> str:
        """Return current pending note text."""
        return self.coordinator.completion_note

    async def async_set_value(self, value: str) -> None:
        """Update pending note text."""
        self.coordinator.set_completion_note(value)
