/*
 * Irrigation economic-analysis tool.
 *
 * DEMO ONLY: every number here is a synthetic placeholder generated in the
 * browser by a mocked Monte-Carlo routine. It is NOT DSSAT output and uses no
 * real economic model. The draws shift with the farm-configuration inputs so
 * the interface feels responsive; do not use these figures for decisions.
 */
(function () {
    const $ = id => document.getElementById(id);

    let currentSkin = 'enhanced';   // 'classic' | 'enhanced'

    const YEARS = 10;
    const DISCOUNT = 0.06;
    const BASE_MARGIN = 420;      // $/ac baseline net margin before pumping/rent
    const DRAWS = 2000;

    // Present-value factor for a 10-year even stream at the discount rate.
    const ANNUITY = (function () {
        let f = 0;
        for (let t = 1; t <= YEARS; t++) f += 1 / Math.pow(1 + DISCOUNT, t);
        return f;
    })();

    function gaussian() {
        let u = 0, v = 0;
        while (u === 0) u = Math.random();
        while (v === 0) v = Math.random();
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }

    function readConfig() {
        const power = document.querySelector('input[name="econPower"]:checked');
        return {
            wellDepth: +$('econWellDepth').value,
            acreage: +$('econAcreage').value,
            power: power ? power.value : 'electric',
            distance: +$('econDistance').value,
            metric: $('econMetric').value
        };
    }

    // One simulated whole-farm NPV for a given mean per-acre margin.
    function drawNpv(c, marginMean) {
        const pumpRate = c.power === 'diesel' ? 0.34 : 0.22;   // $/ac per ft of lift
        const pumping = c.wellDepth * pumpRate;
        const rent = c.metric === 'economic' ? 150 : 0;        // $/ac land rent
        const marginPerAc = marginMean + gaussian() * 80;      // random net margin
        const annualNet = c.acreage * (marginPerAc - pumping - rent);
        const capital = 90000                                  // center-pivot system
            + c.wellDepth * 130                                // well drilling
            + c.distance * (c.power === 'electric' ? 9000 : 1500); // power line / fuel logistics
        return -capital + annualNet * ANNUITY;
    }

    function simulate(c, marginMean, n) {
        const out = new Array(n);
        for (let i = 0; i < n; i++) out[i] = drawNpv(c, marginMean);
        return out;
    }

    function stats(values) {
        const s = [...values].sort((a, b) => a - b);
        const n = s.length;
        const mean = s.reduce((p, q) => p + q, 0) / n;
        const median = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
        return { mean, median, probGt: t => s.filter(v => v > t).length / n };
    }

    function histogram(values, bins) {
        const min = Math.min.apply(null, values);
        const max = Math.max.apply(null, values);
        const w = (max - min) / bins || 1;
        const counts = new Array(bins).fill(0);
        values.forEach(v => {
            let k = Math.floor((v - min) / w);
            if (k >= bins) k = bins - 1;
            if (k < 0) k = 0;
            counts[k]++;
        });
        return counts.map((count, i) => ({ x: (min + w * (i + 0.5)) / 1000, y: count }));
    }

    const fmtUsd = v => {
        const sign = v < 0 ? '-' : '';
        const a = Math.abs(v);
        if (a >= 1000) return sign + '$' + (a / 1000).toFixed(a >= 100000 ? 0 : 1) + 'k';
        return sign + '$' + a.toFixed(0);
    };
    const fmtPct = v => (v * 100).toFixed(0) + '%';

    // Vertical mean/median markers on a linear x-axis chart.
    const vLines = {
        id: 'vLines',
        afterDraw(chart, args, opts) {
            const lines = opts.lines || [];
            const x = chart.scales.x;
            const { top, bottom } = chart.chartArea;
            const ctx = chart.ctx;
            lines.forEach((l, i) => {
                const px = x.getPixelForValue(l.value);
                if (px == null || isNaN(px)) return;
                ctx.save();
                ctx.beginPath();
                ctx.moveTo(px, top);
                ctx.lineTo(px, bottom);
                ctx.lineWidth = 2;
                ctx.strokeStyle = l.color;
                if (l.dash) ctx.setLineDash(l.dash);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = l.color;
                ctx.font = 'bold 11px sans-serif';
                ctx.textAlign = 'left';
                ctx.fillText(l.label, px + 4, top + 12 + i * 14);
                ctx.restore();
            });
        }
    };

    let histChart = null;
    let scenChart = null;
    let registered = false;

    const SCENARIOS = [
        { name: 'Dry year', mult: 0.80, color: '#d7191c' },
        { name: 'Below average', mult: 0.92, color: '#fdae61' },
        { name: 'Normal', mult: 1.00, color: '#ffffbf' },
        { name: 'Favorable', mult: 1.10, color: '#a6d96a' },
        { name: 'Wet year', mult: 1.18, color: '#1a9641' }
    ];

    function run() {
        const c = readConfig();
        const npv = simulate(c, BASE_MARGIN, DRAWS);
        const st = stats(npv);

        $('econMeanNpv').textContent = fmtUsd(st.mean);
        $('econMedianNpv').textContent = fmtUsd(st.median);
        $('econProb0').textContent = fmtPct(st.probGt(0));
        $('econProb50').textContent = fmtPct(st.probGt(50000));

        const metricLabel = c.metric === 'economic' ? 'economic, incl. land rent' : 'accounting, excl. land rent';

        const barColor = currentSkin === 'enhanced' ? '#2f80ed' : '#4A90E2';
        if (histChart) histChart.destroy();
        histChart = new Chart($('econNpvHist'), {
            type: 'bar',
            data: { datasets: [{ label: 'Simulations', data: histogram(npv, 24), backgroundColor: barColor }] },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                parsing: false,
                plugins: {
                    legend: { display: false },
                    title: { display: true, text: 'Distribution of net present value (' + metricLabel + ')' },
                    vLines: {
                        lines: [
                            { value: st.mean / 1000, color: '#d7191c', label: 'Mean ' + fmtUsd(st.mean) },
                            { value: st.median / 1000, color: '#1a9641', dash: [6, 4], label: 'Median ' + fmtUsd(st.median) }
                        ]
                    }
                },
                scales: {
                    x: { type: 'linear', title: { display: true, text: 'Net present value ($ thousands)' } },
                    y: { beginAtZero: true, title: { display: true, text: 'Number of simulations' } }
                }
            }
        });

        // Mean NPV of the profitable (NPV > 0) outcomes under each season scenario.
        const scenMeans = SCENARIOS.map(s => {
            const sim = simulate(c, BASE_MARGIN * s.mult, 1500);
            const profit = sim.filter(v => v > 0);
            return profit.length ? profit.reduce((p, q) => p + q, 0) / profit.length / 1000 : 0;
        });

        if (scenChart) scenChart.destroy();
        scenChart = new Chart($('econScenario'), {
            type: 'bar',
            data: {
                labels: SCENARIOS.map(s => s.name),
                datasets: [{
                    label: 'Mean NPV of profitable outcomes',
                    data: scenMeans,
                    backgroundColor: SCENARIOS.map(s => s.color),
                    borderColor: '#888',
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    title: { display: true, text: 'Profitability of profitable irrigation by scenario' },
                    tooltip: { callbacks: { label: ctx => ' ' + fmtUsd(ctx.parsed.y * 1000) } }
                },
                scales: {
                    y: { beginAtZero: true, title: { display: true, text: 'Mean NPV when profitable ($k)' } },
                    x: { title: { display: true, text: 'Season scenario' } }
                }
            }
        });
    }

    let wired = false;

    // Public entry point — called by the panel driver when the Economic tab is
    // shown (and on skin toggle). Safe to call repeatedly.
    window.initEconTool = function (opts) {
        opts = opts || {};
        if (opts.skin) currentSkin = opts.skin;
        const wd = $('econWellDepth');
        if (!wd || typeof Chart === 'undefined') return;   // econ markup not present
        if (!registered) { Chart.register(vLines); registered = true; }
        if (!wired) {
            wd.addEventListener('input', () => { $('econWellDepthVal').textContent = wd.value; });
            $('econRunBtn').addEventListener('click', run);
            wired = true;
        }
        run();
    };
})();
