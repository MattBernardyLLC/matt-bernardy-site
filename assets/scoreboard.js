// Scoreboard: reads /progress.json and draws one card per metric, plus the build log.
// The agents update progress.json every week. Nothing here needs to change when they do.
(function () {
    var root = document.getElementById('scoreboard');
    var logEl = document.getElementById('buildlog');
    if (!root) return;

    var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    function day(iso) { var p = iso.split('-'); return MONTHS[+p[1] - 1] + ' ' + (+p[2]); }
    function num(n) { return n == null ? null : n >= 10000 ? (n / 1000).toFixed(0) + 'k' : n.toLocaleString('en-US'); }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function weeksBetween(a, b) { return Math.max(1, Math.round((new Date(b) - new Date(a)) / 6048e5)); }

    function chart(m, start, end) {
        var W = 280, H = 84, pad = 2;
        var total = weeksBetween(start, end) + 1;
        var base = m.baseline == null ? 0 : m.baseline;
        var max = Math.max(m.target, base, Math.max.apply(null, m.weeks.map(function (w) { return w.actual || 0; }))) * 1.1 || 1;
        var bw = (W - pad * 2) / total;
        var y = function (v) { return H - 14 - (v / max) * (H - 22); };
        var out = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(m.name) + ' by week against the target">';
        out += '<line x1="0" x2="' + W + '" y1="' + (H - 14) + '" y2="' + (H - 14) + '" class="axis"/>';
        out += '<line x1="' + pad + '" y1="' + y(base) + '" x2="' + (W - pad) + '" y2="' + y(m.target) + '" class="ramp"/>';
        m.weeks.forEach(function (w) {
            if (w.actual == null) return;
            var i = Math.min(total - 1, Math.max(0, Math.round((new Date(w.week) - new Date(start)) / 6048e5)));
            var h = Math.max(2, (H - 14) - y(w.actual));
            out += '<rect x="' + (pad + i * bw + bw * 0.18) + '" y="' + ((H - 14) - h) + '" width="' + (bw * 0.64) + '" height="' + h + '" rx="1.5" class="bar"/>';
        });
        out += '<text x="0" y="' + (H - 2) + '" class="tick">' + day(start) + '</text>';
        out += '<text x="' + W + '" y="' + (H - 2) + '" class="tick" text-anchor="end">' + day(end) + '</text>';
        return out + '</svg>';
    }

    function render(data) {
        var start = data.metrics.reduce(function (s, m) { return m.weeks.length && (!s || m.weeks[0].week < s) ? m.weeks[0].week : s; }, null) || data.updated;
        root.innerHTML = data.metrics.map(function (m) {
            var last = m.weeks.length ? m.weeks[m.weeks.length - 1] : null;
            var now = last && last.actual != null ? last.actual : null;
            var pct = now == null ? 0 : Math.min(100, Math.round((now / m.target) * 100));
            return '<article class="metric">' +
                '<h3>' + esc(m.name) + '</h3>' +
                (m.note ? '<p class="metric-note">' + esc(m.note) + '</p>' : '') +
                '<p class="metric-now">' + (now == null ? '<span class="pending">Counting starts this week</span>' : '<b>' + num(now) + '</b> <span>' + esc(m.unit) + (last ? ', week of ' + day(last.week) : '') + '</span>') + '</p>' +
                '<div class="metric-bar" role="img" aria-label="' + pct + '% of target"><i style="width:' + pct + '%"></i></div>' +
                '<p class="metric-target">Target <b>' + num(m.target) + '</b> ' + esc(m.unit) + ' by ' + day(data.targetDate) +
                (m.baseline != null ? '. Started at ' + num(m.baseline) + '.' : '.') + '</p>' +
                chart(m, start, data.targetDate) +
                '</article>';
        }).join('');
        var stamp = document.getElementById('scoreboard-updated');
        if (stamp) stamp.textContent = 'Updated ' + day(data.updated) + '. Bars are actual weeks; the line is the path to target.';
        if (logEl && data.log) {
            logEl.innerHTML = data.log.map(function (e) {
                return '<li><time datetime="' + esc(e.date) + '">' + day(e.date) + '</time><span>' + esc(e.text) + '</span></li>';
            }).join('');
        }
    }

    fetch('/progress.json', { cache: 'no-cache' })
        .then(function (r) { return r.json(); })
        .then(render)
        .catch(function () { root.innerHTML = '<p class="metric-note">The scoreboard could not load. Try again in a minute.</p>'; });
})();
