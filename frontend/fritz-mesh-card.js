// FRITZ!-Mesh-Karte für Tinos HA: alle Geräte, sortiert nach Mesh-Punkt (FRITZ!Box, Repeater), animiert.
//
// type: custom:fritz-mesh-card
// download: sensor.har_fritz_box_7530_download_durchsatz   # optional
// upload: sensor.har_fritz_box_7530_upload_durchsatz       # optional
// router: fritz.box                                         # Name des Haupt-Routers in connected_to
// knoten: {"fritz.box": "FRITZ!Box 7530", "repeaterwohnzimmer": "Repeater Wohnzimmer"}
// names: {"192.168.178.64": "Unraid Tower"}                 # optional, nach IP oder Name
// info: sensor.fritz_mesh_mesh_gerate                     # optional: Geschwindigkeit/Band/Signal je Gerät (FRITZ! Mesh Info)
// extra: {"192.168.178.64": {speed: sensor.x, down: sensor.y, up: sensor.z}}  # optional: eigene Werte für Kabel-Geräte
// offline: true                                             # Geräte, die gerade weg sind, unten zeigen

const BL = '#29b6f6', GR = '#4caf50', OR = '#ffa726', LI = '#7e57c2', TK = '#26c6da', GA = '#78909c';
const FARBEN = [BL, GR, OR, LI, TK, '#ec407a'];
const SIG = d => (d === null || d === undefined ? null : d >= -60 ? ['sehr gut', GR] : d >= -67 ? ['gut', GR] : d >= -75 ? ['mittel', OR] : ['schwach', '#f44336']);
const MB = v => (v === null || v === undefined ? '–' : v >= 100 ? Math.round(v) : String(v).replace('.', ','));
const ESC = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function geraet(name) {
  const n = (name || '').toLowerCase();
  const T = [
    [/tower|unraid/, 'mdi:server'], [/nas|dxp/, 'mdi:nas'], [/homeassistant/, 'mdi:home-assistant'],
    [/iphone|samsung|a5\d|galaxy|sm-|handy/, 'mdi:cellphone'], [/ipad|tab|lenovo|tablet/, 'mdi:tablet'],
    [/watch/, 'mdi:watch'], [/lgwebos|tizen|tv/, 'mdi:television'], [/sky/, 'mdi:satellite-variant'],
    [/bose|soundtouch|echo|sonos/, 'mdi:speaker'], [/bambu|drucker|printer|npi/, 'mdi:printer-3d'],
    [/neff|dishwasher|spül/, 'mdi:dishwasher'], [/petkit/, 'mdi:cat'], [/xbox|gamer|playstation/, 'mdi:gamepad-variant'],
    [/repeater/, 'mdi:access-point'], [/gw-|gateway|hue/, 'mdi:hub'], [/s380hb|homebase|eufy/, 'mdi:shield-home'],
    [/pc-|laptop|desktop|fha|debc|foreigner/, 'mdi:laptop'],
  ];
  for (const [re, icon] of T) if (re.test(n)) return icon;
  return 'mdi:devices';
}

class FritzMeshCard extends HTMLElement {
  setConfig(c) {
    this._c = { router: 'fritz.box', knoten: {}, names: {}, offline: true, ...c };
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this._sig = '';
  }
  getCardSize() { return 10; }
  getGridOptions() { return { columns: 'full', rows: 'auto' }; }

  _geraete() {
    const alle = Object.values(this._h.states).filter(s => s.entity_id.startsWith('device_tracker.') && s.attributes.source_type === 'router' && s.attributes.mac);
    return alle.map(s => ({
      id: s.entity_id, mac: String(s.attributes.mac || '').toUpperCase(), ip: s.attributes.ip || '', name: s.attributes.host_name || s.attributes.friendly_name || s.entity_id,
      da: s.state === 'home', knoten: s.attributes.connected_to || this._c.router, wlan: s.attributes.connection_type === 'WLAN',
    }));
  }
  _name(d) { const nm = this._c.names; return nm[d.ip] || nm[d.name] || d.name; }
  _knName(k) { return this._c.knoten[k] || (k === this._c.router ? 'FRITZ!Box' : k.replace(/^repeater/i, 'Repeater ')); }

