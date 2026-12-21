(function () {
  var SITE_ORIGIN = 'https://vmatus.com';

  function normalizePermalink(raw) {
    if (!raw) {
      var canonical = document.querySelector('link[rel="canonical"]');
      if (canonical && canonical.href) raw = canonical.href;
    }
    if (!raw) {
      var p = window.location.pathname || '/';
      return SITE_ORIGIN + p + (window.location.hash || '');
    }
    try {
      var u = new URL(raw, SITE_ORIGIN);
      return SITE_ORIGIN + u.pathname + u.search + u.hash;
    } catch (e) {
      var clean = String(raw).replace(/^\/+/, '');
      return SITE_ORIGIN + '/' + clean;
    }
  }

  function copyFallback(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }

  function flashCopied(btn) {
    var label = btn.querySelector('[data-share-label]');
    if (!label) return;
    if (!btn.dataset.origLabel) btn.dataset.origLabel = label.textContent;
    var isEs = document.documentElement.lang === 'es';
    label.textContent = isEs ? 'Enlace copiado' : 'Link copied';
    btn.classList.add('is-copied');
    clearTimeout(btn._shareTimer);
    btn._shareTimer = setTimeout(function () {
      label.textContent = btn.dataset.origLabel;
      btn.classList.remove('is-copied');
    }, 1800);
  }

  function share(btn) {
    var url = normalizePermalink(btn.getAttribute('data-share-url'));
    var title = btn.getAttribute('data-share-title') || document.title;

    if (navigator.share) {
      navigator.share({ title: title, url: url }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(function () { flashCopied(btn); }, function () {
            copyFallback(url);
            flashCopied(btn);
          });
        } else {
          copyFallback(url);
          flashCopied(btn);
        }
      });
      return;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { flashCopied(btn); }, function () {
        copyFallback(url);
        flashCopied(btn);
      });
    } else {
      copyFallback(url);
      flashCopied(btn);
    }
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-share-btn]');
    if (!btn) return;
    e.preventDefault();
    share(btn);
  });

  window.sharePermalink = share;
})();
