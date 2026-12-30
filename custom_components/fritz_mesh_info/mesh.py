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


def _dbm(*rcpi) -> int | None:
    for r in rcpi:
        try:
            r = float(r)
        except (TypeError, ValueError):
            continue
        if 0 < r < 221:
            return round(r / 2 - 110)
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
                if m1 and m2:
                    # Strecke zwischen zwei Mesh-Punkten: Kind ist der Repeater (slave)
                    eltern_ist_1 = n2.get("mesh_role") == "slave" or n1.get("mesh_role") == "master"
                elif m1 or m2:
                    eltern_ist_1 = m1
                else:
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
                    knoten[kind["uid"]]["uplink"] = {**info, "zu": eltern.get("device_name")}
                    continue
                if eltern.get("uid") in knoten:
                    knoten[eltern["uid"]]["geraete"] += 1
                for mac in {_mac(kind.get("device_mac_address")), _mac(k_if.get("mac_address"))}:
                    if mac:
                        geraete[mac] = {**info, "name": kind.get("device_name")}

    roh = []
    for n in nodes.values():
        for i in n.get("node_interfaces", []) or []:
            for l in i.get("node_links", []) or []:
                if l.get("state") == "CONNECTED" and len(roh) < 40:
                    a, b = nodes.get(l.get("node_1_uid"), {}), nodes.get(l.get("node_2_uid"), {})
                    roh.append({"von": a.get("device_name") or a.get("device_mac_address"), "zu": b.get("device_name") or b.get("device_mac_address"),
                                "meshed": [a.get("is_meshed"), b.get("is_meshed")], "rollen": [a.get("mesh_role"), b.get("mesh_role")],
                                "if": [ifs.get(l.get("node_interface_1_uid"), (None, {}))[1].get("name"), ifs.get(l.get("node_interface_2_uid"), (None, {}))[1].get("name")],
                                "hier": i.get("name"), **{k: v for k, v in l.items() if k not in ("uid", "node_1_uid", "node_2_uid", "node_interface_1_uid", "node_interface_2_uid")}})
    return {"geraete": geraete, "knoten": list(knoten.values()), "roh": roh}
