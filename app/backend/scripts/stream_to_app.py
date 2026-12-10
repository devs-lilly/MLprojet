#!/usr/bin/env python3
"""Stream samples to the app's live socket, the way a real device or a bridge to one would.

  # a simulated device replaying held-out recordings (no hardware needed):
  python app/backend/scripts/stream_to_app.py --source sim --conditions H_H,B_R --seconds-each 10

  # a microcontroller printing "a1,a2,a3,mic,temp" per line on a serial port (NOT tested with hardware):
  python app/backend/scripts/stream_to_app.py --source serial --port /dev/ttyUSB0 --baud 2000000 \
         --scale 1,1,1,1,1 --offset 0,0,0,0,0

Open http://localhost:5173/live, choose "Connect a device" and use the same --session name.
Needs:  pip install websockets   (pyserial too for --source serial)
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.request

import numpy as np
from websockets.sync.client import connect

FS, WIN, CH = 42_000, 8_400, 5


def get(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=30) as r:
        return r.read()


def listen(ws):
    """Print server replies that have already arrived (non-blocking)."""
    while True:
        try:
            msg = ws.recv(timeout=0)
        except TimeoutError:
            return
        d = json.loads(msg)
        if d["type"] == "prediction":
            tag = d["prediction_name"] if d["status"] == "ok" else f"[{d['status']}]"
            conf = f"{d['confidence']:.2f}" if "confidence" in d else "-"
            print(f"  t={d['t_start_s']:6.2f}s  {tag:<28} conf {conf}  {d['latency_ms']:.0f} ms")
        elif d["type"] in ("error", "warning"):
            print(f"  {d['type']}: {d['detail']}")


def run_sim(ws, args):
    cards = json.loads(get(f"{args.http}/api/samples"))
    chunk = int(FS * args.chunk_s)
    for code in args.conditions.split(","):
        ids = [c["id"] for c in cards if c["fault_code"] == code]
        if not ids:
            sys.exit(f"no sample windows for condition {code}")
        print(f"--- condition {code} for {args.seconds_each:g} s")
        t_end, k, buf = time.time() + args.seconds_each, 0, b""
        while time.time() < t_end:
            buf += get(f"{args.http}/api/samples/{ids[k % len(ids)]}/raw")
            k += 1
            while len(buf) >= chunk * CH * 4 and time.time() < t_end:
                ws.send(buf[: chunk * CH * 4])
                buf = buf[chunk * CH * 4:]
                listen(ws)
                time.sleep(args.chunk_s / args.speed)


def run_serial(ws, args):
    try:
        import serial  # pyserial
    except ImportError:
        sys.exit("pip install pyserial")
    scale = np.array([float(v) for v in args.scale.split(",")])
    offset = np.array([float(v) for v in args.offset.split(",")])
    if len(scale) != CH or len(offset) != CH:
        sys.exit("--scale and --offset need 5 comma-separated numbers")
    port = serial.Serial(args.port, args.baud, timeout=1)
    rows, t0, n_total, checked = [], time.time(), 0, False
    print("reading serial; ctrl-C to stop")
    while True:
        try:
            vals = [float(v) for v in port.readline().decode(errors="ignore").strip().split(",")]
        except ValueError:
            continue
        if len(vals) != CH:
            continue
        rows.append((np.array(vals) - offset) * scale)
        n_total += 1
        if len(rows) >= 420:                                   # ~10 ms of data at 42 kHz
            ws.send(np.asarray(rows, dtype="<f4").tobytes())
            rows = []
            listen(ws)
        if not checked and time.time() - t0 > 3:               # is the board actually sampling at 42 kHz?
            rate = n_total / (time.time() - t0)
            checked = True
            if abs(rate - FS) > 0.05 * FS:
                print(f"WARNING: measured {rate:,.0f} samples/s per channel; the models need {FS:,}. "
                      "Predictions will be unreliable (frequencies are shifted).")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--host", default="localhost:8000")
    p.add_argument("--session", default="device")
    p.add_argument("--model", default="RandomForest")
    p.add_argument("--budget", default="all")
    p.add_argument("--source", choices=["sim", "serial"], default="sim")
    p.add_argument("--conditions", default="H_H,B_R", help="sim: condition codes to replay in turn")
    p.add_argument("--seconds-each", type=float, default=10)
    p.add_argument("--chunk-s", type=float, default=0.2, help="sim: seconds of data per message (whole windows avoid splice artifacts)")
    p.add_argument("--hop", type=int, help="samples between windows (default: 8400 for sim, 4200 = 50%% overlap for serial)")
    p.add_argument("--speed", type=float, default=1.0, help="sim: 1 = real time")
    p.add_argument("--port", help="serial port, e.g. /dev/ttyUSB0 or COM3")
    p.add_argument("--baud", type=int, default=115200)
    p.add_argument("--scale", default="1,1,1,1,1", help="serial: multiply (raw - offset) by these to get m/s2, m/s2, m/s2, V, Celsius")
    p.add_argument("--offset", default="0,0,0,0,0")
    args = p.parse_args()
    args.http = f"http://{args.host}"
    args.hop = args.hop or (WIN if args.source == "sim" else WIN // 2)
    url = f"ws://{args.host}/api/live/ws?session={args.session}&model={args.model}&budget={args.budget}&hop={args.hop}"
    with connect(url, max_size=None) as ws:
        print("connected:", json.loads(ws.recv())["type"], f"(session '{args.session}')")
        try:
            (run_sim if args.source == "sim" else run_serial)(ws, args)
            time.sleep(0.5)
            listen(ws)
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
