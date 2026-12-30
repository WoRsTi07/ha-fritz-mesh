# FRITZ! Mesh Info

Liest aus der Mesh-Übersicht der FRITZ!Box für jedes Gerät:
Verbindungsgeschwindigkeit (aktuell und maximal), Funkband (2,4 / 5 / 6 GHz oder LAN), Signalstärke und den Mesh-Punkt.
Dazu die Funkstrecken der Repeater zur Box.

Nutzt die vorhandene FRITZ!-Integration – keine eigenen Zugangsdaten.

Sensor: `sensor.fritz_mesh_mesh_gerate` mit den Attributen `geraete` (nach MAC) und `knoten`.
Passt zur `fritz-mesh-card` (Option `info:`).