  set hass(h) {
    this._h = h;
    const g = this._geraete();
    const sig = g.map(d => d.id + d.da + d.knoten + d.wlan).sort().join('|');
    if (sig !== this._sig) { this._sig = sig; this._render(); } else this._werte();
  }

  _wert(id) {
    const s = id && this._h.states[id];
    if (!s || ['unknown', 'unavailable'].includes(s.state)) return '–';
    const n = parseFloat(s.state), u = s.attributes.unit_of_measurement || '';
    return isNaN(n) ? s.state : `${(n >= 100 ? Math.round(n) : Math.round(n * 10) / 10).toString().replace('.', ',')} ${u}`;
  }
  _werte() {
    const r = this.shadowRoot; if (!r) return;
    const dn = r.querySelector('.dn'), up = r.querySelector('.up');
    if (dn) dn.textContent = '⬇ ' + this._wert(this._c.download);
    if (up) up.textContent = '⬆ ' + this._wert(this._c.upload);
    const inf = this._c.info && this._h.states[this._c.info];
    if (!inf) return;
    const G = inf.attributes.geraete || {}, K = inf.attributes.knoten || [];
    r.querySelectorAll('[data-m]').forEach(el => {
      const g = G[el.dataset.m];
      const x = (this._c.extra || {})[el.dataset.ip];
      if (x) {
        el.innerHTML = `<span class="bd">LAN</span>${x.speed ? `<span>${ESC(this._wert(x.speed))}</span>` : ''}`
          + (x.down ? `<span class="dn2">⇣ ${ESC(this._wert(x.down))}</span>` : '') + (x.up ? `<span class="up2">⇡ ${ESC(this._wert(x.up))}</span>` : '')
          + (x.down ? ' <span class="mx">(echte Daten)</span>' : '');
        return;
      }
      if (!g) { el.innerHTML = el.dataset.w === '1' ? '' : '<span class="mx">über Netzwerk-Switch · Tempo meldet die Box nicht</span>'; return; }
      const sg = SIG(g.signal), schnell = Math.max(g.down || 0, g.up || 0);
      const aktiv = !g.lan && (g.band === '2,4 GHz' ? schnell > 100 : schnell > 24);
      const dev = el.closest('.dev'); if (dev) dev.classList.toggle('aktiv', aktiv);
      el.innerHTML = `${aktiv ? '<span class="ak">● aktiv</span>' : ''}<span class="bd">${ESC(g.band)}</span><span class="dn2">⇣ ${MB(g.down)}</span><span class="up2">⇡ ${MB(g.up)}</span> Mbit/s${g.max_down ? ` <span class="mx">(max ${MB(g.max_down)})</span>` : ''}`
        + (sg ? ` <span class="sg" style="color:${sg[1]}">● ${sg[0]}</span>` : '');
    });
    r.querySelectorAll('[data-k]').forEach(el => {
      const k = K.find(x => x.name === el.dataset.k);
      const u = k && k.uplink;
      if (!u) { el.innerHTML = k && k.rolle === 'master' ? 'Haupt-Router' : ''; return; }
      const sg = SIG(u.signal);
      el.innerHTML = `${u.lan ? 'per Kabel' : 'Funk ' + ESC(u.band)}${u.zu ? ' zu ' + ESC(u.zu === this._c.router ? 'Box' : this._knName(u.zu)) : ''}: ⇣ ${MB(u.down)} ⇡ ${MB(u.up)} Mbit/s${u.max_down ? ` (max ${MB(u.max_down)})` : ''}`
        + (sg ? ` <span style="color:${sg[1]}">● ${sg[0]}</span>` : '');
    });
  }

