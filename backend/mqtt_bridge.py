"""Einfacher MQTT-Baustein: FastAPI kommuniziert mit einem MQTT-Broker.

React verwendet weiterhin die Python-API; nur Python spricht MQTT.
Der MQTT-Teil startet erst, wenn in React auf »Verbinden« geklickt wird.
"""
import json
import os
from datetime import datetime, timezone
from threading import Lock

import paho.mqtt.client as mqtt

# Einstellbar über Umgebungsvariablen. Port 1883 ist auf dem Testbroker unverschlüsselt.
BROKER = os.getenv("MQTT_HOST", "test.mosquitto.org")
PORT = int(os.getenv("MQTT_PORT", "1883"))
TOPIC_ROOT = os.getenv("MQTT_PREFIX", "fhdo/itplu/drehstrom").strip("/")
TOPIC_DATA = f"{TOPIC_ROOT}/data"
TOPIC_Z = f"{TOPIC_ROOT}/z"


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class MqttBridge:
    def __init__(self):
        self.client = None
        self.lock = Lock()
        self.state = "offline"  # offline, connecting, online
        self.error = ""
        self.last_sent = None
        self.last_received = None
        self.received_count = 0
        self.last_z = None

    def _on_connect(self, client, userdata, flags, reason_code, properties):
        with self.lock:
            if client is not self.client:  # Verbindung wurde inzwischen getrennt.
                return
            if reason_code.is_failure:
                self.state = "offline"
                self.error = f"Broker hat Verbindung abgelehnt: {reason_code}"
                return
            self.state = "online"
            self.error = ""
            self.last_z = None
        client.subscribe(TOPIC_DATA)

    def _on_connect_fail(self, client, userdata):
        with self.lock:
            self.state = "connecting"
            self.error = "Broker momentan nicht erreichbar; erneuter Versuch läuft."

    def _on_disconnect(self, client, userdata, disconnect_flags, reason_code, properties):
        with self.lock:
            if client is self.client and self.state != "offline":
                self.state = "connecting"
                self.error = "Verbindung unterbrochen; Wiederverbindung läuft."

    def _on_message(self, client, userdata, msg):
        with self.lock:
            if client is not self.client:
                return
        if msg.topic != TOPIC_DATA or len(msg.payload) > 8192:
            return
        try:
            data = json.loads(msg.payload.decode("utf-8"))
            # Auf dem öffentlichen Broker können auch fremde Daten ankommen.
            if not isinstance(data, dict) or not isinstance(data.get("U"), list):
                return
            if len(data["U"]) != 3:
                return
            latest = {
                "time": timestamp(),
                "R": float(data["R"]) if "R" in data else None,
                "X": float(data["X"]) if "X" in data else None,
            }
            with self.lock:
                self.last_received = latest
                self.received_count += 1
        except (ValueError, TypeError, KeyError, UnicodeDecodeError):
            return

    def connect(self):
        with self.lock:
            if self.client is not None:
                return
            self.state = "connecting"
            self.error = ""
            client = mqtt.Client(callback_api_version=mqtt.CallbackAPIVersion.VERSION2)
            self.client = client
        client.on_connect = self._on_connect
        client.on_connect_fail = self._on_connect_fail
        client.on_disconnect = self._on_disconnect
        client.on_message = self._on_message
        try:
            # Keine blockierende Netzverbindung im API-Request.
            client.connect_async(BROKER, PORT, keepalive=30)
            client.loop_start()
        except (OSError, ValueError) as exc:
            with self.lock:
                self.client = None
                self.state = "offline"
                self.error = str(exc)
            raise ValueError(f"MQTT konnte nicht gestartet werden: {exc}") from exc

    def disconnect(self):
        with self.lock:
            client = self.client
            self.client = None
            self.state = "offline"
            self.error = ""
        if client is not None:
            client.disconnect()
            client.loop_stop()

    def publish(self, params, simulation):
        with self.lock:
            if self.state != "online" or self.client is None:
                raise ValueError("MQTT ist nicht verbunden.")
            client = self.client

        # Format des ursprünglichen FH-Dortmund-Projekts (U, I, R, X, phi).
        data = {
            "U": simulation["phasors"]["U"],
            "I": simulation["phasors"]["I"],
            "R": params["resistance"],
            "X": params["reactance"],
            "phi": simulation["phase_deg"],
            "frequency": params["frequency"],
            "voltage_rms": params["voltage_rms"],
        }
        # Das z-Topic steuert bei der ursprünglichen Simulation R und X.
        z = {"R": params["resistance"], "X": params["reactance"]}

        # Nur bei neuen Impedanzwerten senden; Zeigerwerte dagegen bei jedem Schritt.
        with self.lock:
            send_z = z != self.last_z
        if send_z:
            status_z = client.publish(TOPIC_Z, json.dumps(z), qos=0, retain=False)
            if status_z.rc != mqtt.MQTT_ERR_SUCCESS:
                raise ValueError("MQTT-Impedanz konnte nicht eingereiht werden.")
            with self.lock:
                if client is self.client and self.state == "online":
                    self.last_z = z
        status_data = client.publish(TOPIC_DATA, json.dumps(data), qos=0, retain=False)
        if status_data.rc != mqtt.MQTT_ERR_SUCCESS:
            raise ValueError("MQTT-Nachricht konnte nicht eingereiht werden.")
        with self.lock:
            if client is self.client:
                self.last_sent = timestamp()
        return {"published": True}

    def status(self):
        with self.lock:
            return {
                "state": self.state,
                "connected": self.state == "online",
                "broker": BROKER,
                "port": PORT,
                "topic_data": TOPIC_DATA,
                "topic_z": TOPIC_Z,
                "last_sent": self.last_sent,
                "last_received": self.last_received,
                "received_count": self.received_count,
                "error": self.error,
            }


bridge = MqttBridge()
