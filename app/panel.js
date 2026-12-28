(function (model) {
  'use strict';
  var paths = {
    settings: 'http://localhost:8080/api/addons/settings?id=audio-companion-tv',
    sound: 'http://localhost:8080/api/audio/now',
    input: 'http://localhost:8080/api/signal'
  };
  var tabs = ['signal', 'compare', 'tracks'], tracks = ['dts51', 'dts71', 'atmos'];
  var names = ['codec', 'channels', 'rate', 'to', 'link', 'tx'];
  var settings, t, page, track, selected, reading, pinned, stamp, busy, tried, started, closed;
  var startedAt, lastKey, idle, watch, poll, failures, requests = [], epoch = 0, serial = 0;
  function el(id) { return document.getElementById(id); }
  function text(id, value) { el(id).textContent = value; }
  function show(id, on) { el(id).hidden = !on; }
  // Some webOS 4 overlays stay marked hidden even after the user can see
  // their first frame. Only accept native focus on an interactive TV launch,
  // or an actual remote OK. Never opt in for background source notifications.
  var legacy = false, interactive = false;
  function flagged() { return document.hidden === true || document.webkitHidden === true; }
  function hidden() { return flagged() && !legacy; }
  function nativeOverlay() {
    return !!(window.PalmSystem && (window.PalmSystem.identifier || window.PalmSystem.version ||
      /Web0S|webOS/i.test(navigator.userAgent)));
  }
  function focusedTV() {
    return interactive && nativeOverlay() &&
      typeof document.hasFocus === 'function' && document.hasFocus();
  }
  function visible() { return started && !closed && !hidden(); }
  function get(name, done) {
    var req = new XMLHttpRequest(), session = epoch, finished = false;
    requests.push(req);
    function finish() {
      if (finished) return;
      finished = true;
      var i = requests.indexOf(req);
      if (i >= 0) requests.splice(i, 1);
      if (!visible() || session !== epoch) return;
      var obj = null;
      if (req.status === 200) {
        try { obj = JSON.parse(req.responseText); } catch (ignore) {}
      }
      done(obj);
    }
    try {
      req.open('GET', paths[name], true);
      req.timeout = name === 'settings' ? 1800 : 3500;
      req.onload = req.onerror = req.ontimeout = finish;
      req.send();
    } catch (ignore) { finish(); }
  }
  function stop() {
    show("opening", false);
    legacy = interactive = false;
    epoch++;
    serial++;
    started = false;
    clearTimeout(idle);
    clearTimeout(watch);
    clearTimeout(poll);
    var old = requests;
    requests = [];
    old.forEach(function (req) {
      req.onload = req.onerror = req.ontimeout = null;
      try { req.abort(); } catch (ignore) {}
    });
    busy = tried = false;
    stamp = '';
    reading = pinned = null;
  }
  function close() {
    if (closed) return;
    closed = true;
    stop();
    show('card', false);
    window.close();
  }
  function arm() {
    clearTimeout(idle);
    if (!visible()) return;
    var remaining = (page ? 60 : settings.seconds) * 1000 - (Date.now() - lastKey);
    idle = setTimeout(close, Math.max(0, remaining));
  }
  function touch() {
    lastKey = Date.now();
    arm();
  }
  function fmt(d) {
    function two(n) { return n < 10 ? '0' + n : String(n); }
    return two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds());
  }
  function translate() {
    t = model.language(settings.language, navigator.language);
    document.documentElement.lang = t.signal === 'Signal' ? 'en' : 'es';
    var items = document.querySelectorAll('[data-text]');
    for (var i = 0; i < items.length; i++) items[i].textContent = t[items[i].getAttribute('data-text')];
  }
  function table(now) {
    var old = model.fields(pinned, t), body = el('metrics');
    body.textContent = '';
    names.forEach(function (key) {
      var tr = document.createElement('tr');
      if (pinned && reading && old[key] && now[key] && old[key] !== now[key]) tr.className = 'diff';
      [t[key], old[key] || '—', now[key] || '—'].forEach(function (value, i) {
        var cell = document.createElement(i === 0 ? 'th' : 'td');
        cell.textContent = value;
        if (!i) cell.scope = 'row';
        tr.appendChild(cell);
      });
      body.appendChild(tr);
    });
  }
  function draw() {
    var f = model.fields(reading, t), failed = tried && !reading;
    var info = [];
    if (f.channels) info.push(f.channels + ' ' + (reading.count === 1 ? t.singular : t.plural));
    if (f.rate) info.push(f.rate);
    el('card').className = (page ? 'wide' : '') + (settings.left ? ' left' : '');
    text('state', failed ? t.offline : !tried ? t.wait : !f.codec ? t.missing : settings.refresh ? t.live : t.manual);
    el('state').className = failed ? 'failed' : f.codec && settings.refresh ? 'live' : '';
    var label = f.codec || (failed ? t.unavailable : tried ? t.noAudio : t.showing);
    text('codec', label);
    el('codec').className = label.length > (page ? 27 : 18) ? 'long' : '';
    text('facts', info.join('  ·  ') || t.noDetails);
    text('destination', f.to || t.outputMissing);
    text('time', busy ? t.reading : stamp ? t.sampled + stamp : t.noRead);
    show('compact', !page);
    show('expanded', !!page);
    show('readings', page === 'signal');
    show('comparison', page === 'compare');
    show('guidance', page === 'tracks');
    tabs.concat(tracks).forEach(function (key) {
      el(key).setAttribute('aria-pressed', String(key === page || key === track));
    });
    var hint = f.codec ? t.intro : t.partial;
    if (page === 'signal') {
      text('input', reading && reading.input || t.none);
      text('route', f.to || t.none);
      text('connection', f.link || t.none);
      text('transmit', f.tx || t.none);
    } else if (page === 'compare') {
      table(f);
      text('pin', pinned ? t.clear : t.pin);
      el('pin').setAttribute('aria-disabled', String(!pinned && !(f.codec || f.to)));
      hint = pinned ? t.recorded : t.remember;
    } else if (page === 'tracks') {
      var a = model.advice(reading, track);
      text('match', t[a[0]]);
      hint = t[a[1]];
    }
    text('hint', failed ? t.failed : hint);
  }
  function schedule() {
    clearTimeout(poll);
    if (settings.refresh && visible() && !busy) {
      poll = setTimeout(read, failures === 0 ? 5000 : failures === 1 ? 8000 : 15000);
    }
  }
  function read() {
    if (!visible() || busy) return;
    busy = true;
    clearTimeout(poll);
    var expanded = !!page, left = expanded ? 2 : 1, pair = {}, id = ++serial;
    function receive(key, data) {
      if (id !== serial || !visible()) return;
      pair[key] = data;
      if (--left) return;
      reading = model.sample(pair.sound, pair.input);
      stamp = reading ? fmt(new Date()) : '';
      failures = reading ? 0 : failures + 1;
      busy = false;
      tried = true;
      draw();
      if (page && !expanded) read();
      else schedule();
    }
    text('time', t.reading);
    get('sound', function (data) { receive('sound', data); });
    if (expanded) get('input', function (data) { receive('input', data); });
  }
  function focus(id) {
    if (selected) el(selected).className = '';
    selected = id;
    el(id).className = 'chosen';
    el(id).focus();
  }
  function view(id) {
    var expand = !page;
    page = id;
    touch();
    draw();
    focus(id);
    if (expand) read();
  }
  function choose(id) {
    if (!visible()) return;
    touch();
    if (id === 'open') return view('signal');
    if (id === 'close') return close();
    if (tabs.indexOf(id) >= 0) return view(id);
    if (tracks.indexOf(id) >= 0) track = id;
    if (id === 'pin') {
      if (pinned) pinned = null;
      else if (reading && (reading.label || reading.output)) pinned = reading;
    }
    if (id === 'reload') read();
    draw();
    focus(id);
  }
  function key(e) {
    var k = e.keyCode || e.which;
    if (!started && !closed && interactive && e.isTrusted && window.PalmSystem && flagged() &&
        [13,27,8,461].indexOf(k) >= 0) {
      e.preventDefault();
      e.stopPropagation();
      if (k !== 13) return close();
      legacy = true;
      return begin();
    }
    if (!visible() || [13,27,8,461,37,38,39,40].indexOf(k) < 0) return;
    e.preventDefault();
    e.stopPropagation();
    if (k === 461 || k === 27 || k === 8) return close();
    if (k === 13) {
      if (!e.repeat) choose(selected);
      return;
    }
    touch();
    if (!page) return;
    var row = tabs.indexOf(selected), item = tracks.indexOf(selected);
    var bottom = selected === 'close' || selected === 'reload';
    var child = page === 'tracks' ? track : page === 'compare' ? 'pin' : 'reload';
    if (k === 38) return focus(bottom && page !== 'signal' ? child : page);
    if (k === 40) return focus(row >= 0 ? child : bottom ? selected : 'reload');
    var step = k === 39 ? 1 : -1;
    if (row >= 0) view(tabs[(row + step + tabs.length) % tabs.length]);
    else if (item >= 0) focus(tracks[(item + step + tracks.length) % tracks.length]);
    else if (bottom) focus(selected === 'close' ? 'reload' : 'close');
  }
  function begin() {
    if (closed || started || hidden()) return;
    started = true;
    clearTimeout(watch);
    show('opening', false);
    show('card', true);
    touch();
    focus(page || 'open');
    get('settings', function (data) {
      settings = model.settings(data);
      translate();
      arm();
      draw();
      schedule();
    });
    read();
  }
  function start(e) {
    stop();
    closed = false;
    show('card', false);
    var params = e && e.detail;
    if (!params || typeof params !== 'object') {
      try { params = JSON.parse(window.PalmSystem && window.PalmSystem.launchParams || '{}'); }
      catch (ignore) { params = {}; }
    }
    interactive = !!params && typeof params === 'object' && !params.sourceChange && !params.preload;
    page = params && tabs.indexOf(params.action) >= 0 ? params.action : '';
    track = 'dts51';
    failures = 0;
    settings = model.settings(null);
    translate();
    draw();
    // On webOS 4 a fully transparent first frame may never become visible.
    // Paint a neutral label. Actual readings and polling still require visibility.
    text('opening', 'Audio Companion TV   ·   OK');
    show('opening', interactive && hidden());
    startedAt = Date.now();
    // Some webOS 4 overlays start hidden and miss the first visibility event.
    function ready() {
      if (started || closed) return;
      if (flagged() && Date.now() - startedAt >= 350 && focusedTV()) legacy = true;
      if (!hidden()) return begin();
      if (Date.now() - startedAt > (interactive && nativeOverlay() ? 15000 : 5500)) return close();
      watch = setTimeout(ready, 180);
    }
    ready();
  }
  function changed() {
    if (closed) return;
    if (started && flagged()) close();
    else if (started) legacy = false;
    else if (!hidden()) begin();
  }
  window.addEventListener('blur', function (event) {
    if (event.target === window && legacy && started && !closed) close();
  });
  document.addEventListener('visibilitychange', changed);
  document.addEventListener('webkitvisibilitychange', changed);
  document.addEventListener('keydown', key, true);
  document.addEventListener('focusin', function (e) {
    if (visible() && e.target && e.target.tagName === 'BUTTON' && e.target.id !== selected) {
      if (selected) el(selected).className = '';
      selected = e.target.id;
      e.target.className = 'chosen';
      touch();
    }
  });
  document.addEventListener('click', function (e) {
    if (e.target && e.target.tagName === 'BUTTON') choose(e.target.id);
  });
  window.addEventListener('pagehide', function () {
    closed = true;
    stop();
    show('card', false);
  });
  window.addEventListener('webOSRelaunch', start, true);
  start();
}(AudioReadings));