  _render() {
    if (!this._h || !this.shadowRoot) return;
    const g = this._geraete();
    const da = g.filter(d => d.da), weg = g.filter(d => !d.da);
    const knoten = [...new Set([this._c.router, ...Object.keys(this._c.knoten), ...da.map(d => d.knoten)])]
      .filter(k => k === this._c.router || da.some(d => d.knoten === k) || this._c.knoten[k]);
    const n = knoten.length, x = i => ((i + 0.5) / n) * 100;

    let linien = '';
    knoten.forEach((k, i) => {
      const col = FARBEN[i % FARBEN.length], anz = da.filter(d => d.knoten === k).length;
      const d = `M50,0 C50,55 ${x(i)},45 ${x(i)},100`, dur = anz ? 1.6 : 4;
      linien += `<path d="${d}" class="ln ${anz ? '' : 'aus'}" style="--c:${col};--dur:${dur}s"/>`;
      if (anz) linien += [0, 1, 2].map(j => `<circle r="1.6" fill="${col}"><animateMotion dur="${dur}s" begin="-${(j * dur) / 3}s" repeatCount="indefinite" path="${d}"/></circle>`).join('');
    });

    const zeile = (d, j) => `<div class="dev" data-e="${ESC(d.id)}" style="animation-delay:${0.03 * j}s">
      <div class="di" style="--c:${d.wlan ? TK : BL}"><ha-icon icon="${geraet(d.name)}"></ha-icon></div>
      <div class="dt"><div class="d1">${ESC(this._name(d))}</div><div class="d2">${ESC(d.ip)}</div><div class="d3" data-m="${ESC(d.mac)}" data-ip="${ESC(d.ip)}" data-w="${d.wlan ? 1 : 0}"></div></div>
      <div class="art">${d.wlan ? '<ha-icon icon="mdi:wifi"></ha-icon> WLAN' : '<ha-icon icon="mdi:ethernet"></ha-icon> Kabel'}</div></div>`;

    const spalte = (k, i) => {
      const col = FARBEN[i % FARBEN.length], liste = da.filter(d => d.knoten === k).sort((a, b) => (a.wlan - b.wlan) || this._name(a).localeCompare(this._name(b)));
      const haupt = k === this._c.router;
      return `<div class="sp" style="animation-delay:${0.1 * i}s"><div class="kn" style="--c:${col}">
        <div class="ki"><ha-icon icon="${haupt ? 'mdi:router-wireless' : 'mdi:access-point'}"></ha-icon></div>
        <div><div class="k1">${ESC(this._knName(k))}</div><div class="k2">${liste.length} ${liste.length === 1 ? 'Gerät' : 'Geräte'}${haupt ? ' · inkl. Kabel' : ''}</div><div class="k3" data-k="${ESC(k)}"></div></div></div>
        <div class="liste">${liste.map(zeile).join('') || '<div class="leer">gerade keine Geräte</div>'}</div></div>`;
    };

    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      ha-card { display: block; padding: 12px; border-radius: 18px; overflow: hidden; container-type: inline-size;
        background: radial-gradient(ellipse at 50% 0%, rgba(41,182,246,.13), transparent 55%), var(--ha-card-background, var(--card-background-color)); }
      .kopf { display: flex; align-items: center; gap: 10px; padding: 0 4px 8px; }
      .kopf ha-icon { --mdc-icon-size: 28px; color: ${BL}; }
      .t1 { font-weight: 700; font-size: 1.1em; } .t2 { font-size: .82em; opacity: .8; }
      .oben { display: flex; justify-content: center; }
      .router { display: flex; align-items: center; gap: 10px; padding: 8px 18px; border-radius: 40px; --c: ${BL};
        border: 2px solid var(--c); background: color-mix(in srgb, var(--c) 15%, transparent); animation: puls 2.6s ease-in-out infinite; }
      .router ha-icon { color: var(--c); --mdc-icon-size: 30px; }
      .rt { font-weight: 700; } .rr { font-size: .78em; } .dn { color: ${TK}; margin-right: 10px; } .up { color: ${LI}; }
      .netz { height: 70px; position: relative; }
      svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
      .ln { vector-effect: non-scaling-stroke; fill: none; stroke: var(--c); stroke-width: 3; stroke-linecap: round;
        stroke-dasharray: 10 8; opacity: .6; animation: fluss var(--dur) linear infinite; }
      .ln.aus { animation: none; opacity: .2; stroke-dasharray: 3 7; }
      .spalten { display: grid; grid-template-columns: repeat(${n}, 1fr); gap: 10px; }
      .sp { animation: auf .6s ease-out both; min-width: 0; }
      .kn { display: flex; gap: 10px; align-items: center; padding: 10px; border-radius: 14px;
        border: 1.5px solid color-mix(in srgb, var(--c) 60%, transparent); background: color-mix(in srgb, var(--c) 12%, transparent);
        box-shadow: 0 0 14px color-mix(in srgb, var(--c) 30%, transparent); }
      .ki { width: 40px; height: 40px; flex: none; border-radius: 50%; display: grid; place-items: center; color: var(--c);
        border: 2px solid var(--c); animation: puls 2.2s ease-in-out infinite; }
      .k1 { font-weight: 700; } .k2 { font-size: .74em; opacity: .85; }
      .liste { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }
      .dev { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 12px; cursor: pointer;
        background: rgba(127,127,127,.08); animation: auf .5s ease-out both; }
      .dev:hover { background: rgba(127,127,127,.16); }
      .di { width: 30px; height: 30px; flex: none; border-radius: 50%; display: grid; place-items: center; color: var(--c);
        background: color-mix(in srgb, var(--c) 16%, transparent); }
      .di ha-icon { --mdc-icon-size: 18px; }
      .dt { flex: 1; min-width: 0; }
      .d1 { font-size: .86em; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .d2 { font-size: .7em; opacity: .7; }
      .d3, .k3 { font-size: .68em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .d3 span { margin-right: 5px; } .bd { opacity: .75; } .dn2 { color: ${TK}; } .up2 { color: ${LI}; } .sg { font-weight: 600; } .mx { opacity: .6; }
      .k3 { opacity: .9; }
      .dev.aktiv { background: color-mix(in srgb, ${TK} 16%, transparent); box-shadow: 0 0 12px color-mix(in srgb, ${TK} 45%, transparent); }
      .dev.aktiv .di { animation: puls 1.4s ease-in-out infinite; --c: ${TK}; }
      .ak { color: ${TK}; font-weight: 700; animation: atm 1.6s infinite; }
      @keyframes atm { 50% { opacity: .45; } }
      .art { font-size: .7em; opacity: .8; white-space: nowrap; } .art ha-icon { --mdc-icon-size: 14px; vertical-align: -2px; }
      .leer { font-size: .8em; opacity: .6; padding: 6px; }
      details { margin-top: 12px; } summary { cursor: pointer; font-size: .85em; opacity: .8; padding: 4px; }
      .weg { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 6px; margin-top: 6px; opacity: .6; }
      @keyframes auf { from { opacity: 0; transform: translateY(10px); } }
      @keyframes puls { 0%,100% { box-shadow: 0 0 8px color-mix(in srgb, var(--c) 45%, transparent); } 50% { box-shadow: 0 0 22px var(--c); } }
      @keyframes fluss { to { stroke-dashoffset: -36; } }
      @container (max-width: 700px) {
        .spalten { grid-template-columns: 1fr; } .netz { display: none; }
        .sp { border-left: 3px dashed color-mix(in srgb, ${BL} 50%, transparent); padding-left: 10px; margin: 10px 0 0 14px; }
      }
    </style>
    <ha-card>
      <div class="kopf"><ha-icon icon="mdi:access-point-network"></ha-icon>
        <div><div class="t1">Mesh-WLAN mit allen Geräten</div><div class="t2">${da.length} Geräte online · ${n - 1} Repeater${weg.length ? ` · ${weg.length} gerade weg` : ''}</div></div></div>
      <div class="oben"><div class="router"><ha-icon icon="mdi:web"></ha-icon>
        <div><div class="rt">Internet</div><div class="rr"><span class="dn"></span><span class="up"></span></div></div></div></div>
      <div class="netz"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${linien}</svg></div>
      <div class="spalten">${knoten.map(spalte).join('')}</div>
      ${this._c.offline && weg.length ? `<details><summary>Gerade nicht im WLAN (${weg.length})</summary>
        <div class="weg">${weg.sort((a, b) => this._name(a).localeCompare(this._name(b))).map(zeile).join('')}</div></details>` : ''}
    </ha-card>`;
    this.shadowRoot.querySelectorAll('[data-e]').forEach(el => el.addEventListener('click', () =>
      this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: el.dataset.e }, bubbles: true, composed: true }))));
    this._werte();
  }
}

if (!customElements.get('fritz-mesh-card')) {
  customElements.define('fritz-mesh-card', FritzMeshCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'fritz-mesh-card', name: 'FRITZ! Mesh', description: 'Mesh-WLAN mit allen Geräten' });
}
