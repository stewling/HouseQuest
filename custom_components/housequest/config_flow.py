"""Config flow for HouseQuest integration."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.data_entry_flow import FlowResult
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import HouseQuestApiClient, HouseQuestAuthError, HouseQuestConnectionError, HouseQuestError
from .const import (
    CONF_API_KEY,
    CONF_SCAN_INTERVAL,
    CONF_URL,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
    MAX_SCAN_INTERVAL,
    MIN_SCAN_INTERVAL,
)


class HouseQuestConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Handle a GUI config flow for HouseQuest."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        """Handle the initial step where the user enters URL + API Key."""
        errors: dict[str, str] = {}

        if user_input is not None:
            url = str(user_input[CONF_URL]).strip().rstrip("/")
            if not url.startswith(("http://", "https://")):
                url = f"http://{url}"
            api_key = str(user_input[CONF_API_KEY]).strip()
            scan_interval = int(user_input.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL))

            session = async_get_clientsession(self.hass)
            client = HouseQuestApiClient(session, url, api_key)
            try:
                state = await client.async_get_state()
            except HouseQuestAuthError:
                errors["base"] = "invalid_auth"
            except HouseQuestConnectionError:
                errors["base"] = "cannot_connect"
            except HouseQuestError:
                errors["base"] = "unknown"
            else:
                await self.async_set_unique_id(url.lower())
                self._abort_if_unique_id_configured()
                title = state.get("household_name") or "HouseQuest"
                return self.async_create_entry(
                    title=title,
                    data={
                        CONF_URL: url,
                        CONF_API_KEY: api_key,
                        CONF_SCAN_INTERVAL: scan_interval,
                    },
                )

        schema = vol.Schema(
            {
                vol.Required(CONF_URL, default="http://192.168.1.100:3000"): str,
                vol.Required(CONF_API_KEY): str,
                vol.Optional(CONF_SCAN_INTERVAL, default=DEFAULT_SCAN_INTERVAL): vol.All(
                    vol.Coerce(int), vol.Range(min=MIN_SCAN_INTERVAL, max=MAX_SCAN_INTERVAL)
                ),
            }
        )
        return self.async_show_form(step_id="user", data_schema=schema, errors=errors)

    @staticmethod
    @callback
    def async_get_options_flow(
        config_entry: config_entries.ConfigEntry,
    ) -> config_entries.OptionsFlow:
        """Return the options flow handler."""
        return HouseQuestOptionsFlow(config_entry)


class HouseQuestOptionsFlow(config_entries.OptionsFlow):
    """Allow updating polling interval or rotating API key via GUI."""

    def __init__(self, config_entry: config_entries.ConfigEntry) -> None:
        self._entry = config_entry

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        """Manage HouseQuest options."""
        errors: dict[str, str] = {}
        current_url = self._entry.options.get(CONF_URL, self._entry.data.get(CONF_URL, ""))
        current_key = self._entry.options.get(CONF_API_KEY, self._entry.data.get(CONF_API_KEY, ""))
        current_interval = self._entry.options.get(
            CONF_SCAN_INTERVAL,
            self._entry.data.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL),
        )

        if user_input is not None:
            url = str(user_input[CONF_URL]).strip().rstrip("/")
            if not url.startswith(("http://", "https://")):
                url = f"http://{url}"
            api_key = str(user_input[CONF_API_KEY]).strip()
            scan_interval = int(user_input[CONF_SCAN_INTERVAL])

            session = async_get_clientsession(self.hass)
            client = HouseQuestApiClient(session, url, api_key)
            try:
                await client.async_get_state()
            except HouseQuestAuthError:
                errors["base"] = "invalid_auth"
            except HouseQuestConnectionError:
                errors["base"] = "cannot_connect"
            except HouseQuestError:
                errors["base"] = "unknown"
            else:
                return self.async_create_entry(
                    title="",
                    data={
                        CONF_URL: url,
                        CONF_API_KEY: api_key,
                        CONF_SCAN_INTERVAL: scan_interval,
                    },
                )

        schema = vol.Schema(
            {
                vol.Required(CONF_URL, default=current_url): str,
                vol.Required(CONF_API_KEY, default=current_key): str,
                vol.Required(CONF_SCAN_INTERVAL, default=current_interval): vol.All(
                    vol.Coerce(int), vol.Range(min=MIN_SCAN_INTERVAL, max=MAX_SCAN_INTERVAL)
                ),
            }
        )
        return self.async_show_form(step_id="init", data_schema=schema, errors=errors)
