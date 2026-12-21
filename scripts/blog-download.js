(function () {
  var forms = document.querySelectorAll('[data-ro-download-form]');
  if (!forms.length) return;

  function resolveMedia(file) {
    if (!file) return '';
    if (/^https?:\/\//i.test(file)) return file;
    var base = (window.BLOG_MEDIA_BASE || '').replace(/\/+$/, '');
    var clean = String(file).replace(/^\/+/, '');
    return base ? base + '/' + clean : '/' + clean;
  }

  function setButtonLabel(button, text) {
    var label = button.querySelector('span');
    if (label) label.textContent = text;
    else button.textContent = text;
  }

  document.querySelectorAll('.pdf-link').forEach(function (link) {
    var file = link.getAttribute('data-media-file') || '';
    var url = resolveMedia(file);
    link.setAttribute('href', url);
    link.setAttribute('download', file.split('/').pop());
  });

  forms.forEach(function (form) {
    var card = form.closest('[data-ro-download-card]');
    if (!card) return;
    var btn = form.querySelector('.submit-btn');
    var status = form.querySelector('.form-status');
    var email = form.querySelector('input[name="email"]');
    var consent = form.querySelector('input[name="consentimiento"]');
    var ready = card.querySelector('.download-ready');
    var link = card.querySelector('.pdf-link');

    form.addEventListener('submit', async function (event) {
      event.preventDefault();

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
        status.className = 'form-status is-error';
        return;
      }

      btn.disabled = true;
      setButtonLabel(btn, 'Enviando');
      status.textContent = '';
      status.className = 'form-status';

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
        card.classList.add('is-ready');
        ready.hidden = false;
        link.focus();
        link.click();
      } catch (err) {
        status.textContent = 'No se pudo registrar el correo. Conviene revisar la conexión e intentar de nuevo.';
        status.className = 'form-status is-error';
        btn.disabled = false;
        setButtonLabel(btn, 'Descargar estudio en PDF');
      }
    });

    email.addEventListener('input', function (event) {
      event.target.setCustomValidity('');
    });
    consent.addEventListener('change', function (event) {
      event.target.setCustomValidity('');
    });
  });
})();
