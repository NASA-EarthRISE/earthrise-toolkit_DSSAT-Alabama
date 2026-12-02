// Irrigation charts, rendered with Chart.js from the injected JSON data islands.
// Exposed as window.loadIrrigationChart(skin); called by the panel driver after
// the irrigation fragment is injected. `skin` is 'classic' | 'enhanced'.
(function () {
    const charts = {};
    const round = v => Math.round(v);
    const mean = a => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0);
    const read = id => JSON.parse(document.getElementById(id).textContent);

    function destroy() {
        Object.keys(charts).forEach(k => { if (charts[k]) { charts[k].destroy(); charts[k] = null; } });
    }

    function make(id, config) {
        const el = document.getElementById(id);
        if (!el) return;
        charts[id] = new Chart(el, config);
    }

    window.loadIrrigationChart = function (skin) {
        skin = skin || 'enhanced';
        if (typeof Chart === 'undefined') return;
        const pal = skin === 'enhanced'
            ? { rainfed: '#9bd49b', irrigated: '#1a9850', irrMean: '#7b4bd1', precipMean: '#2f80ed' }
            : { rainfed: '#A3D39C', irrigated: '#388E3C', irrMean: '#9B59B6', precipMean: '#4A90E2' };
        const baseOpts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } };

        destroy();

        const categories = read('categories-data');
        const rainfed = read('rainfed-data').map(round);
        const irrigated = read('irrigated-data').map(round);
        make('container', {
            type: 'bar',
            data: { labels: categories, datasets: [
                { label: 'Rainfed', data: rainfed, backgroundColor: pal.rainfed },
                { label: 'Irrigated', data: irrigated, backgroundColor: pal.irrigated }
            ] },
            options: Object.assign({}, baseOpts, {
                scales: { y: { beginAtZero: true, title: { display: true, text: 'Yield (bu/ac)' } } }
            })
        });

        const years = read('years');
        const rainfed_year = read('rainfed-data-year').map(round);
        const irrigated_year = read('irrigated-data-year').map(round);
        make('container_by_year', {
            type: 'bar',
            data: { labels: years, datasets: [
                { label: 'Rainfed', data: rainfed_year, backgroundColor: pal.rainfed },
                { label: 'Irrigated', data: irrigated_year, backgroundColor: pal.irrigated }
            ] },
            options: Object.assign({}, baseOpts, {
                scales: { x: { ticks: { maxTicksLimit: 12 } }, y: { beginAtZero: true, title: { display: true, text: 'Yield (bu/ac)' } } }
            })
        });

        // Enhanced-skin KPI tiles (populated only if present).
        const kpiR = document.getElementById('irrKpiRainfed');
        if (kpiR) {
            const mr = mean(rainfed_year), mi = mean(irrigated_year);
            kpiR.textContent = round(mr) + ' bu/ac';
            document.getElementById('irrKpiIrrigated').textContent = round(mi) + ' bu/ac';
            document.getElementById('irrKpiBenefit').textContent = '+' + round(mi - mr) + ' bu/ac';
        }

        const precip_mean_year = read('precipitation-mean-year').map(round);
        const irrigated_mean_year = read('irrigated-mean-year').map(round);
        make('stacked_year_container', {
            type: 'bar',
            data: { labels: years, datasets: [
                { label: 'Irrigation', data: irrigated_mean_year, backgroundColor: pal.irrMean },
                { label: 'Precipitation', data: precip_mean_year, backgroundColor: pal.precipMean }
            ] },
            options: Object.assign({}, baseOpts, {
                scales: {
                    x: { stacked: true, ticks: { maxTicksLimit: 12 } },
                    y: { stacked: true, beginAtZero: true, title: { display: true, text: 'Total water (in)' } }
                }
            })
        });

        make('donut_means_container', {
            type: 'doughnut',
            data: {
                labels: ['Precipitation', 'Irrigation'],
                datasets: [{ data: [mean(precip_mean_year), mean(irrigated_mean_year)], backgroundColor: [pal.precipMean, pal.irrMean] }]
            },
            options: Object.assign({}, baseOpts, { cutout: '55%' })
        });

        const submit = document.getElementById('irrSubmitBtn');
        if (submit) submit.onclick = function () { window.loadIrrigationChart(skin); };
    };
})();
