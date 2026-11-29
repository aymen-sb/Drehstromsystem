import { useEffect, useState } from 'react';

// React zeigt die Daten an. Berechnet wird alles mit Python.
const API_BASE = 'http://127.0.0.1:8000/api';
const API = `${API_BASE}/simulate`;
const COLORS = ['#77aff8', '#f3a477', '#79c9ae'];
const INITIAL = { voltage_rms: 230, frequency: 50, resistance: 20, reactance: 10 };

function format(value, decimals = 1) {
  return value.toLocaleString('de-DE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

// Position des Mauszeigers für den Lichtreflex auf Buttons.
function moveLight(event) {
  const button = event.currentTarget;
  const rect = button.getBoundingClientRect();
  button.style.setProperty('--light-x', `${event.clientX - rect.left}px`);
  button.style.setProperty('--light-y', `${event.clientY - rect.top}px`);
}

function Slider({ label, unit, value, min, max, step = 1, onChange }) {
  return (
    <label className="slider-field">
      <span className="slider-title">
        <span>{label}</span>
        <strong>{value} {unit}</strong>
      </span>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(event) => onChange(Number(event.target.value))} />
      <span className="slider-limits">
        <span>{min} {unit}</span>
        <span>{max} {unit}</span>
      </span>
    </label>
  );
}

function SignalChart({ times, signals, unit }) {
  const width = 660;
  const height = 235;
  const left = 44;
  const right = 645;
  const top = 18;
  const bottom = 190;
  const maxTime = times[times.length - 1];
  const peak = Math.max(1, ...signals.flat().map(Math.abs));
  const x = (t) => left + (t / maxTime) * (right - left);
  const y = (value) => (top + bottom) / 2 - (value / peak) * (bottom - top) * 0.44;
  const points = (signal) => signal.map((v, i) => `${x(times[i])},${y(v)}`).join(' ');

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Sinusverläufe in ${unit}`}>
        {[-1, -0.5, 0, 0.5, 1].map((tick) => (
          <g key={tick}>
            <line x1={left} x2={right} y1={y(tick * peak)} y2={y(tick * peak)} className="grid-line" />
            <text x={left - 8} y={y(tick * peak) + 4} textAnchor="end" className="axis-label">
              {format(tick * peak, 0)}
            </text>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
          <g key={tick}>
            <line x1={x(tick * maxTime)} x2={x(tick * maxTime)} y1={top} y2={bottom} className="grid-line" />
            <text x={x(tick * maxTime)} y="215" textAnchor="middle" className="axis-label">
              {format(tick * maxTime, 0)}
            </text>
          </g>
        ))}
        {signals.map((signal, i) => (
          <polyline key={i} points={points(signal)} fill="none" stroke={COLORS[i]}
            strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        ))}
        <text x="6" y="12" className="axis-label">{unit}</text>
        <text x="645" y="230" textAnchor="end" className="axis-label">t / ms</text>
      </svg>
      <div className="legend">
        {COLORS.map((color, i) => (
          <span key={i}><i style={{ background: color }} /> L{i + 1}</span>
        ))}
      </div>
    </div>
  );
}

function PhasorChart({ phasors }) {
  const center = 135;
  const radius = 100;
  const maxU = Math.max(...phasors.U.map((p) => Math.hypot(p.re, p.im)));
  const maxI = Math.max(...phasors.I.map((p) => Math.hypot(p.re, p.im)));
  const point = (p, max, factor = 1) => ({
    x: center + p.re / max * radius * factor,
    y: center - p.im / max * radius * factor,
  });

  return (
    <div className="phasor">
      <svg viewBox="0 0 270 270" role="img" aria-label="Zeigerdiagramm der Spannungen und Ströme">
        <circle cx={center} cy={center} r={radius} fill="none" className="grid-line" />
        <line x1="20" x2="250" y1={center} y2={center} className="axis-line" />
        <line x1={center} x2={center} y1="20" y2="250" className="axis-line" />
        <text x="247" y="128" className="axis-label">Re</text>
        <text x="141" y="21" className="axis-label">Im</text>
        {phasors.I.map((p, i) => {
          const end = point(p, maxI, 0.75);
          return <line key={`i${i}`} x1={center} y1={center} x2={end.x} y2={end.y}
            stroke={COLORS[i]} strokeWidth="2.3" strokeDasharray="5 5" />;
        })}
        {phasors.U.map((p, i) => {
          const end = point(p, maxU);
          return (
            <g key={`u${i}`}>
              <line x1={center} y1={center} x2={end.x} y2={end.y}
                stroke={COLORS[i]} strokeWidth="2.8" />
              <circle cx={end.x} cy={end.y} r="3.6" fill={COLORS[i]} />
              <text x={end.x + (end.x >= center ? 6 : -16)} y={end.y - 7}
                fill={COLORS[i]} fontSize="11">U{i + 1}</text>
            </g>
          );
        })}
        <circle cx={center} cy={center} r="3.3" fill="#b8bdc4" />
      </svg>
    </div>
  );
}

export default function App() {
  const [params, setParams] = useState(INITIAL);
  const [result, setResult] = useState(null);
  const [phase, setPhase] = useState(0);
  const [running, setRunning] = useState(true);

  // Wie in Simulation.py: 15 Grad pro Sekunde.
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setPhase((old) => (old + 15) % 360), 1000);
    return () => clearInterval(timer);
  }, [running]);
  const [error, setError] = useState('');
  const [mqtt, setMqtt] = useState({ state: 'offline', connected: false });
  const [mqttBusy, setMqttBusy] = useState(false);
  const [mqttError, setMqttError] = useState('');

  // Verbindung und letzte MQTT-Nachricht regelmäßig abfragen.
  useEffect(() => {
    let active = true;
    async function refreshStatus() {
      try {
        const response = await fetch(`${API_BASE}/mqtt/status`);
        if (!response.ok) return;
        const data = await response.json();
        if (active) setMqtt(data);
      } catch {
        if (active) setMqtt({ state: 'offline', connected: false });
      }
    }
    refreshStatus();
    const interval = setInterval(refreshStatus, 2000);
    return () => { active = false; clearInterval(interval); };
  }, []);

  async function toggleMqtt() {
    setMqttBusy(true);
    setMqttError('');
    try {
      const action = mqtt.state === 'offline' ? 'connect' : 'disconnect';
      const response = await fetch(`${API_BASE}/mqtt/${action}`, { method: 'POST' });
      if (!response.ok) throw new Error('MQTT konnte nicht umgeschaltet werden.');
      setMqtt(await response.json());
    } catch (err) {
      setMqttError(err.message);
    } finally {
      setMqttBusy(false);
    }
  }

  // Bei Änderungen der Regler oder des Winkels neu mit Python berechnen.
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const values = { ...params, phase_deg: phase };
        const query = new URLSearchParams(values).toString();
        const response = await fetch(`${API}?${query}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Berechnung fehlgeschlagen');
        const data = await response.json();
        if (controller.signal.aborted) return;
        setResult(data);
        setError('');
        if (mqtt.connected) {
          // Das Backend sendet R/X und die berechneten Zeiger über MQTT.
          try {
            const sent = await fetch(`${API_BASE}/mqtt/publish`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(values),
              signal: controller.signal,
            });
            if (!sent.ok) setMqttError('MQTT-Senden fehlgeschlagen. Prüfe die Broker-Verbindung.');
            else setMqttError('');
          } catch (mqttErr) {
            if (mqttErr.name !== 'AbortError') setMqttError('MQTT-Senden fehlgeschlagen.');
          }
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError('Die Python-API ist nicht erreichbar. Bitte starte das Backend auf Port 8000.');
          setResult(null);
        }
      }
    }, 100);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [params, phase, mqtt.connected]);

  const change = (key, value) => setParams((old) => ({ ...old, [key]: value }));
  const metrics = result?.metrics;

  return (
    <div className="page">
      <header className="site-header">
        <div className="header-text">
          <h1>Drehstromsystem <span className="header-tilde">∿</span></h1>
        </div>
        <div className="header-info">
        </div>
      </header>

      <div className="layout">
        <div className="side-column">
        <aside className="panel settings">
          <div className="panel-heading">
            <h2>Parameter</h2>
            <button type="button" className="reset-button" onPointerMove={moveLight} onClick={() => { setParams({ ...INITIAL }); setPhase(0); }}>
              Zurücksetzen
            </button>
          </div>
          <Slider label="Strangspannung U" unit="V" value={params.voltage_rms}
            min={100} max={400} step={10} onChange={(v) => change('voltage_rms', v)} />
          <Slider label="Frequenz f" unit="Hz" value={params.frequency}
            min={10} max={100} step={5} onChange={(v) => change('frequency', v)} />
          <Slider label="Widerstand R" unit="Ω" value={params.resistance}
            min={1} max={100} onChange={(v) => change('resistance', v)} />
          <Slider label="Reaktanz X" unit="Ω" value={params.reactance}
            min={-100} max={100} onChange={(v) => change('reactance', v)} />
          <div className="animation-controls">
            <button type="button" className="reset-button" onPointerMove={moveLight}
              onClick={() => setRunning((old) => !old)}>
              {running ? 'Pause' : 'Start'}
            </button>
            <span>φ₀ = {result?.phase_deg ?? 0}°</span>
          </div>
          <p className="hint">
            Impedanz pro Strang: <strong>Z = R + jX</strong><br />
          </p>
          <div className={`status ${error ? 'offline' : 'online'}`}>
            <span className="status-dot" />
            {error ? 'Python-API nicht verbunden' : result ? 'Python-API verbunden' : 'Verbinde mit Python …'}
          </div>
        </aside>

        <section className="panel mqtt-panel">
          <div className="panel-heading"><h2>MQTT</h2></div>
          <div className={`status mqtt-connection ${mqtt.connected ? 'online' : 'offline'}`}>
            <span className="status-dot" />
            {mqtt.connected ? 'Mit Broker verbunden'
              : mqtt.state === 'connecting' ? 'Verbinde mit Broker …' : 'Nicht verbunden'}
          </div>
          <button type="button" className="reset-button mqtt-button" onPointerMove={moveLight} onClick={toggleMqtt} disabled={mqttBusy}>
            {mqtt.state === 'offline' ? 'MQTT verbinden' : 'MQTT trennen'}
          </button>
          {mqttError && <p className="mqtt-error">{mqttError}</p>}
          {mqtt.error && <p className="mqtt-error">{mqtt.error}</p>}
          <p className="mqtt-description">
          
          
          </p>
          <div className="mqtt-info">
            <p><strong>Broker:</strong> {mqtt.broker || 'test.mosquitto.org'}</p>
            <p><strong>Senden:</strong> {mqtt.topic_z || '…/z'}</p>
            <p><strong>Daten:</strong> {mqtt.topic_data || '…/data'}</p>
            <p><strong>Gesendet:</strong> {mqtt.last_sent ? new Date(mqtt.last_sent).toLocaleTimeString('de-DE') : '–'}</p>
            <p><strong>Empfangen:</strong> {mqtt.received_count || 0} Nachrichten</p>
            {mqtt.last_received && <p>
              <strong>Letzte Nachricht:</strong> R = {mqtt.last_received.R ?? '–'} Ω,
              X = {mqtt.last_received.X ?? '–'} Ω
            </p>}
          </div>
        </section>
        </div>

        <main className="results">
          {error && <div className="error-message">{error}</div>}
          {!result && !error && <p className="loading">Berechnung wird geladen …</p>}
          {result && <>
            <section className="panel chart-panel">
              <div className="section-title"><h2>Spannungsverläufe</h2><span>U(t)</span></div>
              <SignalChart times={result.waveform.t_ms} signals={result.waveform.U} unit="V" />
            </section>
            <section className="panel chart-panel">
              <div className="section-title"><h2>Stromverläufe</h2><span>I(t)</span></div>
              <SignalChart times={result.waveform.t_ms} signals={result.waveform.I} unit="A" />
            </section>
            <div className="bottom-grid">
              <section className="panel">
                <div className="section-title"><h2>Zeigerdiagramm</h2><span>φ₀ = {result.phase_deg}°</span></div>
                <PhasorChart phasors={result.phasors} />
              </section>
              <section className="panel metrics-panel">
                <div className="section-title"><h2>Berechnete Werte</h2><span>3~</span></div>
                <table>
                  <tbody>
                    <tr><td>Außenleiterspannung</td><td>{format(metrics.line_voltage_rms)} V</td></tr>
                    <tr><td>Strangstrom</td><td>{format(metrics.current_rms, 2)} A</td></tr>
                    <tr><td>Wirkleistung P</td><td>{format(metrics.active_power_w, 0)} W</td></tr>
                    <tr><td>Blindleistung Q</td><td>{format(metrics.reactive_power_var, 0)} var</td></tr>
                    <tr><td>Scheinleistung S</td><td>{format(metrics.apparent_power_va, 0)} VA</td></tr>
                    <tr><td>Leistungsfaktor cos φ</td><td>{format(metrics.power_factor, 3)}</td></tr>
                    <tr><td>Phasenwinkel φ</td><td>{format(metrics.angle_deg)}°</td></tr>
                  </tbody>
                </table>
              </section>
            </div>
          </>}
        </main>
      </div>
      <footer>Aymane Sabki IT-Projekt</footer>
    </div>
  );
}
