// Persist landing attribution for the session. URL UTM params win when present;
// otherwise later pages reuse the stored values for the lead form and GA4.
(function () {
    var KEY = 'mb_first_touch';

    function readStored() {
        try { return JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { return null; }
    }

    function writeStored(touch) {
        try { sessionStorage.setItem(KEY, JSON.stringify(touch)); } catch (e) {}
    }

    function referrerHost(ref) {
        try { return ref ? new URL(ref).hostname.replace(/^www\./, '') : ''; } catch (e) { return ''; }
    }

    function resolve() {
        var q = new URLSearchParams(window.location.search);
        var urlSource = q.get('utm_source');
        var urlMedium = q.get('utm_medium');
        var urlCampaign = q.get('utm_campaign');
        var hasUrlUtm = !!(urlSource || urlMedium || urlCampaign);
        var stored = readStored();
        var ref = document.referrer || '';
        var host = referrerHost(ref);
        var touch;

        if (!stored) {
            touch = {
                source: urlSource || host || 'direct',
                medium: urlMedium || (host ? 'referral' : 'none'),
                campaign: urlCampaign || '',
                referrer: ref,
                landing: window.location.pathname
            };
        } else {
            touch = {
                source: stored.source || 'direct',
                medium: stored.medium || 'none',
                campaign: stored.campaign || '',
                referrer: stored.referrer || '',
                landing: stored.landing || window.location.pathname
            };
            if (hasUrlUtm) {
                if (urlSource) touch.source = urlSource;
                if (urlMedium) touch.medium = urlMedium;
                if (urlCampaign) touch.campaign = urlCampaign;
            }
        }

        writeStored(touch);
        return touch;
    }

    window.mbAttribution = { resolve: resolve };
    resolve();
})();
