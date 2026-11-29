"""Python-API für Drehstromberechnung und optionalen MQTT-Datenaustausch."""
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from model import simulate
from mqtt_bridge import bridge


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    bridge.disconnect()


app = FastAPI(title="Drehstromsystem API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class Parameters(BaseModel):
    voltage_rms: float = Field(230, ge=100, le=400)
    frequency: float = Field(50, ge=10, le=100)
    resistance: float = Field(20, ge=1, le=100)
    reactance: float = Field(10, ge=-100, le=100)
    phase_deg: float = Field(0, ge=0, le=360)


@app.get("/api/simulate")
def simulate_api(
    voltage_rms: float = Query(230, ge=100, le=400),
    frequency: float = Query(50, ge=10, le=100),
    resistance: float = Query(20, ge=1, le=100),
    reactance: float = Query(10, ge=-100, le=100),
    phase_deg: float = Query(0, ge=0, le=360),
):
    try:
        return simulate(voltage_rms, frequency, resistance, reactance, phase_deg)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/mqtt/status")
def mqtt_status():
    return bridge.status()


@app.post("/api/mqtt/connect")
def mqtt_connect():
    try:
        bridge.connect()
        return bridge.status()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/api/mqtt/disconnect")
def mqtt_disconnect():
    bridge.disconnect()
    return bridge.status()


@app.post("/api/mqtt/publish")
def mqtt_publish(params: Parameters):
    try:
        values = params.model_dump()
        simulation = simulate(**values)
        return bridge.publish(values, simulation)
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
