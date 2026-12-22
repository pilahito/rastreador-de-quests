/*
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
const NS = "http://www.w3.org/2000/svg";
const paths = [
    { d: "M12 2.4a9.6 9.6 0 1 0 9.6 9.6", stroke: "#818cf8", strokeWidth: 1.8 },
    { d: "M12 6.4a5.6 5.6 0 1 0 5.6 5.6", stroke: "#38bdf8", strokeWidth: 1.6 },
    { d: "M12 12 20 4", stroke: "#67e8f9", strokeWidth: 1.8 },
];
const diamond = "M12 8.8 15.2 12 12 15.2 8.8 12Z";
type IconProps = { height?: number | string; width?: number | string; className?: string; };

export function RadarIcon({ height = 22, width = 22, className }: IconProps) {
    return <svg viewBox="0 0 24 24" height={height} width={width} className={className} aria-hidden="true" focusable="false">
        {paths.map(p => <path key={p.d} d={p.d} fill="none" stroke={p.stroke} strokeWidth={p.strokeWidth} strokeLinecap="round" />)}
        <path d={diamond} fill="#e0f2fe" />
        <circle cx="20" cy="4" r="2" fill="#67e8f9" />
    </svg>;
}

export function radarIconNode(size = 18) {
    const svg = document.createElementNS(NS, "svg");
    for (const [k,v] of Object.entries({ viewBox:"0 0 24 24", height:String(size), width:String(size), "aria-hidden":"true", focusable:"false" })) svg.setAttribute(k,v);
    for (const data of paths) {
        const path = document.createElementNS(NS, "path");
        for (const [k,v] of Object.entries({ d:data.d,fill:"none",stroke:data.stroke,"stroke-width":String(data.strokeWidth),"stroke-linecap":"round" })) path.setAttribute(k,v);
        svg.append(path);
    }
    const center = document.createElementNS(NS,"path");
    center.setAttribute("d",diamond); center.setAttribute("fill","#e0f2fe"); svg.append(center);
    const dot = document.createElementNS(NS,"circle");
    for (const [k,v] of Object.entries({cx:"20",cy:"4",r:"2",fill:"#67e8f9"})) dot.setAttribute(k,v);
    svg.append(dot);
    return svg;
}
