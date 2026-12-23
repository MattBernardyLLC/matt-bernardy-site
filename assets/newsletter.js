// Newsletter signup. Posts to the same Google script as the contact form, marked form=newsletter.
(function () {
    var ENDPOINT = 'https://script.google.com/macros/s/AKfycbyoqi7eV_yTuODni_ovP4_5mh0Wd1tVbU8LC8mOUWJK9CVFJGNL0cUyqZxvOWas7mY/exec';
    var forms = document.querySelectorAll('form[data-newsletter]');
    if (!forms.length) return;

    // Same session attribution record the contact form keeps
    function firstTouch() {
        if (window.mbAttribution && typeof window.mbAttribution.resolve === 'function') {
            return window.mbAttribution.resolve();
        }
        var touch = null;
        try { touch = JSON.parse(sessionStorage.getItem('mb_first_touch')); } catch (e) {}
        var q = new URLSearchParams(location.search);
        var urlSource = q.get('utm_source');
        var urlMedium = q.get('utm_medium');
        var urlCampaign = q.get('utm_campaign');
        var hasUrlUtm = !!(urlSource || urlMedium || urlCampaign);
        var ref = document.referrer || '';
        var refHost = '';
        try { refHost = ref ? new URL(ref).hostname.replace(/^www\./, '') : ''; } catch (e) {}
        if (!touch) {
            touch = {
                source: urlSource || refHost || 'direct',
                medium: urlMedium || (refHost ? 'referral' : 'none'),
                campaign: urlCampaign || '',
                referrer: ref,
                landing: location.pathname
            };
        } else if (hasUrlUtm) {
            if (urlSource) touch.source = urlSource;
            if (urlMedium) touch.medium = urlMedium;
            if (urlCampaign) touch.campaign = urlCampaign;
        }
        try { sessionStorage.setItem('mb_first_touch', JSON.stringify(touch)); } catch (e) {}
        return touch;
    }
    var touch = firstTouch();

    forms.forEach(function (form) {
        var input = form.querySelector('input[type="email"]');
        var trap = form.querySelector('input[name="botcheck"]');
        var button = form.querySelector('button');
        var status = form.querySelector('.news-status');
        form.addEventListener('submit', function (ev) {
            ev.preventDefault();
            status.className = 'news-status';
            var email = (input.value || '').trim();
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
                status.textContent = 'Enter an email address like you@company.com.';
                status.classList.add('err');
                input.focus();
                return;
            }
            button.disabled = true;
            button.textContent = 'Subscribing';
            var body = {
                form: 'newsletter',
                email: email,
                botcheck: trap && trap.checked ? 'on' : '',
                source: touch.source || '',
                medium: touch.medium || '',
                campaign: touch.campaign || '',
                referrer: touch.referrer || '',
                landing_page: touch.landing || '',
                page: location.pathname,
            };
            fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', body: JSON.stringify(body) })
                .then(function (r) { return r.json(); })
                .then(function (res) {
                    if (!res || !res.success) throw new Error('not saved');
                    form.classList.add('done');
                    status.textContent = "You're in. I'll send the next one when there's something worth your time.";
                    status.classList.add('ok');
                    if (typeof gtag === 'function') gtag('event', 'sign_up', { method: 'newsletter', page_path: location.pathname });
                })
                .catch(function () {
                    status.textContent = "That didn't go through. Try again, or email hello@mattbernardy.com.";
                    status.classList.add('err');
                    button.disabled = false;
                    button.textContent = 'Subscribe';
                });
        });
    });
})();
