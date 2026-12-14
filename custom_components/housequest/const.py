"""Constants for the HouseQuest Home Assistant integration."""

from __future__ import annotations

DOMAIN = "housequest"

CONF_URL = "url"
CONF_API_KEY = "api_key"
CONF_SCAN_INTERVAL = "scan_interval"

DEFAULT_SCAN_INTERVAL = 30
MIN_SCAN_INTERVAL = 10
MAX_SCAN_INTERVAL = 300

SPLIT_NONE_OPTION = "None (Solo)"

PLATFORMS: list[str] = [
    "sensor",
    "binary_sensor",
    "select",
    "text",
    "button",
    "todo",
]

SERVICE_COMPLETE_CHORE = "complete_chore"
SERVICE_COMPLETE_QUEST = "complete_quest"
SERVICE_START_HOLIDAY = "start_holiday"
SERVICE_END_HOLIDAY = "end_holiday"
SERVICE_REFRESH = "refresh"
