"""Einrichtung mit einem Klick: nutzt die vorhandene FRITZ!-Integration."""
from __future__ import annotations

from homeassistant import config_entries

from . import DOMAIN


class FlowHandler(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        if not self.hass.config_entries.async_entries("fritz"):
            return self.async_abort(reason="keine_fritz")
        if user_input is not None:
            return self.async_create_entry(title="FRITZ! Mesh", data={})
        return self.async_show_form(step_id="user")
