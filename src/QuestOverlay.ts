/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * GhostQuest — píldora flotante compacta no intrusiva.
 * Por defecto muestra una píldora discreta (estado + progreso + parada rápida)
 * que se expande al hacer clic. Se arrastra y recuerda su posición.
 */

import * as DataStore from "@api/DataStore";

import { estadoInicioCola, siguienteJuego, siguienteVideo } from "./acciones";
import {
    detenerCola,
    estadoIconoDesdeFase,
    type EstadoCola,
    iniciarCola,
    limpiarOmitidas,
    obtenerEstadoCola,
    suscribirEstadoCola
} from "./cola";
import { formatDuration, StringKey, t } from "./i18n";
import {
    abrirSiguienteJuego,
    abrirSiguienteVideo,
    alternarAudioVideo,
    alternarMinirreproductor,
    pipActivo,
    videoOficialVisible
} from "./nav";
import { isConsoleOnlyQuest, isMobileOnlyQuest } from "./platform";
import { openQuestPanel } from "./QuestPanel";
import { isExpiringSoon, QuestInfo, QuestStatus, readQuestsFrom } from "./quests";
import { radarIconNode } from "./RadarIcon";
import { formatearCuentaAtras } from "./ritmoHumano";
import { seguimiento } from "./seguimiento";
import { alternarSeguimiento, settings } from "./settings";
import { getQuestStore, logger, subscribeStore } from "./store";

const CONTAINER_ID = "vc-qt-questpage";
const POS_KEY = "QuestTracker_overlayPos";
const WIDTH_KEY = "QuestTracker_overlayWidth";

type OverlayMode = "normal" | "wide" | "mini";

const STATUS_KEYS: Record<QuestStatus, StringKey> = {
    available: "statusAvailable",
    inProgress: "statusInProgress",
    completed: "statusCompleted",
    claimed: "statusClaimed",
    expired: "statusExpired"
};
const STATUS_ORDER: Record<QuestStatus, number> = {
    completed: 0,
    inProgress: 1,
    available: 2,
    claimed: 3,
    expired: 4
};

let container: HTMLDivElement | null = null;
let routerTimer: ReturnType<typeof setInterval> | undefined;
let routerStartTimer: ReturnType<typeof setTimeout> | undefined;
let refreshTimer: ReturnType<typeof setInterval> | undefined;
let refreshDebounce: ReturnType<typeof setTimeout> | undefined;
let unsubscribe: (() => void) | undefined;
let unsubscribeTracking: (() => void) | undefined;
let unsubscribeQueue: (() => void) | undefined;
let lastQuests: QuestInfo[] = [];
let allQuests: QuestInfo[] = [];
let wasQuestPage = false;
let resizeBound = false;
let visibilityBound = false;
let lastSignature = "";
let mode: OverlayMode = "mini";
let ultimaFaseCola: EstadoCola["fase"] = "inactivo";

function setMode(next: OverlayMode): void {
    mode = next;
    customWidth = null;
    void DataStore.del(WIDTH_KEY).catch(() => { });
    lastSignature = "";
    refresh();
}

