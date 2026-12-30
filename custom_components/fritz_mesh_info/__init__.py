"""FRITZ! Mesh Info: Verbindungsgeschwindigkeit, Funkband und Signal pro Gerät aus der Mesh-Übersicht der FRITZ!Box.

Nutzt die bereits eingerichtete FRITZ!-Integration (gleiche Verbindung, keine eigenen Zugangsdaten).
"""
from __future__ import annotations

from datetime import timedelta
import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .mesh import auswerten

_LOGGER = logging.getLogger(__name__)
DOMAIN = "fritz_mesh_info"
PLATFORMS = ["sensor"]


class MeshCoordinator(DataUpdateCoordinator):
    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        super().__init__(hass, _LOGGER, name=DOMAIN, update_interval=timedelta(seconds=30))
        self._eigene = None  # eigene Verbindung, falls die der FRITZ!-Integration nicht greifbar ist

    def _fritz_entry(self):
        for e in self.hass.config_entries.async_entries("fritz"):
            if e.disabled_by is None:
                return e
        return None

    async def _async_update_data(self):
        entry = self._fritz_entry()
        if entry is None:
            raise UpdateFailed("Keine FRITZ!-Integration gefunden")
        hosts = getattr(getattr(entry, "runtime_data", None), "fritz_hosts", None)
        try:
            if hosts is not None:
                mesh = await self.hass.async_add_executor_job(hosts.get_mesh_topology)
            else:
                mesh = await self.hass.async_add_executor_job(self._selbst_holen, dict(entry.data))
        except Exception as err:  # noqa: BLE001 - jede Störung als "nicht verfügbar" melden
            self._eigene = None
            raise UpdateFailed(f"Mesh-Liste nicht lesbar: {err}") from err
        return auswerten(mesh)

    def _selbst_holen(self, d: dict):
        from fritzconnection import FritzConnection
        from fritzconnection.lib.fritzhosts import FritzHosts

        if self._eigene is None:
            fc = FritzConnection(
                address=d["host"], port=d.get("port", 49000), user=d.get("username"),
                password=d.get("password"), use_tls=d.get("ssl", False), timeout=15,
            )
            self._eigene = FritzHosts(fc=fc)
        return self._eigene.get_mesh_topology()


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    coord = MeshCoordinator(hass, entry)
    await coord.async_config_entry_first_refresh()
    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = coord
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if ok:
        hass.data[DOMAIN].pop(entry.entry_id, None)
    return ok
