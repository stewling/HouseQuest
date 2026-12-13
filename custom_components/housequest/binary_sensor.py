"""Binary sensors for HouseQuest alerts and Holiday Mode."""

from __future__ import annotations

from typing import Any

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
)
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
    """Set up HouseQuest binary sensors."""
    coordinator: HouseQuestCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        [
            HouseQuestHolidayModeBinarySensor(coordinator, entry),
            HouseQuestCriticalChoresBinarySensor(coordinator, entry),
        ]
    )


class HouseQuestHolidayModeBinarySensor(
    CoordinatorEntity[HouseQuestCoordinator], BinarySensorEntity
):
    """On when Whole-Household Holiday Mode is active (chores paused)."""

    _attr_has_entity_name = True
    _attr_name = "Holiday Mode"
    _attr_icon = "mdi:airplane"

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_holiday_mode"
        self._attr_device_info = coordinator.device_info

    @property
    def is_on(self) -> bool:
        return bool((self.coordinator.data or {}).get("summary", {}).get("holiday_active", False))

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        return {"active_holidays": (self.coordinator.data or {}).get("active_holidays", [])}


class HouseQuestCriticalChoresBinarySensor(
    CoordinatorEntity[HouseQuestCoordinator], BinarySensorEntity
):
    """On when one or more chores have dropped to <= 25% HP."""

    _attr_has_entity_name = True
    _attr_name = "Critical Chores Alert"
    _attr_device_class = BinarySensorDeviceClass.PROBLEM
    _attr_icon = "mdi:broom"

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_critical_chores_alert"
        self._attr_device_info = coordinator.device_info

    @property
    def is_on(self) -> bool:
        return int((self.coordinator.data or {}).get("summary", {}).get("critical_chores", 0)) > 0
