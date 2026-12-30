"""Mesh-Liste der FRITZ!Box (X_AVM-DE_GetMeshListPath) in eine einfache Form bringen."""
from __future__ import annotations


def _band(name: str, typ: str) -> str:
    n = (name or "").upper()
    if typ == "LAN" or n.startswith("LAN") or n.startswith("ETH"):
        return "LAN"
    if "6G" in n:
        return "6 GHz"
    if "5G" in n:
        return "5 GHz"
    if "2G" in n:
        return "2,4 GHz"
    return typ or "?"


def _mbit(v) -> float | None:
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return round(v / 1000, 1) if v > 0 else None


def _dbm(*werte) -> int | None:
    for r in werte:
        try:
            r = float(r)
        except (TypeError, ValueError):
            continue
        if -110 < r < 0:
            return round(r)
    return None


def _mac(v) -> str:
    return (v or "").upper()


def auswerten(mesh: dict) -> dict:
    nodes = {n.get("uid"): n for n in (mesh or {}).get("nodes", [])}
    ifs = {}
    for n in nodes.values():
        for i in n.get("node_interfaces", []) or []:
            ifs[i.get("uid")] = (n, i)

    geraete: dict[str, dict] = {}
    knoten: dict[str, dict] = {}
    for n in nodes.values():
        if n.get("is_meshed"):
            knoten[n["uid"]] = {
                "name": n.get("device_name"), "mac": _mac(n.get("device_mac_address")),
                "rolle": n.get("mesh_role"), "modell": n.get("device_model"), "uplink": None, "geraete": 0,
            }

    gesehen = set()
    for n in nodes.values():
        for i in n.get("node_interfaces", []) or []:
            for l in i.get("node_links", []) or []:
                if l.get("uid") in gesehen or l.get("state") != "CONNECTED":
                    continue
                gesehen.add(l.get("uid"))
                n1, n2 = nodes.get(l.get("node_1_uid")), nodes.get(l.get("node_2_uid"))
                i1, i2 = ifs.get(l.get("node_interface_1_uid"), (None, {}))[1], ifs.get(l.get("node_interface_2_uid"), (None, {}))[1]
                if not n1 or not n2:
                    continue
                m1, m2 = bool(n1.get("is_meshed")), bool(n2.get("is_meshed"))
                f1, f2 = (i1.get("name") or "").upper(), (i2.get("name") or "").upper()
                if f1.startswith("UPLINK"):
                    eltern_ist_1 = False
                elif f2.startswith("UPLINK"):
                    eltern_ist_1 = True
                elif m1 != m2:
                    eltern_ist_1 = m1
                else:
                    continue  # zwei Geräte hinter einem Switch o. ä.: keine Daten
                eltern_n, kind_n = (n1, n2) if eltern_ist_1 else (n2, n1)
                if l.get("type") == "LAN" and not kind_n.get("device_name") and not kind_n.get("is_meshed"):
                    # unbenannter Knoten = Netzwerk-Switch der FRITZ!Box: Kabel-Uplink eines Repeaters
                    if eltern_n.get("mesh_role") == "slave" and eltern_n.get("uid") in knoten and knoten[eltern_n["uid"]]["uplink"] is None:
                        r = _mbit(l.get("cur_data_rate_tx"))
                        knoten[eltern_n["uid"]]["uplink"] = {"band": "LAN", "lan": True, "down": r, "up": _mbit(l.get("cur_data_rate_rx")), "signal": None, "zu": None}
                    continue
                eltern, kind = (n1, n2) if eltern_ist_1 else (n2, n1)
                e_if, k_if = (i1, i2) if eltern_ist_1 else (i2, i1)
                tx, rx = l.get("cur_data_rate_tx"), l.get("cur_data_rate_rx")
                mtx, mrx = l.get("max_data_rate_tx"), l.get("max_data_rate_rx")
                down, up = (_mbit(tx), _mbit(rx)) if eltern_ist_1 else (_mbit(rx), _mbit(tx))
                mdown, mup = (_mbit(mtx), _mbit(mrx)) if eltern_ist_1 else (_mbit(mrx), _mbit(mtx))
                sig = _dbm(l.get("rx_rcpi"), l.get("tx_rcpi")) if eltern_ist_1 else _dbm(l.get("tx_rcpi"), l.get("rx_rcpi"))
                band = _band(e_if.get("name") or k_if.get("name"), l.get("type") or e_if.get("type"))
                info = {
                    "knoten": eltern.get("device_name"), "band": band, "lan": band == "LAN",
                    "down": down, "up": up, "max_down": mdown, "max_up": mup,
                    "signal": None if band == "LAN" else sig, "ssid": e_if.get("ssid"),
                }
                if kind.get("is_meshed") and kind.get("uid") in knoten:
                    if knoten[kind["uid"]]["uplink"] and not knoten[kind["uid"]]["uplink"]["lan"] and info["band"] == "2,4 GHz":
                        continue  # bei zwei Funkstrecken die schnellere (5 GHz) behalten
                    knoten[kind["uid"]]["uplink"] = {**info, "zu": eltern.get("device_name")}
                    continue
                if eltern.get("uid") in knoten:
                    knoten[eltern["uid"]]["geraete"] += 1
                for mac in {_mac(kind.get("device_mac_address")), _mac(k_if.get("mac_address"))}:
                    if mac:
                        geraete[mac] = {**info, "name": kind.get("device_name")}

    return {"geraete": geraete, "knoten": list(knoten.values())}
