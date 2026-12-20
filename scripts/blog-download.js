(function () {
  var form = document.getElementById('download-form');
  if (!form) return;

  function resolveMedia(file) {
    if (!file) return '';
    if (/^https?:\/\//i.test(file)) return file;
    var base = (window.BLOG_MEDIA_BASE || '').replace(/\/+$/, '');
    var clean = String(file).replace(/^\/+/, '');
    return base ? base + '/' + clean : '/' + clean;
  }

  var link = document.getElementById('pdf-link');
  if (link) {
    var file = link.getAttribute('data-media-file') || '';
    var url = resolveMedia(file);
    link.setAttribute('href', url);
    link.setAttribute('download', file.split('/').pop());
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    var btn = document.getElementById('submit-btn');
    var status = document.getElementById('form-status');
    var email = document.getElementById('email');
    var consent = document.getElementById('consentimiento');

    var emailValue = email.value.trim();
    email.setCustomValidity('');
    if (!emailValue) {
      email.setCustomValidity('Falta un correo electrónico.');
    } else if (!email.validity.valid) {
      email.setCustomValidity('El correo no tiene un formato válido.');
    }
    consent.setCustomValidity(consent.checked
      ? ''
      : 'Falta marcar la casilla de comunicaciones comerciales.');
    if (!form.reportValidity()) return;

    if (form.botcheck && form.botcheck.checked) {
      status.textContent = 'No se pudo registrar el correo. Conviene revisar los datos e intentar de nuevo.';
      status.className = 'is-error';
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Enviando';
    status.textContent = '';
    status.className = '';

    try {
      var res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form)))
      });
      var data = {};
      try { data = await res.json(); } catch (parseErr) { data = {}; }
      if (!res.ok || !data.success) throw new Error('submit-failed');
      form.hidden = true;
      var ready = document.getElementById('download-ready');
      document.getElementById('download-card').classList.add('is-ready');
      ready.hidden = false;
      link.focus();
      link.click();
    } catch (err) {
      status.textContent = 'No se pudo registrar el correo. Conviene revisar la conexión e intentar de nuevo.';
      status.className = 'is-error';
      btn.disabled = false;
      btn.textContent = 'Descargar estudio en PDF';
    }
  });

  document.getElementById('email').addEventListener('input', function (event) {
    event.target.setCustomValidity('');
  });
  document.getElementById('consentimiento').addEventListener('change', function (event) {
    event.target.setCustomValidity('');
  });
})();
