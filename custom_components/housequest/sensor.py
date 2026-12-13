"""Sensor entities for HouseQuest household stats, rooms, and players."""

from __future__ import annotations

from typing import Any

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import PERCENTAGE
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
    """Set up HouseQuest sensors."""
    coordinator: HouseQuestCoordinator = hass.data[DOMAIN][entry.entry_id]

    async_add_entities(
        [
            HouseQuestCleanlinessSensor(coordinator, entry),
            HouseQuestCriticalTasksSensor(coordinator, entry),
            HouseQuestPendingQuestsSensor(coordinator, entry),
            HouseQuestMonthlyGoalsSensor(coordinator, entry),
            HouseQuestLatestActivitySensor(coordinator, entry),
        ]
    )

    known_rooms: set[int] = set()
    known_users: set[int] = set()

    @callback
    def _sync_dynamic_sensors() -> None:
        data = coordinator.data or {}
        new_entities: list[SensorEntity] = []

        for room in data.get("rooms", []):
            rid = int(room["id"])
            if rid not in known_rooms:
                known_rooms.add(rid)
                new_entities.append(HouseQuestRoomHpSensor(coordinator, entry, rid))

        for user in data.get("users", []):
            uid = int(user["id"])
            if uid not in known_users:
                known_users.add(uid)
                new_entities.append(HouseQuestPlayerBalanceSensor(coordinator, entry, uid))

        if new_entities:
            async_add_entities(new_entities)

    _sync_dynamic_sensors()
    entry.async_on_unload(coordinator.async_add_listener(_sync_dynamic_sensors))


class HouseQuestCleanlinessSensor(CoordinatorEntity[HouseQuestCoordinator], SensorEntity):
    """Overall average House Cleanliness HP (%)."""

    _attr_has_entity_name = True
    _attr_name = "House Cleanliness"
    _attr_icon = "mdi:home-heart"
    _attr_native_unit_of_measurement = PERCENTAGE
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_house_cleanliness"
        self._attr_device_info = coordinator.device_info

    @property
    def native_value(self) -> int:
        return int((self.coordinator.data or {}).get("summary", {}).get("avg_house_hp", 100))

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        rooms = (self.coordinator.data or {}).get("rooms", [])
        return {
            "rooms": {r["name"]: r["avg_hp"] for r in rooms},
            "holiday_active": (self.coordinator.data or {}).get("summary", {}).get("holiday_active", False),
        }


class HouseQuestCriticalTasksSensor(CoordinatorEntity[HouseQuestCoordinator], SensorEntity):
    """Number of critical chores (<= 25% HP)."""

    _attr_has_entity_name = True
    _attr_name = "Critical Tasks"
    _attr_icon = "mdi:alert-circle-outline"
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_critical_tasks"
        self._attr_device_info = coordinator.device_info

    @property
    def native_value(self) -> int:
        return int((self.coordinator.data or {}).get("summary", {}).get("critical_chores", 0))

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        critical_list = []
        for room in (self.coordinator.data or {}).get("rooms", []):
            for chore in room.get("chores", []):
                if chore.get("hp", 100) <= 25:
                    critical_list.append(f"{chore['title']} ({room['name']} — {chore['hp']}%)")
        return {
            "total_chores": (self.coordinator.data or {}).get("summary", {}).get("total_chores", 0),
            "critical_chores": critical_list,
        }


class HouseQuestPendingQuestsSensor(CoordinatorEntity[HouseQuestCoordinator], SensorEntity):
    """Number of incomplete One-Off To-Dos & Recurring Quests."""

    _attr_has_entity_name = True
    _attr_name = "Pending Quests"
    _attr_icon = "mdi:clipboard-list-outline"
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_pending_quests"
        self._attr_device_info = coordinator.device_info

    @property
    def native_value(self) -> int:
        return int((self.coordinator.data or {}).get("summary", {}).get("pending_todos", 0))

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        pending = [
            {"id": t["id"], "title": t["title"], "category": t["category"], "due_date": t.get("due_date")}
            for t in (self.coordinator.data or {}).get("todos", [])
            if not t.get("completed_at")
        ]
        return {"pending_quests": pending}


class HouseQuestMonthlyGoalsSensor(CoordinatorEntity[HouseQuestCoordinator], SensorEntity):
    """Monthly Co-Op Household Goals summary."""

    _attr_has_entity_name = True
    _attr_name = "Monthly Co-Op Goals"
    _attr_icon = "mdi:handshake-outline"

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_monthly_coop_goals"
        self._attr_device_info = coordinator.device_info

    @property
    def native_value(self) -> str:
        goals = (self.coordinator.data or {}).get("monthly_goals", {}).get("goals", [])
        done = sum(1 for g in goals if g.get("status") == "completed")
        return f"{done}/{len(goals)} completed"

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        mg = (self.coordinator.data or {}).get("monthly_goals", {})
        return {
            "month": mg.get("month_label"),
            "goals": mg.get("goals", []),
        }


