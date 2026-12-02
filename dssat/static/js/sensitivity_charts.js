// Sensitivity charts rendered with Chart.js, mimicking the original DSSAT look:
//  - a "distribution column" of 5 probability-shaded floating bars with
//    simulation-average + reference min/max markers on top;
//  - grouped stress bars across crop development stages (dynamic y-scale);
//  - each "Run experiment" appends a new column / stress series.
// Exposed: window.initSensitivityCharts(skin), window.addSensitivityExperiment(resp),
//          window.clearSensitivityExperiments().
(function () {
    const SENS = { forecastYield: null, forecastStress: null, expYield: null, expWater: null, expNitro: null, stages: [], nExp: 0 };
    const EXP_COLORS = ['#2f80ed', '#1a9850', '#e0a500', '#9B59B6', '#d7643c', '#17a2b8', '#6c757d'];

    function greens(t) {
        t = Math.max(0, Math.min(1, t));
        const c0 = [229, 245, 224], c1 = [0, 68, 27];
        return 'rgb(' + Math.round(c0[0] + (c1[0] - c0[0]) * t) + ',' +
            Math.round(c0[1] + (c1[1] - c0[1]) * t) + ',' +
            Math.round(c0[2] + (c1[2] - c0[2]) * t) + ')';
    }
    function read(id) { const el = document.getElementById(id); return el ? JSON.parse(el.textContent) : null; }
    function destroy(key) { if (SENS[key]) { SENS[key].destroy(); SENS[key] = null; } }
    function num(v) { return (v && typeof v === 'object') ? v.y : v; }          // stress data points are {y: value}
    // Dynamic max for stress axes: scale to the data but never tighter than 0–25%.
    function dynMax(vals) { let m = 0; vals.forEach(function (v) { v = num(v); if (typeof v === 'number' && v > m) m = v; }); return Math.max(25, Math.ceil(m * 1.1)); }

    // 5 non-grouped floating bars ([low, high]) forming one column at each category.
    function binDatasets() {
        return [0, 1, 2, 3, 4].map(function () {
            return { label: '', data: [], backgroundColor: [], grouped: false, categoryPercentage: 0.8, barPercentage: 0.95 };
        });
    }

    window.initSensitivityCharts = function (skin) {
        if (typeof Chart === 'undefined') return;
        const yd = read('sens-yield-data');
        const sd = read('sens-stress-data');
        SENS.stages = (sd && sd.stages) || [];
        SENS.nExp = 0;

        // ---- Forecast yield distribution column ----
        if (yd) {
            destroy('forecastYield');
            const binsDs = binDatasets();
            yd.dist.forEach(function (b, i) {
                binsDs[i].data = [[b.low, b.high]];
                binsDs[i].backgroundColor = [greens(b.p / 0.35)];
            });
            const markers = [
                { type: 'line', label: 'Sim. average', data: [yd.mean], showLine: false, pointStyle: 'rect', pointRadius: 8,
                  backgroundColor: '#ffffff', borderColor: '#000', pointBackgroundColor: '#fff', pointBorderColor: '#000', pointBorderWidth: 2 }
            ];
            if (yd.refs) {
                markers.push({ type: 'line', label: 'Ref. min', data: [yd.refs.min], showLine: false, pointStyle: 'triangle', pointRadius: 9,
                    backgroundColor: '#111', borderColor: '#111', pointBackgroundColor: '#111', pointBorderColor: '#111' });
                markers.push({ type: 'line', label: 'Ref. max', data: [yd.refs.max], showLine: false, pointStyle: 'triangle', pointRotation: 180, pointRadius: 9,
                    backgroundColor: '#111', borderColor: '#111', pointBackgroundColor: '#111', pointBorderColor: '#111' });
            }
            SENS.forecastYield = new Chart(document.getElementById('forecast_chart'), {
                type: 'bar',
                data: { labels: ['Forecast'], datasets: binsDs.concat(markers) },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: {
                        legend: { labels: { usePointStyle: true, filter: function (i) { return !!i.text; } } },
                        tooltip: { callbacks: { label: function (c) {
                            if (c.dataset.type === 'line') return c.dataset.label + ': ' + c.parsed.y + ' t/ha';
                            const b = yd.dist[c.datasetIndex];
                            return b ? (b.low + '–' + b.high + ' t/ha (' + Math.round(b.p * 100) + '%)') : '';
                        } } }
                    },
                    scales: { y: { beginAtZero: false, title: { display: true, text: 'Yield (t/ha)' } } }
                }
            });
        }

        // ---- Forecast stress (grouped bars, dynamic scale) ----
        if (sd) {
            destroy('forecastStress');
            SENS.forecastStress = new Chart(document.getElementById('forecast_stress_chart'), {
                type: 'bar',
                data: { labels: sd.stages, datasets: [
                    { label: 'Water stress', data: sd.water, backgroundColor: '#2f80ed' },
                    { label: 'Nitrogen stress', data: sd.nitrogen, backgroundColor: '#8a5a2b' }
                ] },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { position: 'bottom' } },
                    scales: { y: { beginAtZero: true, max: dynMax(sd.water.concat(sd.nitrogen)), title: { display: true, text: 'Stress (%)' } } }
                }
            });
        }

        // ---- Experiment charts (appended to by runs) ----
        destroy('expYield');
        SENS.expYield = new Chart(document.getElementById('column_chart'), {
            type: 'bar',
            data: { labels: [], datasets: binDatasets() },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { const v = c.raw; return v ? v[0] + '–' + v[1] + ' t/ha' : ''; } } } },
                scales: { y: { beginAtZero: false, title: { display: true, text: 'Yield (t/ha)' } } }
            }
        });
        function stressChart(id) {
            return new Chart(document.getElementById(id), {
                type: 'bar',
                data: { labels: SENS.stages, datasets: [] },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { position: 'bottom' } },
                    scales: { y: { beginAtZero: true, max: 25, title: { display: true, text: 'Stress (%)' } } }
                }
            });
        }
        destroy('expWater'); SENS.expWater = stressChart('stress_chart_water');
        destroy('expNitro'); SENS.expNitro = stressChart('stress_chart_nitrogen');
    };

    function refreshStressMax(chart) {
        const all = [];
        chart.data.datasets.forEach(function (d) { d.data.forEach(function (v) { all.push(num(v)); }); });
        chart.options.scales.y.max = dynMax(all);
    }

    window.addSensitivityExperiment = function (resp) {
        SENS.nExp += 1;
        const name = 'Exp ' + SENS.nExp;
        const color = EXP_COLORS[(SENS.nExp - 1) % EXP_COLORS.length];

        // Experiment yield column — floating bars, colored by the server-provided bin color.
        if (SENS.expYield && resp.rdata && resp.rdata.data) {
            const bins = resp.rdata.data;
            SENS.expYield.data.labels.push(name);
            SENS.expYield.data.datasets.forEach(function (ds, n) {
                const b = bins[n];
                ds.data.push(b ? [b.low, b.high] : null);
                ds.backgroundColor.push((b && b.color) || greens(0.5));
            });
            SENS.expYield.resize(); SENS.expYield.update();
        }

        // Experiment stress series — stress data points are {y: value}; map to numbers.
        function addStress(chart, series) {
            if (!chart || !series || !series.data) return;
            chart.data.datasets.push({ label: name, data: series.data.map(num), backgroundColor: color });
            refreshStressMax(chart);
            chart.resize(); chart.update();
        }
        addStress(SENS.expWater, resp.stress_chart_water);
        addStress(SENS.expNitro, resp.stress_chart_nitrogen);
    };

    window.clearSensitivityExperiments = function () {
        SENS.nExp = 0;
        if (SENS.expYield) {
            SENS.expYield.data.labels = [];
            SENS.expYield.data.datasets.forEach(function (d) { d.data = []; d.backgroundColor = []; });
            SENS.expYield.update();
        }
        [SENS.expWater, SENS.expNitro].forEach(function (c) { if (c) { c.data.datasets = []; c.options.scales.y.max = 25; c.update(); } });
    };
})();
