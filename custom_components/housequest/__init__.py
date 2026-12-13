"""The HouseQuest Home Assistant integration."""

from __future__ import annotations

import logging
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import HouseQuestApiClient
from .const import (
    CONF_API_KEY,
    CONF_SCAN_INTERVAL,
    CONF_URL,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
    PLATFORMS,
    SERVICE_COMPLETE_CHORE,
    SERVICE_COMPLETE_QUEST,
    SERVICE_END_HOLIDAY,
    SERVICE_REFRESH,
    SERVICE_START_HOLIDAY,
)
from .coordinator import HouseQuestCoordinator

_LOGGER = logging.getLogger(__name__)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up HouseQuest from a config entry."""
    url = entry.options.get(CONF_URL, entry.data[CONF_URL])
    api_key = entry.options.get(CONF_API_KEY, entry.data[CONF_API_KEY])
    scan_interval = int(
        entry.options.get(
            CONF_SCAN_INTERVAL,
            entry.data.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL),
        )
    )

    session = async_get_clientsession(hass)
    client = HouseQuestApiClient(session, url, api_key)
    coordinator = HouseQuestCoordinator(
        hass=hass,
        client=client,
        entry_id=entry.entry_id,
        base_url=url,
        scan_interval=scan_interval,
    )

    await coordinator.async_config_entry_first_refresh()

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    entry.async_on_unload(entry.add_update_listener(_async_update_listener))
    _register_services(hass)
    return True


async def _async_update_listener(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Reload integration when options (URL, API key, scan interval) change."""
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a HouseQuest config entry."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        hass.data[DOMAIN].pop(entry.entry_id, None)
        if not hass.data[DOMAIN]:
            for svc in (
                SERVICE_COMPLETE_CHORE,
                SERVICE_COMPLETE_QUEST,
                SERVICE_START_HOLIDAY,
                SERVICE_END_HOLIDAY,
                SERVICE_REFRESH,
            ):
                hass.services.async_remove(DOMAIN, svc)
    return unload_ok


def _get_primary_coordinator(hass: HomeAssistant) -> HouseQuestCoordinator:
    coordinators: dict[str, HouseQuestCoordinator] = hass.data.get(DOMAIN, {})
    if not coordinators:
        raise HomeAssistantError("HouseQuest integration is not configured")
    return next(iter(coordinators.values()))


def _register_services(hass: HomeAssistant) -> None:
    """Register domain services for automations, NFC tags, Zigbee buttons & voice."""
    if hass.services.has_service(DOMAIN, SERVICE_COMPLETE_CHORE):
        return

    async def handle_complete_chore(call: ServiceCall) -> None:
        coordinator = _get_primary_coordinator(hass)
        chore_id = int(call.data["chore_id"])
        player = call.data.get("player")
        split_with = call.data.get("split_with")
        note = call.data.get("note")
        await coordinator.async_complete_chore(
            chore_id=chore_id,
            player=player,
            split_with=split_with,
            note=note,
        )

    async def handle_complete_quest(call: ServiceCall) -> None:
        coordinator = _get_primary_coordinator(hass)
        quest_id = int(call.data["quest_id"])
        player = call.data.get("player")
        note = call.data.get("note")
        await coordinator.async_complete_todo(
            todo_id=quest_id,
            player=player,
            note=note,
        )

    async def handle_start_holiday(call: ServiceCall) -> None:
        coordinator = _get_primary_coordinator(hass)
        await coordinator.client.async_start_holiday(
            title=call.data.get("title", "Home Assistant Holiday Mode"),
            start_date=call.data.get("start_date"),
            end_date=call.data.get("end_date"),
            scope=call.data.get("scope", "household"),
            player=call.data.get("player"),
        )
        await coordinator.async_request_refresh()

    async def handle_end_holiday(_call: ServiceCall) -> None:
        coordinator = _get_primary_coordinator(hass)
        await coordinator.client.async_end_holiday()
        await coordinator.async_request_refresh()

    async def handle_refresh(_call: ServiceCall) -> None:
        for coordinator in hass.data.get(DOMAIN, {}).values():
            await coordinator.async_request_refresh()

    hass.services.async_register(
        DOMAIN,
        SERVICE_COMPLETE_CHORE,
        handle_complete_chore,
        schema=vol.Schema(
            {
                vol.Required("chore_id"): cv.positive_int,
                vol.Optional("player"): cv.string,
                vol.Optional("split_with"): cv.string,
                vol.Optional("note"): cv.string,
            }
        ),
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_COMPLETE_QUEST,
        handle_complete_quest,
        schema=vol.Schema(
            {
                vol.Required("quest_id"): cv.positive_int,
                vol.Optional("player"): cv.string,
                vol.Optional("note"): cv.string,
            }
        ),
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_START_HOLIDAY,
        handle_start_holiday,
        schema=vol.Schema(
            {
                vol.Optional("title", default="Home Assistant Holiday Mode"): cv.string,
                vol.Optional("start_date"): cv.string,
                vol.Optional("end_date"): cv.string,
                vol.Optional("scope", default="household"): vol.In(["household", "user"]),
                vol.Optional("player"): cv.string,
            }
        ),
    )

    hass.services.async_register(DOMAIN, SERVICE_END_HOLIDAY, handle_end_holiday)
    hass.services.async_register(DOMAIN, SERVICE_REFRESH, handle_refresh)