class HouseQuestLatestActivitySensor(CoordinatorEntity[HouseQuestCoordinator], SensorEntity):
    """Most recent entry in the Complete Household Log (including completion notes)."""

    _attr_has_entity_name = True
    _attr_name = "Latest Activity"
    _attr_icon = "mdi:history"

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_latest_activity"
        self._attr_device_info = coordinator.device_info

    @property
    def native_value(self) -> str:
        items = (self.coordinator.data or {}).get("recent_activity", [])
        if not items:
            return "No activity yet"
        return str(items[0].get("summary", ""))[:250]

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        items = (self.coordinator.data or {}).get("recent_activity", [])
        first = items[0] if items else {}
        return {
            "note": first.get("note", ""),
            "user": first.get("user_name", ""),
            "type": first.get("type", ""),
            "created_at": first.get("created_at", ""),
            "recent": [
                {"summary": a.get("summary"), "note": a.get("note", ""), "created_at": a.get("created_at")}
                for a in items[:5]
            ],
        }


class HouseQuestRoomHpSensor(CoordinatorEntity[HouseQuestCoordinator], SensorEntity):
    """Average HP (%) for an individual room."""

    _attr_has_entity_name = True
    _attr_icon = "mdi:door-open"
    _attr_native_unit_of_measurement = PERCENTAGE
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(
        self,
        coordinator: HouseQuestCoordinator,
        entry: ConfigEntry,
        room_id: int,
    ) -> None:
        super().__init__(coordinator)
        self._room_id = room_id
        self._attr_unique_id = f"{entry.entry_id}_room_hp_{room_id}"
        self._attr_device_info = coordinator.device_info

    def _find_room(self) -> dict[str, Any] | None:
        for room in (self.coordinator.data or {}).get("rooms", []):
            if int(room["id"]) == self._room_id:
                return room
        return None

    @property
    def available(self) -> bool:
        return super().available and self._find_room() is not None

    @property
    def name(self) -> str:
        room = self._find_room()
        return f"Room: {room['name']} HP" if room else f"Room #{self._room_id} HP"

    @property
    def native_value(self) -> int | None:
        room = self._find_room()
        return int(room.get("avg_hp", 100)) if room else None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        room = self._find_room()
        if not room:
            return {}
        return {
            "room_id": self._room_id,
            "icon": room.get("icon"),
            "chores": [
                {
                    "id": c["id"],
                    "title": c["title"],
                    "hp": c["hp"],
                    "status": c["status"],
                    "reward_gbp": c["reward_gbp"],
                }
                for c in room.get("chores", [])
            ],
        }


class HouseQuestPlayerBalanceSensor(CoordinatorEntity[HouseQuestCoordinator], SensorEntity):
    """GBP coin balance & RPG stats for an individual household member."""

    _attr_has_entity_name = True
    _attr_icon = "mdi:cash-multiple"
    _attr_native_unit_of_measurement = "GBP"
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(
        self,
        coordinator: HouseQuestCoordinator,
        entry: ConfigEntry,
        user_id: int,
    ) -> None:
        super().__init__(coordinator)
        self._user_id = user_id
        self._attr_unique_id = f"{entry.entry_id}_player_balance_{user_id}"
        self._attr_device_info = coordinator.device_info

    def _find_user(self) -> dict[str, Any] | None:
        for user in (self.coordinator.data or {}).get("users", []):
            if int(user["id"]) == self._user_id:
                return user
        return None

    @property
    def available(self) -> bool:
        return super().available and self._find_user() is not None

    @property
    def name(self) -> str:
        user = self._find_user()
        return f"Player: {user['name']} Balance" if user else f"Player #{self._user_id} Balance"

    @property
    def native_value(self) -> float | None:
        user = self._find_user()
        return float(user.get("coins_gbp", 0.0)) if user else None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        user = self._find_user()
        if not user:
            return {}
        return {
            "user_id": self._user_id,
            "username": user.get("username"),
            "avatar": user.get("avatar"),
            "role": user.get("role"),
            "level": user.get("level"),
            "xp": user.get("xp"),
            "streak_days": user.get("effective_streak"),
            "streak_multiplier": user.get("streak_multiplier"),
            "vault_cards": user.get("vault_count"),
            "vault_value_gbp": user.get("vault_value_gbp"),
            "can_spin_today": user.get("can_spin_today"),
            "can_claim_free_pack_today": user.get("can_claim_free_pack_today"),
        }
