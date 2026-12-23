// What visitors do between landing and saying hello, sent to Google Analytics.
// Loads before the Google tag so it can switch the tag off for visits that aren't real.
// No names, emails or form contents are ever sent. What each event means and how to read it:
// second-brain, areas/business/site-measurement.md
(function () {
    var GA_ID = 'G-9Z0M701VZ7';
    var KEY = 'mb_internal';

    // Our own visits: open /?internal=on once per browser to stop counting it, /?internal=off to undo
    var q = new URLSearchParams(location.search);
    var internal = q.get('internal') === 'on';
    try {
        if (q.get('internal') === 'on') localStorage.setItem(KEY, '1');
        if (q.get('internal') === 'off') localStorage.removeItem(KEY);
        internal = localStorage.getItem(KEY) === '1';
    } catch (e) {}

    // Previews and local copies aren't the live site
    var live = /(^|\.)mattbernardy\.com$/.test(location.hostname);
    // Automated browsers don't count, except launch checks tagged utm_source=test, which reports leave out
    var robot = navigator.webdriver && q.get('utm_source') !== 'test';

    if (internal || !live || robot) {
        window['ga-disable-' + GA_ID] = true;
        return;
    }

    // Each event counts once per page view, so a number is never inflated by repeat clicks
    var sent = {};
    function send(name) {
        if (sent[name] || typeof window.gtag !== 'function') return;
        sent[name] = true;
        window.gtag('event', name);
    }

    document.addEventListener('click', function (e) {
        var link = e.target.closest && e.target.closest('a[href]');
        if (!link) return;
        var href = link.getAttribute('href');
        if (/#contact$/.test(href)) send('say_hello_click');
        else if (/^mailto:/i.test(href)) send('email_click');
    });

    // Fires after the target has stayed on screen for a second, so scrolling past doesn't count
    function whenSeen(el, callback) {
        if (!el || !('IntersectionObserver' in window)) return;
        var timer;
        var io = new IntersectionObserver(function (entries) {
            clearTimeout(timer);
            if (!entries[entries.length - 1].isIntersecting) return;
            timer = setTimeout(function () { io.disconnect(); callback(); }, 1000);
        });
        io.observe(el);
    }

    document.addEventListener('DOMContentLoaded', function () {
        whenSeen(document.querySelector('#track-record .case'), function () { send('work_seen'); });
        whenSeen(document.getElementById('lead-form'), function () { send('contact_seen'); });

        // A post counts as read when someone reaches its last line at least 30 seconds after opening it
        var end = document.querySelector('.article-content > :last-child');
        whenSeen(end, function () {
            setTimeout(function () { send('post_read'); }, Math.max(0, 30000 - performance.now()));
        });
    });
})();
