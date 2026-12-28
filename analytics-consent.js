(() => {
  'use strict';
  const id = 'G-CHVKM1HS90';
  // Temporary privacy hold. Re-enable only after Google-side collection settings are verified.
  const analyticsEnabled = false;
  const key = 'modularium.analytics-consent.v1';
  const lifetime = 180 * 24 * 60 * 60 * 1000;
  const grantCookie = 'modularium_analytics_grant';
  const disabledKey = 'ga-disable-' + id;
  const production = location.protocol === 'https:' &&
    ['www.modularium.io', 'modularium.io'].includes(location.hostname);
  const denied = {
    analytics_storage: 'denied', ad_storage: 'denied',
    ad_user_data: 'denied', ad_personalization: 'denied'
  };
  window[disabledKey] = true;
  let loaded = false;
  let reloadPending = false;
  let consentChannel;
  try { consentChannel = new BroadcastChannel('modularium-analytics-consent'); } catch {}
  let banner, settings, status;
  // A grant needs two matching records. Removing either record invalidates it,
  // even when a browser refuses a later write to the other storage mechanism.
  function readGrantCookie() {
    try {
      return document.cookie.split(';').map(x => x.trim())
        .find(x => x.startsWith(grantCookie + '='))?.slice(grantCookie.length + 1) || null;
    } catch { return null; }
  }
  function removeGrantCookie() {
    try { document.cookie = grantCookie + '=; Path=/; Max-Age=0; Secure; SameSite=Lax'; } catch {}
  }
  function readChoice() {
    try {
      const record = JSON.parse(localStorage.getItem(key));
      if (!record || !['granted', 'denied'].includes(record.choice) ||
          !Number.isFinite(record.at) || record.at > Date.now() ||
          Date.now() - record.at >= lifetime) return null;
      if (record.choice === 'denied') return 'denied';
      return readGrantCookie() === String(record.at) ? 'granted' : null;
    } catch { return null; }
  }
  function invalidateGrant() {
    removeGrantCookie();
    try { localStorage.removeItem(key); } catch {}
    return readChoice() !== 'granted';
  }
  function saveChoice(choice) {
    // Revoke first, before attempting any fallible persistence.
    if (choice === 'denied') {
      window[disabledKey] = true;
      removeGrantCookie();
    }
    try {
      const at = Date.now();
      localStorage.setItem(key, JSON.stringify({ choice, at }));
      if (choice === 'granted') {
        document.cookie = grantCookie + '=' + at + '; Path=/; Max-Age=' +
          (lifetime / 1000) + '; Secure; SameSite=Lax';
      }
      if (readChoice() === choice) return true;
    } catch {}
    invalidateGrant();
    return false;
  }
  function clearCookies() {
    try {
      for (const entry of document.cookie.split(';')) {
        const name = entry.split('=')[0].trim();
        if (!['_ga', '_ga_CHVKM1HS90'].includes(name)) continue;
        for (const domain of ['', '; Domain=' + location.hostname, '; Domain=modularium.io']) {
          document.cookie = name + '=; Path=/; Max-Age=0; Secure; SameSite=Lax' + domain;
        }
      }
    } catch {}
  }
  function start() {
    if (!analyticsEnabled || !production || loaded || readChoice() !== 'granted') return;
    loaded = true;
    window[disabledKey] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', denied);
    window.gtag('consent', 'update', { ...denied, analytics_storage: 'granted' });
    window.gtag('set', 'ads_data_redaction', true);
    window.gtag('set', 'url_passthrough', false);
    window.gtag('js', new Date());
    const canonicalUrl = location.origin + location.pathname;
    let referrer = '';
    try {
      const ref = new URL(document.referrer);
      if (['https:', 'http:'].includes(ref.protocol)) referrer = ref.origin + '/';
    } catch {}
    window.gtag('config', id, {
      send_page_view: false, allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_expires: lifetime / 1000, cookie_update: false,
      cookie_flags: 'SameSite=Lax;Secure',
      page_location: canonicalUrl, page_referrer: referrer
    });
    window.gtag('event', 'page_view', {
      send_to: id, page_location: canonicalUrl, page_referrer: referrer
    });
    const tag = document.createElement('script');
    tag.async = true;
    tag.id = 'modularium-google-tag';
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(tag);
  }
  function stop(reload = true) {
    window[disabledKey] = true;
    clearCookies();
    // Discard the loaded Google runtime rather than sending opt-out pings.
    if (loaded && reload && !reloadPending) {
      reloadPending = true;
      location.reload();
    }
  }
  function refresh() {
    const choice = readChoice();
    if (choice === 'granted') start();
    else if (loaded) { stop(); return; }
    else if (production) clearCookies();
    if (banner) banner.hidden = choice !== null;
    if (settings) settings.textContent = 'Datenschutzeinstellungen';
  }
  function select(choice) {
    const saved = saveChoice(choice);
    try { consentChannel?.postMessage('choice-changed'); } catch {}
    if (!saved) {
      stop(false);
      status.textContent = readChoice() === 'granted'
        ? 'Der Browser blockiert das Entfernen der gespeicherten Zustimmung. Analyse ist hier deaktiviert. Bitte löschen Sie die Website-Daten, bevor Sie die Seite erneut öffnen.'
        : 'Die Auswahl konnte nicht gespeichert werden. Analyse bleibt deaktiviert.';
      return;
    }
    refresh();
    settings.focus();
  }
  function control(label, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', action);
    return button;
  }
  if (!analyticsEnabled) {
    // Do not invite consent or create an analytics runtime while collection is paused.
    // Invalidate any historical grant so reactivation requires a fresh opt-in.
    const pause = () => {
      window[disabledKey] = true;
      if (readChoice() === 'granted') invalidateGrant();
      else removeGrantCookie();
      if (production) clearCookies();
    };
    pause();
    window.addEventListener('pageshow', pause);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') pause();
    });
    const notice = document.createElement('a');
    notice.className = 'analytics-consent-settings';
    notice.href = '/datenschutz/';
    notice.textContent = 'Google Analytics vorübergehend deaktiviert';
    (document.querySelector('footer') || document.body).append(notice);
    if (location.pathname.replace(/\/$/, '') === '/datenschutz') {
      const heading = [...document.querySelectorAll('h2')].find(
        node => node.textContent === 'Optionale Reichweitenmessung mit Google Analytics 4'
      );
      if (heading) {
        const statusNotice = document.createElement('p');
        statusNotice.setAttribute('role', 'status');
        statusNotice.textContent = 'Aktueller Status: Google Analytics 4 ist vorübergehend deaktiviert. Es wird kein Google-Analytics-Tag geladen, auch bei einer früher gespeicherten Zustimmung nicht. Beim erneuten Seitenaufruf werden frühere Analytics-Zustimmungen und Analytics-Cookies soweit vom Browser zugelassen entfernt bzw. ungültig gemacht. Die nachfolgenden Hinweise beschreiben die vorgesehene Nutzung nach einer möglichen erneuten Aktivierung; diese erfordert eine neue Einwilligung.';
        heading.after(statusNotice);
      }
    }
    return;
  }
  banner = document.createElement('section');
  banner.className = 'analytics-consent';
  banner.hidden = true;
  banner.setAttribute('aria-labelledby', 'analytics-consent-heading');
  const title = document.createElement('h2');
  title.id = 'analytics-consent-heading';
  title.textContent = 'Optionale Reichweitenmessung';
  const explanation = document.createElement('p');
  explanation.textContent = 'Mit Ihrer Zustimmung messen wir Besuche mit Google Analytics 4, um Modularium zu verbessern. Ohne Zustimmung bleibt die Analyse aus. Die Website ist uneingeschränkt nutzbar. ';
  const privacy = document.createElement('a');
  privacy.href = '/datenschutz/';
  privacy.textContent = 'Datenschutz';
  explanation.append(privacy);
  const actions = document.createElement('div');
  actions.className = 'analytics-consent-actions';
  const reject = control('Ablehnen', () => select('denied'));
  const accept = control('Analyse erlauben', () => select('granted'));
  actions.append(reject, accept);
  status = document.createElement('p');
  status.className = 'analytics-consent-status';
  status.setAttribute('role', 'status');
  banner.append(title, explanation, actions, status);
  settings = control('Datenschutzeinstellungen', () => {
    banner.hidden = false;
    reject.focus();
  });
  settings.className = 'analytics-consent-settings';
  const footer = document.querySelector('footer');
  (footer || document.body).append(settings);
  document.body.append(banner);
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) refresh();
  });
  if (consentChannel) consentChannel.onmessage = refresh;
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refresh();
  });
  refresh();
})();
