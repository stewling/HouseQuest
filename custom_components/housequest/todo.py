"""Native Home Assistant To-Do list entity synced with HouseQuest Shared Shopping List."""

from __future__ import annotations

from homeassistant.components.todo import (
    TodoItem,
    TodoItemStatus,
    TodoListEntity,
    TodoListEntityFeature,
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
    """Set up the HouseQuest Shared Shopping List todo entity."""
    coordinator: HouseQuestCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([HouseQuestShoppingTodoList(coordinator, entry)])


class HouseQuestShoppingTodoList(
    CoordinatorEntity[HouseQuestCoordinator], TodoListEntity
):
    """Shared Household Shopping List exposed natively to HA Dashboards & Assist voice."""

    _attr_has_entity_name = True
    _attr_name = "Shopping List"
    _attr_icon = "mdi:cart-outline"
    _attr_supported_features = (
        TodoListEntityFeature.CREATE_TODO_ITEM
        | TodoListEntityFeature.UPDATE_TODO_ITEM
        | TodoListEntityFeature.DELETE_TODO_ITEM
        | TodoListEntityFeature.SET_DESCRIPTION_ON_ITEM
    )

    def __init__(self, coordinator: HouseQuestCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_shopping_list"
        self._attr_device_info = coordinator.device_info

    @property
    def todo_items(self) -> list[TodoItem]:
        """Return all active items from the HouseQuest Shared Shopping List."""
        raw_items = (self.coordinator.data or {}).get("shopping_shared", [])
        result: list[TodoItem] = []
        for item in raw_items:
            qty = str(item.get("quantity") or "").strip()
            summary = f"{item['name']} ({qty})" if qty else str(item["name"])
            status = (
                TodoItemStatus.COMPLETED
                if item.get("is_checked")
                else TodoItemStatus.NEEDS_ACTION
            )
            result.append(
                TodoItem(
                    uid=str(item["id"]),
                    summary=summary,
                    status=status,
                    description=str(item.get("notes") or "") or None,
                )
            )
        return result

    async def async_create_todo_item(self, item: TodoItem) -> None:
        """Add an item to HouseQuest Shared Shopping List (works with HA Assist voice!)."""
        await self.coordinator.client.async_add_shopping_item(
            name=item.summary or "Item",
            notes=item.description or "",
            player=self.coordinator.active_player,
        )
        await self.coordinator.async_request_refresh()

    async def async_update_todo_item(self, item: TodoItem) -> None:
        """Check off, uncheck, or rename an item on the Shared Shopping List."""
        if not item.uid:
            return
        await self.coordinator.client.async_update_shopping_item(
            item_id=int(item.uid),
            name=item.summary,
            is_checked=item.status == TodoItemStatus.COMPLETED if item.status else None,
            notes=item.description,
        )
        await self.coordinator.async_request_refresh()

    async def async_delete_todo_items(self, uids: list[str]) -> None:
        """Delete items from the Shared Shopping List."""
        for uid in uids:
            await self.coordinator.client.async_delete_shopping_item(int(uid))
        await self.coordinator.async_request_refresh()
