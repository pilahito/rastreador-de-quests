/*
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { EstadoIcono } from "./cola";

const NS = "http://www.w3.org/2000/svg";
const paths = [
    { d: "M12 2.4a9.6 9.6 0 1 0 9.6 9.6", stroke: "#818cf8", strokeWidth: 1.8 },
    { d: "M12 6.4a5.6 5.6 0 1 0 5.6 5.6", stroke: "#38bdf8", strokeWidth: 1.6 },
    { d: "M12 12 20 4", stroke: "#67e8f9", strokeWidth: 1.8 }
];
const diamond = "M12 8.8 15.2 12 12 15.2 8.8 12Z";

const PALETA_ESTADO: Record<EstadoIcono, { arcos: [string, string, string]; centro: string; punto: string }> = {
    reposo: {
        arcos: ["#818cf8", "#38bdf8", "#67e8f9"],
        centro: "#e0f2fe",
        punto: "#67e8f9"
    },
    ejecutando: {
        arcos: ["#6366f1", "#38bdf8", "#23a55a"],
        centro: "#dcfce7",
        punto: "#23a55a"
    },
    pausa_humana: {
        arcos: ["#949ba4", "#f0b232", "#f59e0b"],
        centro: "#fef3c7",
        punto: "#f0b232"
    },
    completado: {
        arcos: ["#23a55a", "#3ddc84", "#23a55a"],
        centro: "#dcfce7",
        punto: "#3ddc84"
    }
};

type IconProps = {
    height?: number | string;
    width?: number | string;
    className?: string;
    estado?: EstadoIcono;
};

export function RadarIcon({ height = 22, width = 22, className, estado = "reposo" }: IconProps) {
    const paleta = PALETA_ESTADO[estado];
    const cls = ["vc-qt-radar", `vc-qt-radar-${estado}`, className].filter(Boolean).join(" ");
    return (
        <svg viewBox="0 0 24 24" height={height} width={width} className={cls} aria-hidden="true" focusable="false">
            {paths.map((p, idx) => (
                <path
                    key={p.d}
                    d={p.d}
                    fill="none"
                    stroke={paleta.arcos[idx]}
                    strokeWidth={p.strokeWidth}
                    strokeLinecap="round"
                />
            ))}
            <path d={diamond} fill={paleta.centro} />
            <circle cx="20" cy="4" r={estado === "reposo" ? 2 : 2.6} fill={paleta.punto} className="vc-qt-radar-dot" />
        </svg>
    );
}

export function radarIconNode(size = 18, estado: EstadoIcono = "reposo") {
    const paleta = PALETA_ESTADO[estado];
    const svg = document.createElementNS(NS, "svg");
    for (const [k, v] of Object.entries({
        viewBox: "0 0 24 24",
        height: String(size),
        width: String(size),
        class: `vc-qt-radar vc-qt-radar-${estado}`,
        "aria-hidden": "true",
        focusable: "false"
    })) svg.setAttribute(k, v);
    paths.forEach((data, idx) => {
        const path = document.createElementNS(NS, "path");
        for (const [k, v] of Object.entries({
            d: data.d,
            fill: "none",
            stroke: paleta.arcos[idx],
            "stroke-width": String(data.strokeWidth),
            "stroke-linecap": "round"
        })) path.setAttribute(k, v);
        svg.append(path);
    });
    const center = document.createElementNS(NS, "path");
    center.setAttribute("d", diamond);
    center.setAttribute("fill", paleta.centro);
    svg.append(center);
    const dot = document.createElementNS(NS, "circle");
    for (const [k, v] of Object.entries({
        cx: "20",
        cy: "4",
        r: estado === "reposo" ? "2" : "2.6",
        fill: paleta.punto,
        class: "vc-qt-radar-dot"
    })) dot.setAttribute(k, v);
    svg.append(dot);
    return svg;
}
