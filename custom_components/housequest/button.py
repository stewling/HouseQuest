"""Button entities to complete chores/quests as the selected Active Player."""

from __future__ import annotations

from typing import Any

from homeassistant.components.button import ButtonEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import HouseQuestCoordinator


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up HouseQuest chore, quest, and control buttons dynamically."""
    coordinator: HouseQuestCoordinator = hass.data[DOMAIN][entry.entry_id]

    known_chore_ids: set[int] = set()
    known_todo_ids: set[int] = set()

    # Core utility buttons
    async_add_entities(
        [
            HouseQuestRefreshButton(coordinator, entry),
            HouseQuestEndHolidayButton(coordinator, entry),
        ]
    )

    @callback
    def _sync_dynamic_buttons() -> None:
        data = coordinator.data or {}
        new_entities: list[ButtonEntity] = []

        for room in data.get("rooms", []):
            for chore in room.get("chores", []):
                cid = int(chore["id"])
                if cid not in known_chore_ids:
                    known_chore_ids.add(cid)
                    new_entities.append(HouseQuestChoreButton(coordinator, entry, cid))

        for todo in data.get("todos", []):
            tid = int(todo["id"])
            if tid not in known_todo_ids:
                known_todo_ids.add(tid)
                new_entities.append(HouseQuestTodoButton(coordinator, entry, tid))

        if new_entities:
            async_add_entities(new_entities)

    _sync_dynamic_buttons()
    entry.async_on_unload(coordinator.async_add_listener(_sync_dynamic_buttons))


class HouseQuestChoreButton(CoordinatorEntity[HouseQuestCoordinator], ButtonEntity):
    """Press to complete a specific chore as the currently selected Active Player."""

    _attr_has_entity_name = True
    _attr_icon = "mdi:check-circle-outline"

    def __init__(
        self,
        coordinator: HouseQuestCoordinator,
        entry: ConfigEntry,
        chore_id: int,
    ) -> None:
        super().__init__(coordinator)
        self._chore_id = chore_id
        self._attr_unique_id = f"{entry.entry_id}_chore_btn_{chore_id}"
        self._attr_device_info = coordinator.device_info

    def _find_chore(self) -> dict[str, Any] | None:
        for room in (self.coordinator.data or {}).get("rooms", []):
            for chore in room.get("chores", []):
                if int(chore["id"]) == self._chore_id:
                    return chore
        return None

    @property
    def available(self) -> bool:
        return super().available and self._find_chore() is not None

    @property
    def name(self) -> str:
        chore = self._find_chore()
        if not chore:
            return f"Chore #{self._chore_id}"
        return f"Done: {chore['title']} ({chore['room_name']})"

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        chore = self._find_chore()
        if not chore:
            return {"chore_id": self._chore_id}
        return {
            "chore_id": self._chore_id,
            "room": chore.get("room_name"),
            "hp": chore.get("hp"),
            "status": chore.get("status"),
            "reward_gbp": chore.get("reward_gbp"),
            "xp_reward": chore.get("xp_reward"),
            "rescue_bonus": chore.get("rescue_bonus"),
            "paused": chore.get("paused"),
            "last_completed_by": chore.get("last_completed_by_name"),
            "selected_player": self.coordinator.active_player,
        }

    async def async_press(self) -> None:
        """Complete this chore under the currently selected Active Player."""
        await self.coordinator.async_complete_chore(self._chore_id)


class HouseQuestTodoButton(CoordinatorEntity[HouseQuestCoordinator], ButtonEntity):
    """Press to complete a One-Off To-Do or Recurring Quest as the Active Player."""

    _attr_has_entity_name = True
    _attr_icon = "mdi:checkbox-marked-circle-outline"

    def __init__(
        self,
        coordinator: HouseQuestCoordinator,
        entry: ConfigEntry,
        todo_id: int,
    ) -> None:
        super().__init__(coordinator)
        self._todo_id = todo_id
        self._attr_unique_id = f"{entry.entry_id}_todo_btn_{todo_id}"
        self._attr_device_info = coordinator.device_info

    def _find_todo(self) -> dict[str, Any] | None:
        for todo in (self.coordinator.data or {}).get("todos", []):
            if int(todo["id"]) == self._todo_id:
                return todo
        return None

    @property
    def available(self) -> bool:
        todo = self._find_todo()
        return super().available and todo is not None and not todo.get("completed_at")

    @property
    def name(self) -> str:
        todo = self._find_todo()
        if not todo:
            return f"Quest #{self._todo_id}"
        return f"Quest: {todo['title']}"

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        todo = self._find_todo()
        if not todo:
            return {"quest_id": self._todo_id}
        return {
            "quest_id": self._todo_id,
            "category": todo.get("category"),
            "reward_gbp": todo.get("reward_gbp"),
            "xp_reward": todo.get("xp_reward"),
            "due_date": todo.get("due_date"),
            "completed_at": todo.get("completed_at"),
            "completed_by": todo.get("completed_by_name"),
            "selected_player": self.coordinator.active_player,
        }

    async def async_press(self) -> None:
        """Complete this quest under the currently selected Active Player."""
        await self.coordinator.async_complete_todo(self._todo_id)


class HouseQuestRefreshButton(CoordinatorEntity[HouseQuestCoordinator], ButtonEntity):
    """Force an immediate refresh from HouseQuest."""

    _attr_has_entity_name = True
    _attr_name = "Refresh Now"
    _attr_icon = "mdi:refresh"

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_refresh_now"
        self._attr_device_info = coordinator.device_info

    async def async_press(self) -> None:
        await self.coordinator.async_request_refresh()


class HouseQuestEndHolidayButton(CoordinatorEntity[HouseQuestCoordinator], ButtonEntity):
    """Welcome back — end any active Whole-Household Holiday Mode early."""

    _attr_has_entity_name = True
    _attr_name = "End Holiday Mode"
    _attr_icon = "mdi:home-import-outline"

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_end_holiday"
        self._attr_device_info = coordinator.device_info

    async def async_press(self) -> None:
        await self.coordinator.client.async_end_holiday()
        await self.coordinator.async_request_refresh()
