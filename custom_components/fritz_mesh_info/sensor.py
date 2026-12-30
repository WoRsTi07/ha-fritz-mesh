"""Sensor mit allen Mesh-Infos als Attribute (für die fritz-mesh-card)."""
from __future__ import annotations

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from . import DOMAIN


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([MeshInfoSensor(hass.data[DOMAIN][entry.entry_id], entry)])


class MeshInfoSensor(CoordinatorEntity, SensorEntity):
    _attr_has_entity_name = True
    _attr_translation_key = "mesh"
    _attr_icon = "mdi:access-point-network"
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = "Geräte"
    # Große, schnell wechselnde Listen nicht in die Datenbank schreiben
    _unrecorded_attributes = frozenset({"geraete", "knoten", "roh"})

    def __init__(self, coord, entry):
        super().__init__(coord)
        self._attr_unique_id = f"{entry.entry_id}_mesh"
        self._attr_device_info = {"identifiers": {(DOMAIN, entry.entry_id)}, "name": "FRITZ! Mesh", "manufacturer": "AVM"}

    @property
    def native_value(self):
        return len({g["name"] for g in (self.coordinator.data or {}).get("geraete", {}).values()})

    @property
    def extra_state_attributes(self):
        d = self.coordinator.data or {}
        return {"geraete": d.get("geraete", {}), "knoten": d.get("knoten", []), "roh": d.get("roh", [])}
