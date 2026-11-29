# Three-Phase System Simulator / Drehstromsimulation

## English

This project started as a group assignment during my electrical engineering studies at FH Dortmund. Our original version used Python, Dash and MQTT to simulate and visualize a three-phase electrical system.

I later wanted to give the project a web interface and learn more about frontend and backend development. In this version, React replaces Dash, while the electrical calculations are still done in Python with NumPy. I used AI assistance during the redesign and implementation.

### What the application does

The simulation is based on a balanced, star-connected three-phase system. You can change the RMS phase voltage, frequency, resistance and reactance using the sliders. The voltage and current waveforms and the calculated power values update automatically.

The phasor diagram and sine waves are animated together. The phase angle increases by 15° every second to make the rotation easier to follow. The animation can be paused at any time; its speed is independent of the electrical frequency.

### Technologies

- React, JavaScript, HTML and CSS for the user interface
- Python and NumPy for the electrical calculations
- FastAPI for communication between the frontend and backend
- Paho MQTT for sending and receiving simulation data
- Vite for local frontend development

### Run locally (Windows)

Install Python and Node.js first. Open the project folder in VS Code and use two separate terminals.

Backend:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

Frontend (from the project root):

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open [localhost:5173](http://localhost:5173/) in your browser. The API documentation is available at [127.0.0.1:8000/docs](http://127.0.0.1:8000/docs). Keep both terminals running.

### MQTT

MQTT is optional. Click **MQTT verbinden** in the web interface to connect. Python publishes impedance values and phasor data and subscribes to the data topic. The graphs always use the Python API results, not incoming MQTT messages.

The default broker is `test.mosquitto.org:1883`. The default topics are `fhdo/itplu/drehstrom/z` and `fhdo/itplu/drehstrom/data`. This is a public, unencrypted test connection, so only use non-sensitive simulation data. Other users may publish to the same topics. For isolated tests, set `MQTT_PREFIX` before starting the backend.

---

## Deutsch

Das Projekt ist ursprünglich als Gruppenarbeit im Rahmen meines Elektrotechnikstudiums an der FH Dortmund entstanden. In der ersten Version haben wir Python, Dash und MQTT verwendet, um ein Drehstromsystem zu simulieren und zu visualisieren.

Danach wollte ich das Projekt um eine eigene Weboberfläche erweitern und dabei mehr über Frontend- und Backend-Entwicklung lernen. In dieser Version wird Dash durch React ersetzt. Die elektrotechnischen Berechnungen erfolgen weiterhin mit Python und NumPy. Bei der Überarbeitung und Umsetzung habe ich KI als Unterstützung genutzt.

### Was macht die Anwendung?

Simuliert wird ein symmetrisches Drehstromsystem in Sternschaltung. Über Schieberegler lassen sich Strangspannung (Effektivwert), Frequenz, Widerstand und Reaktanz einstellen. Die Spannungs- und Stromverläufe sowie die berechneten Leistungswerte werden automatisch aktualisiert.

Das Zeigerdiagramm und die Sinuskurven bewegen sich synchron. Der Phasenwinkel wird jede Sekunde um 15° erhöht, damit die Drehbewegung gut zu erkennen ist. Die Animation kann pausiert werden. Ihre Geschwindigkeit ist unabhängig von der elektrischen Frequenz.

### Verwendete Technologien

- React, JavaScript, HTML und CSS für die Benutzeroberfläche
- Python und NumPy für die elektrotechnischen Berechnungen
- FastAPI als Schnittstelle zwischen Frontend und Backend
- Paho MQTT zum Senden und Empfangen von Simulationsdaten
- Vite für die lokale Frontend-Entwicklung

### Projekt lokal starten (Windows)

Python und Node.js müssen installiert sein. Den Projektordner in VS Code öffnen und zwei separate Terminals verwenden.

Backend:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

Frontend (aus dem Hauptordner des Projekts):

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Anschließend [localhost:5173](http://localhost:5173/) im Browser öffnen. Die API-Dokumentation befindet sich unter [127.0.0.1:8000/docs](http://127.0.0.1:8000/docs). Beide Terminals müssen geöffnet bleiben.

### MQTT

Die MQTT-Verbindung ist optional. Über den Button **MQTT verbinden** wird die Verbindung aufgebaut. Python sendet Impedanz- und Zeigerwerte und abonniert das Daten-Topic. Die Diagramme verwenden weiterhin die Ergebnisse der Python-API und nicht die empfangenen MQTT-Nachrichten.

Standardmäßig wird der öffentliche Testbroker `test.mosquitto.org:1883` mit den Topics `fhdo/itplu/drehstrom/z` und `fhdo/itplu/drehstrom/data` verwendet. Die Verbindung ist unverschlüsselt. Deshalb nur unkritische Simulationsdaten senden. Andere Nutzer können dieselben Topics verwenden. Für getrennte Tests lässt sich vor dem Backend-Start `MQTT_PREFIX` setzen.

---

## Project structure / Projektaufbau

```text
backend/
├── main.py           # FastAPI
├── model.py          # Electrical calculations / Berechnungen
├── mqtt_bridge.py    # MQTT communication / Kommunikation
└── requirements.txt

frontend/
├── src/
│   ├── App.jsx       # Interface and charts / Oberfläche und Diagramme
│   ├── App.css       # Design
│   └── main.jsx      # React entry point / Einstiegspunkt
├── index.html
├── package.json
└── vite.config.js
```

### Electrical model / Elektrotechnisches Modell

For each phase / Je Strang:

- Impedance / Impedanz: `Z = R + jX`
- Current / Strom: `I = U / Z` (complex phasors / komplexe Zeiger)
- Line voltage / Außenleiterspannung: `U_LL = √3 · U`

`U` is the RMS phase voltage / Strangspannung als Effektivwert.

Total three-phase power / Gesamtleistung aller drei Phasen:

- Active power / Wirkleistung: `P = 3 · U² · R / |Z|²`
- Reactive power / Blindleistung: `Q = 3 · U² · X / |Z|²`
- Apparent power / Scheinleistung: `S = 3 · U · |I|`