function isQuestPage(): boolean {
    try {
        const path = location.pathname;
        return path.startsWith("/quest-home") || path.startsWith("/quests");
    } catch {
        return false;
    }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function iconButton(icon: string, title: string, onClick: () => void, extraClass?: string): HTMLButtonElement {
    const button = el("button", extraClass ? `vc-qt-overlay-icon ${extraClass}` : "vc-qt-overlay-icon", icon);
    button.type = "button";
    button.title = title;
    button.setAttribute("aria-label", title);
    button.addEventListener("click", event => {
        event.stopPropagation();
        onClick();
    });
    return button;
}

function sortQuests(list: QuestInfo[]): QuestInfo[] {
    return [...list]
        .filter(q => q.status !== "expired")
        .sort((a, b) =>
            STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
            || (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity));
}

function textoPildora(estado: EstadoCola, quests: QuestInfo[], paused: boolean): string {
    if (estado.activa) {
        if (estado.cuentaAtrasMs > 0) {
            const label = estado.mensaje ?? t("phaseHumanPause");
            return `${label} · ${formatearCuentaAtras(estado.cuentaAtrasMs)}`;
        }
        const activa = allQuests.find(q => q.id === estado.questActivaId);
        if (activa) return `${Math.round(activa.progress * 100)}% · ${activa.name}`;
        if (estado.total > 0) return `${Math.min(estado.indice || 1, estado.total)}/${estado.total}`;
        return estado.mensaje ?? t("phaseRunning");
    }
    if (paused) return t("phaseStopped");
    if (estado.fase === "completado") return t("overlayPillDone");
    const enCurso = quests.find(q => q.status === "inProgress");
    if (enCurso) return `${Math.round(enCurso.progress * 100)}% · ${enCurso.name}`;
    return t("overlayPillIdle");
}

function quickControls(paused: boolean, estado: EstadoCola): HTMLElement {
    const quick = el("div", "vc-qt-quick");
    const inicio = estadoInicioCola(allQuests, {
        incluirDisponibles: settings.store.autoInscribir !== false,
        omitidas: estado.omitidas
    });
    const elegibles = inicio.elegibles.length;
    if (estado.activa) {
        quick.append(iconButton("■ " + t("autoStopAll"), t("overlayPillStop"), () => detenerCola(), "vc-qt-overlay-stop"));
    } else {
        const motivoDeshabilitado = inicio.soloOmitidas
            ? t("startDisabledAllSkipped", { n: estado.omitidas.length })
            : t("startDisabledNoVideos");
        const start = iconButton(
            "▶ " + t("autoStartAll"),
            elegibles > 0 ? `${t("autoStartAll")} · ${elegibles} ${t("overlayVideosReady")}` : motivoDeshabilitado,
            () => {
                setMode("mini");
                iniciarCola();
            }
        );
        start.disabled = paused || elegibles === 0;
        quick.append(start);
    }
    if (!estado.activa && estado.omitidas.length > 0) {
        quick.append(iconButton(`↺ (${estado.omitidas.length})`, t("restoreSkipped"), () => limpiarOmitidas()));
    }
    const next = iconButton("▶ " + t("nextVideo"), t("nextVideo"), () => abrirSiguienteVideo(readQuestsFrom(getQuestStore(true))));
    next.disabled = paused || !siguienteVideo(allQuests);
    quick.append(next);

    const video = videoOficialVisible();
    if (video || pipActivo()) {
        const mini = iconButton("▣ " + t(pipActivo() ? "closePip" : "openPip"), t(pipActivo() ? "closePip" : "openPip"), () => {
            void alternarMinirreproductor().finally(() => { lastSignature = ""; refresh(); });
        });
        mini.setAttribute("aria-pressed", String(pipActivo()));
        quick.append(mini);
    }
    const game = iconButton("🎮 " + t("nextGame"), t("nextGame"), () => abrirSiguienteJuego(readQuestsFrom(getQuestStore(true))));
    game.disabled = paused || !siguienteJuego(allQuests);
    quick.append(game);

    const muted = !!settings.store.avisosSilenciados;
    const bell = iconButton(muted ? "🔕" : "🔔", t(muted ? "unmuteAlerts" : "muteAlerts"), () => {
        settings.store.avisosSilenciados = !settings.store.avisosSilenciados;
        lastSignature = "";
        refresh();
    });
    bell.setAttribute("aria-pressed", String(muted));
    quick.append(bell);

    if (video) {
        const audio = iconButton(video.muted ? "🔇" : "🔊", t(video.muted ? "unmuteVideo" : "muteVideo"), () => {
            alternarAudioVideo();
            lastSignature = "";
            refresh();
        });
        audio.setAttribute("aria-pressed", String(video.muted));
        quick.append(audio);
    }
    return quick;
}

function buildPill(quests: QuestInfo[], estado: EstadoCola): HTMLElement {
    const paused = seguimiento.pausado();
    const iconEstado = estadoIconoDesdeFase(estado.fase);
    const pill = el("div", `vc-qt-overlay-head vc-qt-pill vc-qt-pill-${iconEstado}`);
    pill.title = t("overlayExpand");
    pill.addEventListener("click", () => {
        if (didDrag) return;
        setMode("normal");
    });

    const dot = el("span", `vc-qt-mini-dot vc-qt-mini-${iconEstado}`);
    dot.classList.toggle("vc-qt-mini-paused", paused && !estado.activa);
    const label = el("span", "vc-qt-pill-label vc-qt-tabular", textoPildora(estado, quests, paused));
    const title = el("div", "vc-qt-overlay-title");
    title.append(radarIconNode(16, iconEstado), dot, label);

    const actions = el("div", "vc-qt-overlay-actions vc-qt-compact-actions");
    if (estado.activa) {
        actions.append(iconButton("■", t("overlayPillStop"), () => detenerCola(), "vc-qt-overlay-stop"));
    } else {
        const inicio = estadoInicioCola(allQuests, {
            incluirDisponibles: settings.store.autoInscribir !== false,
            omitidas: estado.omitidas
        });
        const elegibles = inicio.elegibles.length;
        const startTitle = elegibles > 0
            ? `${t("overlayPillStart")} · ${elegibles} ${t("overlayVideosReady")}`
            : inicio.soloOmitidas
                ? t("startDisabledAllSkipped", { n: estado.omitidas.length })
                : t("startDisabledNoVideos");
        const start = iconButton("▶", startTitle, () => iniciarCola());
        start.disabled = paused || elegibles === 0;
        actions.append(start);
    }

    pill.append(title, actions);
    return pill;
}

function buildHeader(quests: QuestInfo[], estado: EstadoCola): HTMLElement {
    if (mode === "mini") return buildPill(quests, estado);

    const head = el("div", "vc-qt-overlay-head");
    const title = el("div", "vc-qt-overlay-title");
    const paused = seguimiento.pausado();
    const iconEstado = estadoIconoDesdeFase(estado.fase);
    const inProgress = quests.filter(q => q.status === "inProgress").length;
    const claimable = quests.filter(q => q.status === "completed").length;
    title.append(radarIconNode(18, iconEstado), el("span", "vc-qt-brand-label", t("overlayTitle")));

    const control = iconButton(paused ? "⏵" : "Ⅱ", t(paused ? "trackingResume" : "trackingPause"), alternarSeguimiento);
    control.setAttribute("aria-pressed", String(paused));

    const actions = el("div", "vc-qt-overlay-actions");
    actions.append(
        control,
        iconButton("—", t("overlayMinimize"), () => setMode("mini")),
        iconButton("⛶", t(mode === "wide" ? "overlayRestore" : "overlayMaximize"), () => setMode(mode === "wide" ? "normal" : "wide")),
        iconButton("▤", t("overlayOpenPanel"), () => openQuestPanel())
    );
    head.append(title, actions);

    const wrap = el("div");
    wrap.append(head);
    const estadoTexto = estado.activa && estado.cuentaAtrasMs > 0
        ? `${estado.mensaje ?? t("phaseHumanPause")} · ${formatearCuentaAtras(estado.cuentaAtrasMs)}`
        : estado.activa
            ? (estado.mensaje ?? t("phaseRunning"))
            : t(paused ? "trackingPaused" : "trackingLive");
    wrap.append(el("div", "vc-qt-overlay-summary vc-qt-tabular", estadoTexto));
    wrap.append(quickControls(paused, estado));
    const inicio = estadoInicioCola(allQuests, {
        incluirDisponibles: settings.store.autoInscribir !== false,
        omitidas: estado.omitidas
    });
    wrap.append(el("div", "vc-qt-overlay-summary vc-qt-tabular", `${inicio.elegibles.length} ${t("overlayVideosReady")} · ${inProgress} ${t("summaryInProgress")} · ${claimable} ${t("summaryClaimable")}`));
    return wrap;
}

function buildRow(quest: QuestInfo, estado: EstadoCola): HTMLElement {
    const pct = Math.round(quest.progress * 100);
    const mobileOnly = isMobileOnlyQuest(quest);
    const consoleOnly = isConsoleOnlyQuest(quest) && (quest.status === "inProgress" || quest.status === "available");
    const isActiva = estado.activa && estado.questActivaId === quest.id;
    const isOmitida = estado.omitidas.includes(quest.id);
    const row = el("div", `vc-qt-overlay-row vc-qt-overlay-row-${quest.status}${isActiva ? " vc-qt-overlay-row-active" : ""}`);
    row.title = `${quest.name} · ${quest.reward} · ${pct}%`;
    row.addEventListener("click", () => openQuestPanel());

    const top = el("div", "vc-qt-overlay-top");
    const name = el("div", "vc-qt-overlay-name", quest.name);
    const pctEl = el("span", "vc-qt-overlay-pct vc-qt-tabular", `${pct}%`);
    const statusKey: StringKey = isOmitida
        ? "badgeSkipped"
        : isActiva
            ? "badgeActive"
            : mobileOnly
                ? "overlayMobile"
                : consoleOnly
                    ? "platformConsole"
                    : STATUS_KEYS[quest.status];
    const statusCls = isOmitida
        ? "skipped"
        : isActiva
            ? "inProgress"
            : mobileOnly || consoleOnly
                ? "mobile"
                : quest.status;
    const status = el("span", `vc-qt-overlay-status vc-qt-overlay-status-${statusCls}`, t(statusKey));
    if (mobileOnly || consoleOnly) status.title = t(mobileOnly ? "mobileOnly" : "consoleOnly");
    top.append(name, pctEl, status);

    const bar = el("div", "vc-qt-overlay-bar");
    const fill = el("div", "vc-qt-overlay-fill vc-qt-overlay-fill-" + quest.status);
    fill.style.width = `${pct}%`;
    bar.append(fill);

    const meta = el("div", "vc-qt-overlay-meta vc-qt-tabular");
    const reward = el("span", undefined, `🎁 ${quest.reward}`);
    const right = el("span", undefined, mobileOnly
        ? t("overlayMobileHint")
        : quest.status === "completed" || quest.status === "claimed"
            ? t("overlayClaimable")
            : quest.expiresAt
                ? `${t("timeLeft")}: ${formatDuration(quest.expiresAt - Date.now())}`
                : "");
    if (quest.expiresAt && isExpiringSoon(quest, settings.store.expiryHours ?? 24)) {
        right.classList.add("vc-qt-overlay-soon");
    }
    meta.append(reward, right);

    row.append(top, bar, meta);
    return row;
}

/* ------------------------------------------------------------------ */
/* Arrastrar y recordar la posición                                    */
/* ------------------------------------------------------------------ */

let savedPos: { left: number; top: number; } | null = null;
let customWidth: number | null = null;
let posRequested = false;
let didDrag = false;
let pointerDown = false;
let pointerReleaseTimer: ReturnType<typeof setTimeout> | undefined;

const MIN_WIDTH = 280;

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

function defaultWidth(): number {
    return mode === "wide" ? 440 : mode === "mini" ? 260 : 310;
}

function currentWidth(): number {
    return mode === "mini" ? defaultWidth() : customWidth ?? defaultWidth();
}

function applyPos(): void {
    if (!container || !savedPos) return;
    const width = container.offsetWidth || currentWidth();
    container.style.left = `${clamp(savedPos.left, 0, window.innerWidth - width - 8)}px`;
    container.style.top = `${clamp(savedPos.top, 0, window.innerHeight - 60)}px`;
    container.style.right = "auto";
}

function setPos(left: number, top: number): void {
    savedPos = { left, top };
    applyPos();
}

function rafThrottle(fn: (...args: any[]) => void): (...args: any[]) => void {
    let frame = 0;
    let lastArgs: any[] | null = null;
    return (...args: any[]) => {
        lastArgs = args;
        if (frame) return;
        frame = window.requestAnimationFrame(() => {
            frame = 0;
            const pending = lastArgs;
            lastArgs = null;
            if (pending) fn(...pending);
        });
    };
}

function setWidth(width: number, live = false): void {
    if (!container || mode === "mini") return;
    customWidth = clamp(Math.round(width), MIN_WIDTH, Math.max(MIN_WIDTH, window.innerWidth - 40));
    container.style.width = `${customWidth}px`;
    applyPos();
    const root = container.querySelector(".vc-qt-overlay");
    root?.classList.toggle("vc-qt-overlay-narrow", customWidth < 320);
    if (!live) {
        lastSignature = "";
        refresh();
    }
}

function loadPos(): void {
    if (posRequested) return;
    posRequested = true;
    void DataStore.get<{ left: number; top: number; }>(POS_KEY)
        .then(pos => {
            if (pos && typeof pos.left === "number" && typeof pos.top === "number") {
                savedPos = pos;
                applyPos();
            }
        })
        .catch(e => logger.debug("No se pudo leer la posición del panel", e));
    void DataStore.get<number>(WIDTH_KEY)
        .then(width => {
            if (mode !== "mini" && typeof width === "number" && Number.isFinite(width)) {
                customWidth = clamp(width, MIN_WIDTH, Math.max(MIN_WIDTH, window.innerWidth - 40));
                setWidth(customWidth);
            }
        })
        .catch(e => logger.debug("No se pudo leer el ancho del panel", e));
}

function makeResizeGrip(): HTMLElement {
    const grip = el("div", "vc-qt-overlay-grip");
    grip.title = t("overlayResize");
    grip.addEventListener("mousedown", (event: MouseEvent) => {
        if (event.button !== 0 || !container) return;
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startWidth = container.offsetWidth || currentWidth();
        container.classList.add("vc-qt-resizing");
        const move = rafThrottle((e: MouseEvent) => setWidth(startWidth + (e.clientX - startX), true));
        const up = () => {
            window.removeEventListener("mousemove", move);
            window.removeEventListener("mouseup", up);
            container?.classList.remove("vc-qt-resizing");
            if (customWidth != null) {
                void DataStore.set(WIDTH_KEY, customWidth)
                    .catch(e => logger.debug("No se pudo guardar el ancho del panel", e));
            }
            lastSignature = "";
            refresh();
        };
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
    });
    return grip;
}

function attachDrag(host: HTMLElement): void {
    const clearPointer = () => {
        window.removeEventListener("mouseup", clearPointer);
        window.removeEventListener("pointercancel", clearPointer);
        if (pointerReleaseTimer) clearTimeout(pointerReleaseTimer);
        pointerReleaseTimer = setTimeout(() => {
            pointerReleaseTimer = undefined;
            pointerDown = false;
            if (!host.classList.contains("vc-qt-dragging")) render(lastQuests);
        }, 0);
    };

    host.addEventListener("mousedown", (event: MouseEvent) => {
        if (event.button !== 0) return;
        // Protege también clics en botones y filas frente a repintados durante cuentas atrás.
        pointerDown = true;
        window.addEventListener("mouseup", clearPointer, { once: true });
        window.addEventListener("pointercancel", clearPointer, { once: true });

        const target = event.target as HTMLElement | null;
        if (!target?.closest?.(".vc-qt-overlay-head") || target.closest("button")) return;

        didDrag = false;
        const startX = event.clientX;
        const startY = event.clientY;
        const rect = host.getBoundingClientRect();
        const offsetX = event.clientX - rect.left;
        const offsetY = event.clientY - rect.top;
        host.classList.add("vc-qt-dragging");
        event.preventDefault();

        const move = rafThrottle((e: MouseEvent) => {
            if (Math.hypot(e.clientX - startX, e.clientY - startY) > 4) didDrag = true;
            const width = host.offsetWidth || rect.width;
            setPos(
                clamp(e.clientX - offsetX, 0, window.innerWidth - width - 8),
                clamp(e.clientY - offsetY, 0, window.innerHeight - 60)
            );
        });
        const up = () => {
            window.removeEventListener("mousemove", move);
            window.removeEventListener("mouseup", up);
            host.classList.remove("vc-qt-dragging");
            if (didDrag && savedPos) {
                void DataStore.set(POS_KEY, savedPos)
                    .catch(e => logger.debug("No se pudo guardar la posición del panel", e));
            }
            // Refresca tras soltar por si hubo actualizaciones de cuenta atrás durante el arrastre.
            render(lastQuests);
            // Limpia el flag tras el click inmediato del ratón.
            setTimeout(() => { didDrag = false; }, 0);
        };
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
    });

    host.addEventListener("dblclick", (event: MouseEvent) => {
        const target = event.target as HTMLElement | null;
        if (!target?.closest?.(".vc-qt-overlay-head") || target.closest("button")) return;
        savedPos = null;
        host.style.left = "";
        host.style.top = "";
        host.style.right = "";
        void DataStore.del(POS_KEY).catch(() => { });
    });

    if (!resizeBound) {
        resizeBound = true;
        window.addEventListener("resize", () => applyPos());
    }
}

function render(quests: QuestInfo[]): void {
    if (!container || pointerDown || container.classList.contains("vc-qt-dragging")) return;

    const estado = obtenerEstadoCola();
    container.dataset.qtTheme = settings.store.theme ?? "discord";
    const opacity = Number(settings.store.overlayOpacity);
    container.style.opacity = Number.isFinite(opacity) ? String(clamp(opacity, 50, 100) / 100) : "0.95";
    const hideWhenEmpty = settings.store.overlayHideWhenEmpty !== false
        && !estado.activa
        && quests.length === 0
        && !siguienteVideo(allQuests)
        && !seguimiento.pausado();
    container.style.display = hideWhenEmpty ? "none" : "";

    const width = currentWidth();
    let hash = 2166136261;
    hash = Math.imul(hash ^ mode.length, 16777619);
    hash = Math.imul(hash ^ width, 16777619);
    for (const q of quests) {
        hash = Math.imul(hash ^ Math.round(q.progress * 1000), 16777619);
        hash = Math.imul(hash ^ STATUS_ORDER[q.status], 16777619);
        if (q.expiresAt) hash = Math.imul(hash ^ q.expiresAt, 16777619);
    }
    const qSig = `${estado.activa}:${estado.fase}:${estado.questActivaId ?? ""}:${estado.cuentaAtrasSeg}:${estado.omitidas.length}`;
    const signature = `${seguimiento.pausado()}:${quests.length}:${hash}:${qSig}:${settings.store.avisosSilenciados}:${settings.store.autoInscribir}:${videoOficialVisible()?.muted ?? "none"}:${settings.store.lang}:${pipActivo()}`;
    if (signature === lastSignature) return;
    lastSignature = signature;

    container.style.width = `${width}px`;
    if (savedPos) applyPos();

    const root = el("div", "vc-qt-overlay vc-qt-overlay-mode-" + mode);
    root.classList.toggle("vc-qt-overlay-narrow", width < 320);
    root.append(buildHeader(quests, estado));

    if (mode !== "mini") {
        if (!quests.length) root.append(el("div", "vc-qt-overlay-empty", t("overlayNoQuests")));
        for (const quest of quests) root.append(buildRow(quest, estado));
    }

    container.replaceChildren(root);
    if (mode !== "mini") container.append(makeResizeGrip());
    if (savedPos) applyPos();
}

function refresh(): void {
    try {
        if (seguimiento.pausado()) { render(lastQuests); return; }
        const all = sortQuests(readQuestsFrom(getQuestStore()));
        allQuests = all;
        const quests = settings.store.overlayShowAll
            ? all
            : all.filter(q => q.status === "inProgress" || q.status === "completed");
        lastQuests = quests;
        render(quests);
    } catch (e) {
        logger.debug("Overlay de Misiones falló", e);
    }
}

function scheduleRefresh(delay = 350): void {
    if (refreshDebounce || seguimiento.pausado()) return;
    refreshDebounce = setTimeout(() => {
        refreshDebounce = undefined;
        if (!document.hidden) refresh();
    }, delay);
}

function onVisibilityChange(): void {
    if (!document.hidden) refresh();
}

function mount(): void {
    if (container) return;
    container = el("div");
    container.id = CONTAINER_ID;
    container.setAttribute("data-vc-qt", "overlay");
    document.body.appendChild(container);
    attachDrag(container);
    loadPos();
    lastSignature = "";
    refresh();
    refreshTimer = setInterval(() => {
        if (!document.hidden) refresh();
    }, 5000);
    if (!visibilityBound) {
        visibilityBound = true;
        document.addEventListener("visibilitychange", onVisibilityChange);
    }
    unsubscribe = subscribeStore(() => scheduleRefresh());
    unsubscribeTracking = seguimiento.suscribir(() => {
        if (refreshDebounce) clearTimeout(refreshDebounce);
        refreshDebounce = undefined;
        refresh();
    });
    unsubscribeQueue = suscribirEstadoCola((estado) => {
        const entrandoEnReproduccion = estado.activa
            && (estado.fase === "iniciando" || estado.fase === "ejecutando")
            && ultimaFaseCola !== estado.fase;
        ultimaFaseCola = estado.fase;
        if (entrandoEnReproduccion && mode !== "mini") {
            mode = "mini";
            customWidth = null;
            lastSignature = "";
        }
        if (!document.hidden) render(lastQuests);
    });
}

function unmount(): void {
    if (pointerReleaseTimer) clearTimeout(pointerReleaseTimer);
    pointerReleaseTimer = undefined;
    pointerDown = false;
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = undefined;
    if (refreshDebounce) clearTimeout(refreshDebounce);
    refreshDebounce = undefined;
    if (visibilityBound) {
        visibilityBound = false;
        document.removeEventListener("visibilitychange", onVisibilityChange);
    }
    unsubscribeQueue?.();
    unsubscribeQueue = undefined;
    unsubscribeTracking?.();
    unsubscribeTracking = undefined;
    unsubscribe?.();
    unsubscribe = undefined;
    container?.remove();
    container = null;
    lastSignature = "";
    ultimaFaseCola = "inactivo";
}

export function startQuestPageOverlay(): void {
    if (routerTimer) return;
    const sync = () => {
        const questsPage = isQuestPage();
        const allowed = questsPage || settings.store.flotanteGlobal !== false && /^\/(channels|discovery|store|shop|activities)(?:\/|$)/.test(location.pathname);
        const active = settings.store.showQuestPageOverlay !== false && allowed;
        if (active && !questsPage && (wasQuestPage || !container)) {
            mode = "mini";
            lastSignature = "";
            if (container) refresh();
        }
        wasQuestPage = questsPage;
        if (active) mount();
        else if (container) unmount();
    };
    routerTimer = setInterval(sync, 1000);
    routerStartTimer = setTimeout(() => {
        routerStartTimer = undefined;
        sync();
    }, 1500);
}

export function stopQuestPageOverlay(): void {
    if (routerStartTimer) clearTimeout(routerStartTimer);
    routerStartTimer = undefined;
    if (routerTimer) clearInterval(routerTimer);
    routerTimer = undefined;
    unmount();
}
