"""Berechnungen für ein symmetrisches Drehstromsystem in Sternschaltung."""
import math
import numpy as np


def simulate(voltage_rms=230.0, frequency=50.0, resistance=20.0, reactance=10.0, phase_deg=0.0):
    """U ist die Strangspannung (Effektivwert); Z = R + jX je Strang."""
    z = complex(resistance, reactance)
    if abs(z) == 0:
        raise ValueError("Die Impedanz darf nicht null sein.")

    phase_deg = phase_deg % 360
    angles = np.deg2rad([phase_deg, phase_deg - 120, phase_deg + 120])
    voltages = voltage_rms * np.exp(1j * angles)
    currents = voltages / z

    t = np.linspace(0, 2 / frequency, 241)  # zwei Perioden
    omega = 2 * np.pi * frequency

    def waveform(phasors):
        return [
            (np.sqrt(2) * abs(v) * np.sin(omega * t + np.angle(v))).tolist()
            for v in phasors
        ]

    def phasors_as_json(values):
        return [{"re": float(v.real), "im": float(v.imag)} for v in values]

    i_rms = voltage_rms / abs(z)
    p = 3 * voltage_rms**2 * resistance / abs(z)**2
    q = 3 * voltage_rms**2 * reactance / abs(z)**2

    return {
        "phase_deg": phase_deg,
        "waveform": {
            "t_ms": (1000 * t).tolist(),
            "U": waveform(voltages),
            "I": waveform(currents),
        },
        "phasors": {
            "U": phasors_as_json(voltages),
            "I": phasors_as_json(currents),
        },
        "metrics": {
            "line_voltage_rms": math.sqrt(3) * voltage_rms,
            "current_rms": i_rms,
            "active_power_w": p,
            "reactive_power_var": q,
            "apparent_power_va": 3 * voltage_rms * i_rms,
            "power_factor": resistance / abs(z),
            "angle_deg": math.degrees(math.atan2(reactance, resistance)),
        },
    }
