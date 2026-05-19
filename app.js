// ============================================================
//  ClimaVue — Real-Time Climate Dashboard  (app.js)
// ============================================================

(() => {
    'use strict';

    // ---- State ----
    const state = {
        lat: 28.6139,
        lon: 77.2090,
        cityName: 'New Delhi',
        countryName: 'India',
        useCelsius: true,
        currentLayer: 'wind',
        theme: 'auto', // 'auto' | 'light' | 'dark'
        searchTimeout: null,
        refreshInterval: null,
    };

    // ---- DOM refs ----
    const $ = (id) => document.getElementById(id);

    // ---- Weather code → description + emoji ----
    const WMO = {
        0:  ['Clear sky',           '☀️'],
        1:  ['Mainly clear',        '🌤️'],
        2:  ['Partly cloudy',       '⛅'],
        3:  ['Overcast',            '☁️'],
        45: ['Fog',                 '🌫️'],
        48: ['Depositing rime fog', '🌫️'],
        51: ['Light drizzle',       '🌦️'],
        53: ['Moderate drizzle',    '🌦️'],
        55: ['Dense drizzle',       '🌧️'],
        56: ['Light freezing drizzle','🌧️'],
        57: ['Dense freezing drizzle','🌧️'],
        61: ['Slight rain',         '🌦️'],
        63: ['Moderate rain',       '🌧️'],
        65: ['Heavy rain',          '🌧️'],
        66: ['Light freezing rain',  '🌧️'],
        67: ['Heavy freezing rain',  '🌧️'],
        71: ['Slight snowfall',     '🌨️'],
        73: ['Moderate snowfall',   '🌨️'],
        75: ['Heavy snowfall',      '❄️'],
        77: ['Snow grains',         '❄️'],
        80: ['Slight rain showers', '🌦️'],
        81: ['Moderate rain showers','🌧️'],
        82: ['Violent rain showers','⛈️'],
        85: ['Slight snow showers', '🌨️'],
        86: ['Heavy snow showers',  '🌨️'],
        95: ['Thunderstorm',        '⛈️'],
        96: ['Thunderstorm with slight hail','⛈️'],
        99: ['Thunderstorm with heavy hail','⛈️'],
    };

    function wmoInfo(code) {
        return WMO[code] || ['Unknown', '🌡️'];
    }

    // ---- Temperature conversion helpers ----
    function toF(c) { return (c * 9) / 5 + 32; }
    function displayTemp(c) {
        const v = state.useCelsius ? c : toF(c);
        return Math.round(v);
    }

    // ---- Format helpers ----
    function formatTime(iso) {
        const d = new Date(iso);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    }
    function formatHour(iso) {
        const d = new Date(iso);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    }
    function formatDay(iso) {
        const d = new Date(iso);
        return d.toLocaleDateString([], { weekday: 'short' });
    }
    function formatDate(iso) {
        const d = new Date(iso);
        return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
    function formatFullDate() {
        return new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    }

    // ---- API URLs ----
    function weatherURL() {
        return `https://api.open-meteo.com/v1/forecast?latitude=${state.lat}&longitude=${state.lon}`
            + `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,`
            + `surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m`
            + `&hourly=temperature_2m,weather_code,precipitation_probability,precipitation,`
            + `visibility,uv_index,dew_point_2m`
            + `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,`
            + `precipitation_probability_max,uv_index_max`
            + `&timezone=auto&forecast_days=7`;
    }

    function airQualityURL() {
        return `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${state.lat}&longitude=${state.lon}`
            + `&current=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide`
            + `&timezone=auto`;
    }

    function geocodeURL(name) {
        return `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=6&language=en`;
    }

    // ---- Windy Map ----
    function updateWindyMap() {
        const layerMap = {
            wind: 'wind', rain: 'rain', temp: 'temp',
            clouds: 'clouds', pressure: 'pressure',
        };
        const overlay = layerMap[state.currentLayer] || 'wind';
        const tempUnit = state.useCelsius ? '°C' : '°F';
        const windUnit = state.useCelsius ? 'km/h' : 'mph';
        const src = `https://embed.windy.com/embed.html?type=map&location=coordinates`
            + `&metricRain=mm&metricTemp=${encodeURIComponent(tempUnit)}`
            + `&metricWind=${encodeURIComponent(windUnit)}`
            + `&zoom=7&overlay=${overlay}&product=ecmwf&level=surface`
            + `&lat=${state.lat}&lon=${state.lon}`;
        const iframe = $('windyMap');
        if (iframe) iframe.src = src;
    }

    // ---- Fetch all data ----
    async function fetchAll() {
        showLoading(true);
        try {
            const [weatherRes, aqiRes] = await Promise.all([
                fetch(weatherURL()), fetch(airQualityURL()),
            ]);
            const weather = await weatherRes.json();
            const aqi = await aqiRes.json();
            if (weather.error) throw new Error(weather.reason);
            renderWeather(weather);
            renderAQI(aqi);
            updateWindyMap();
            $('lastUpdated').textContent = new Date().toLocaleTimeString();
        } catch (err) {
            console.error('Fetch error:', err);
        } finally {
            showLoading(false);
        }
    }

    function showLoading(show) {
        const overlay = $('loadingOverlay');
        if (!overlay) return;
        if (show) overlay.classList.remove('hidden');
        else overlay.classList.add('hidden');
    }

    // ---- Render: Current Weather ----
    function renderWeather(data) {
        const cur = data.current;
        const daily = data.daily;
        const hourly = data.hourly;

        // Current
        const [desc, emoji] = wmoInfo(cur.weather_code);
        $('cityName').textContent = state.cityName;
        $('countryName').textContent = state.countryName;
        $('currentDate').textContent = formatFullDate();
        $('tempValue').textContent = displayTemp(cur.temperature_2m);
        $('tempUnit').textContent = state.useCelsius ? '°C' : '°F';
        $('weatherDesc').textContent = desc;
        $('feelsLike').textContent = `Feels like ${displayTemp(cur.apparent_temperature)}°`;
        $('weatherIconLarge').textContent = emoji;
        $('tempHigh').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="m18 15-6-6-6 6"/></svg> ${displayTemp(daily.temperature_2m_max[0])}°`;
        $('tempLow').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="m6 9 6 6 6-6"/></svg> ${displayTemp(daily.temperature_2m_min[0])}°`;

        // Details
        $('windSpeed').textContent = `${Math.round(cur.wind_speed_10m)} km/h`;
        $('humidity').textContent = `${cur.relative_humidity_2m}%`;
        $('pressure').textContent = `${Math.round(cur.surface_pressure)} hPa`;

        // Find current hour index
        const now = new Date();
        let curHourIdx = 0;
        for (let i = 0; i < hourly.time.length; i++) {
            if (new Date(hourly.time[i]) <= now) curHourIdx = i;
        }

        $('visibility').textContent = hourly.visibility
            ? `${(hourly.visibility[curHourIdx] / 1000).toFixed(1)} km` : '-- km';
        $('uvIndex').textContent = hourly.uv_index
            ? Math.round(hourly.uv_index[curHourIdx]) : '--';
        $('dewpoint').textContent = hourly.dew_point_2m
            ? `${displayTemp(hourly.dew_point_2m[curHourIdx])}°` : '--°';

        // Sunrise / Sunset with arc
        renderSunArc(daily.sunrise[0], daily.sunset[0]);

        // Hourly (next 24h)
        renderHourly(hourly, curHourIdx);

        // Daily
        renderDaily(daily);

        // Precipitation chart
        renderPrecipChart(hourly, curHourIdx);

        // Background color hint based on weather
        updateBackground(cur.weather_code);
    }

    // ---- Sun Arc ----
    function renderSunArc(sunriseISO, sunsetISO) {
        const sunrise = new Date(sunriseISO);
        const sunset = new Date(sunsetISO);
        const now = new Date();

        $('sunrise').textContent = sunrise.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
        $('sunset').textContent = sunset.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

        // Arc progress
        const totalDay = sunset - sunrise;
        const elapsed = Math.max(0, Math.min(now - sunrise, totalDay));
        const progress = totalDay > 0 ? elapsed / totalDay : 0;

        const arcPath = $('sunArcPath');
        const sunDot = $('sunDot');
        if (!arcPath || !sunDot) return;

        const totalLen = 252; // approximate arc length
        arcPath.setAttribute('stroke-dasharray', `${progress * totalLen},${totalLen}`);

        // Position dot along arc using quadratic bezier
        const t = Math.max(0, Math.min(progress, 1));
        const x = (1 - t) * (1 - t) * 30 + 2 * (1 - t) * t * 150 + t * t * 270;
        const y = (1 - t) * (1 - t) * 140 + 2 * (1 - t) * t * -20 + t * t * 140;
        sunDot.setAttribute('cx', x);
        sunDot.setAttribute('cy', y);
    }

    // ---- Hourly Forecast ----
    function renderHourly(hourly, curIdx) {
        const container = $('hourlyScroll');
        container.innerHTML = '';
        const count = Math.min(24, hourly.time.length - curIdx);
        for (let i = 0; i < count; i++) {
            const idx = curIdx + i;
            const [, emoji] = wmoInfo(hourly.weather_code[idx]);
            const isCurrent = i === 0;
            const precip = hourly.precipitation_probability?.[idx];
            container.innerHTML += `
                <div class="hourly-item${isCurrent ? ' current' : ''}" style="animation-delay:${i * 30}ms">
                    <div class="hourly-time">${isCurrent ? 'Now' : formatHour(hourly.time[idx])}</div>
                    <div class="hourly-icon">${emoji}</div>
                    <div class="hourly-temp">${displayTemp(hourly.temperature_2m[idx])}°</div>
                    ${precip != null ? `<div class="hourly-precip">💧 ${precip}%</div>` : ''}
                </div>`;
        }
    }

    // ---- Daily Forecast ----
    function renderDaily(daily) {
        const container = $('dailyList');
        container.innerHTML = '';

        // Find min / max across all days for bar scaling
        const allMin = Math.min(...daily.temperature_2m_min);
        const allMax = Math.max(...daily.temperature_2m_max);
        const range = allMax - allMin || 1;

        for (let i = 0; i < daily.time.length; i++) {
            const [, emoji] = wmoInfo(daily.weather_code[i]);
            const lo = daily.temperature_2m_min[i];
            const hi = daily.temperature_2m_max[i];
            const leftPct = ((lo - allMin) / range) * 100;
            const widthPct = ((hi - lo) / range) * 100;
            const precip = daily.precipitation_probability_max?.[i];
            const isToday = i === 0;

            container.innerHTML += `
                <div class="daily-item" style="animation-delay:${i * 60}ms">
                    <div>
                        <div class="daily-day">${isToday ? 'Today' : formatDay(daily.time[i])}</div>
                        <div class="daily-date">${formatDate(daily.time[i])}</div>
                    </div>
                    <div class="daily-icon">${emoji}</div>
                    <div class="daily-temp-bar">
                        <span class="daily-temp-min">${displayTemp(lo)}°</span>
                        <div class="daily-bar-track">
                            <div class="daily-bar-fill" style="left:${leftPct}%;width:${Math.max(widthPct, 5)}%"></div>
                        </div>
                        <span class="daily-temp-max">${displayTemp(hi)}°</span>
                    </div>
                    <div class="daily-precip-chance">
                        ${precip != null ? `💧 ${precip}%` : ''}
                    </div>
                </div>`;
        }
    }

    // ---- Precipitation Chart (next 24h) ----
    function renderPrecipChart(hourly, curIdx) {
        const container = $('precipChart');
        container.innerHTML = '';
        const count = Math.min(24, hourly.time.length - curIdx);
        let maxP = 0;
        for (let i = 0; i < count; i++) {
            const val = hourly.precipitation?.[curIdx + i] || 0;
            if (val > maxP) maxP = val;
        }
        if (maxP === 0) maxP = 1;

        for (let i = 0; i < count; i++) {
            const idx = curIdx + i;
            const val = hourly.precipitation?.[idx] || 0;
            const hPct = Math.max((val / maxP) * 100, 3);
            const hour = new Date(hourly.time[idx]);
            const label = hour.getHours().toString().padStart(2, '0');
            container.innerHTML += `
                <div class="precip-bar-wrapper">
                    ${val > 0 ? `<span class="precip-amount">${val.toFixed(1)}</span>` : ''}
                    <div class="precip-bar" style="height:${hPct}%;animation-delay:${i * 30}ms"></div>
                    <span class="precip-time">${label}</span>
                </div>`;
        }
    }

    // ---- Air Quality ----
    function renderAQI(data) {
        if (!data || !data.current) {
            $('aqiNumber').textContent = '--';
            $('aqiLabel').textContent = 'N/A';
            return;
        }
        const cur = data.current;
        const aqi = cur.us_aqi ?? 0;
        $('aqiNumber').textContent = aqi;

        // Label + color
        let label, color;
        if (aqi <= 50) { label = 'Good'; color = '#22c55e'; }
        else if (aqi <= 100) { label = 'Moderate'; color = '#eab308'; }
        else if (aqi <= 150) { label = 'Unhealthy (SG)'; color = '#f97316'; }
        else if (aqi <= 200) { label = 'Unhealthy'; color = '#ef4444'; }
        else if (aqi <= 300) { label = 'Very Unhealthy'; color = '#7c3aed'; }
        else { label = 'Hazardous'; color = '#991b1b'; }

        const aqiLabelEl = $('aqiLabel');
        aqiLabelEl.textContent = label;
        aqiLabelEl.style.background = `${color}22`;
        aqiLabelEl.style.color = color;
        $('aqiNumber').style.color = color;

        // Arc
        const arcPct = Math.min(aqi / 300, 1);
        const arcEl = $('aqiArc');
        if (arcEl) arcEl.setAttribute('stroke-dasharray', `${arcPct * 252},252`);

        // Dot position
        const aqiDot = $('aqiDot');
        if (aqiDot) {
            const angle = Math.PI + arcPct * Math.PI;
            const cx = 100 + 80 * Math.cos(angle);
            const cy = 100 + 80 * Math.sin(angle);
            aqiDot.setAttribute('cx', cx);
            aqiDot.setAttribute('cy', cy);
            aqiDot.setAttribute('fill', color);
        }

        // Pollutants
        setPollutant('pm25', cur.pm2_5, 75);
        setPollutant('pm10', cur.pm10, 150);
        setPollutant('o3', cur.ozone, 180);
        setPollutant('no2', cur.nitrogen_dioxide, 200);
    }

    function setPollutant(id, val, maxRef) {
        const bar = $(id + 'Bar');
        const valEl = $(id + 'Value');
        if (!bar || !valEl) return;
        const v = val ?? 0;
        valEl.textContent = v.toFixed(1);
        bar.style.width = `${Math.min((v / maxRef) * 100, 100)}%`;
    }

    // ---- Background tint based on weather ----
    function updateBackground(code) {
        const orb1 = document.querySelector('.bg-orb-1');
        const orb2 = document.querySelector('.bg-orb-2');
        if (!orb1 || !orb2) return;
        if (code <= 1) {
            orb1.style.background = '#f59e0b';
            orb2.style.background = '#3b82f6';
        } else if (code <= 3) {
            orb1.style.background = '#6366f1';
            orb2.style.background = '#8b5cf6';
        } else if (code >= 51 && code <= 67) {
            orb1.style.background = '#0ea5e9';
            orb2.style.background = '#1e40af';
        } else if (code >= 71 && code <= 77) {
            orb1.style.background = '#94a3b8';
            orb2.style.background = '#475569';
        } else if (code >= 95) {
            orb1.style.background = '#4338ca';
            orb2.style.background = '#1e1b4b';
        }
    }

    // ---- Search ----
    function initSearch() {
        const input = $('searchInput');
        const results = $('searchResults');

        input.addEventListener('input', () => {
            clearTimeout(state.searchTimeout);
            const q = input.value.trim();
            if (q.length < 2) { results.classList.remove('active'); return; }
            state.searchTimeout = setTimeout(async () => {
                try {
                    const res = await fetch(geocodeURL(q));
                    const data = await res.json();
                    renderSearchResults(data.results || []);
                } catch (e) { console.error(e); }
            }, 350);
        });

        input.addEventListener('focus', () => {
            if (results.children.length) results.classList.add('active');
        });

        document.addEventListener('click', (e) => {
            if (!e.target.closest('.search-container')) results.classList.remove('active');
        });
    }

    function renderSearchResults(items) {
        const results = $('searchResults');
        results.innerHTML = '';
        if (!items.length) { results.classList.remove('active'); return; }
        items.forEach((item) => {
            const div = document.createElement('div');
            div.className = 'search-result-item';
            div.innerHTML = `
                <span class="result-city">${item.name}</span>
                <span class="result-country">${item.admin1 ? item.admin1 + ', ' : ''}${item.country || ''}</span>`;
            div.addEventListener('click', () => {
                state.lat = item.latitude;
                state.lon = item.longitude;
                state.cityName = item.name;
                state.countryName = (item.admin1 ? item.admin1 + ', ' : '') + (item.country || '');
                $('searchInput').value = item.name;
                results.classList.remove('active');
                fetchAll();
            });
            results.appendChild(div);
        });
        results.classList.add('active');
    }

    // ---- Geolocation ----
    function initGeolocation() {
        $('btnLocation').addEventListener('click', () => {
            if (!navigator.geolocation) return alert('Geolocation not supported');
            navigator.geolocation.getCurrentPosition(
                async (pos) => {
                    state.lat = pos.coords.latitude;
                    state.lon = pos.coords.longitude;
                    // Reverse geocode
                    try {
                        const res = await fetch(geocodeURL(`${state.lat.toFixed(2)}`));
                        const data = await res.json();
                        if (data.results?.length) {
                            state.cityName = data.results[0].name;
                            state.countryName = (data.results[0].admin1 ? data.results[0].admin1 + ', ' : '')
                                + (data.results[0].country || '');
                        } else {
                            state.cityName = `${state.lat.toFixed(2)}, ${state.lon.toFixed(2)}`;
                            state.countryName = '';
                        }
                    } catch (e) {
                        state.cityName = `${state.lat.toFixed(2)}, ${state.lon.toFixed(2)}`;
                        state.countryName = '';
                    }
                    fetchAll();
                },
                () => alert('Unable to get location. Please allow location access.'),
            );
        });
    }

    // ---- Unit toggle ----
    function initUnitToggle() {
        $('btnUnitToggle').addEventListener('click', () => {
            state.useCelsius = !state.useCelsius;
            $('btnUnitToggle').querySelector('.unit-label').textContent = state.useCelsius ? '°C' : '°F';
            fetchAll();
        });
    }

    // ---- Refresh ----
    function initRefresh() {
        $('btnRefresh').addEventListener('click', () => fetchAll());
    }

    // ---- Map layer buttons ----
    function initMapLayers() {
        document.querySelectorAll('.map-layer-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.map-layer-btn').forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');
                state.currentLayer = btn.dataset.layer;
                updateWindyMap();
            });
        });
    }

    // ---- Auto-refresh every 10 minutes ----
    function initAutoRefresh() {
        state.refreshInterval = setInterval(fetchAll, 10 * 60 * 1000);
    }

    // ---- Theme system ----
    function initTheme() {
        // Load saved preference
        const saved = localStorage.getItem('climavue-theme');
        if (saved && ['auto', 'light', 'dark'].includes(saved)) {
            state.theme = saved;
        }
        applyTheme();
        updateThemeUI();

        // Listen to OS theme changes for auto mode
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        mq.addEventListener('change', () => {
            if (state.theme === 'auto') applyTheme();
        });

        // Button click
        $('btnThemeToggle').addEventListener('click', cycleTheme);
    }

    function applyTheme() {
        let resolved;
        if (state.theme === 'auto') {
            resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        } else {
            resolved = state.theme;
        }
        document.documentElement.setAttribute('data-theme', resolved);
    }

    function cycleTheme() {
        const order = ['auto', 'light', 'dark'];
        const idx = order.indexOf(state.theme);
        state.theme = order[(idx + 1) % order.length];
        localStorage.setItem('climavue-theme', state.theme);
        applyTheme();
        updateThemeUI();
    }

    function updateThemeUI() {
        const btn = $('btnThemeToggle');
        const iconAuto = btn.querySelector('.theme-icon-auto');
        const iconLight = btn.querySelector('.theme-icon-light');
        const iconDark = btn.querySelector('.theme-icon-dark');
        const label = btn.querySelector('.theme-label');

        iconAuto.style.display = 'none';
        iconLight.style.display = 'none';
        iconDark.style.display = 'none';

        if (state.theme === 'auto') {
            iconAuto.style.display = '';
            label.textContent = 'Auto';
            btn.title = 'Theme: Auto (follows system)';
        } else if (state.theme === 'light') {
            iconLight.style.display = '';
            label.textContent = 'Light';
            btn.title = 'Theme: Light';
        } else {
            iconDark.style.display = '';
            label.textContent = 'Dark';
            btn.title = 'Theme: Dark';
        }
    }

    // ---- Init ----
    function init() {
        initTheme();
        initSearch();
        initGeolocation();
        initUnitToggle();
        initRefresh();
        initMapLayers();
        initAutoRefresh();
        fetchAll();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
