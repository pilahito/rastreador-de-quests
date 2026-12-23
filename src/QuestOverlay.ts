/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * QuestTracker — panel flotante con el progreso dentro de la página de Misiones.
 *
 * Se monta solo en Discord → Misiones (/quest-home) y muestra todas las Quests con su
 * progreso, recompensa, tiempo restante y estado. Desde su cabecera puedes:
 *   - arrastrarlo a donde quieras (y recuerda la posición),
 *   - abrir el panel completo,
 *   - maximizar/restaurar (más ancho y con detalle),
 *   - minimizar a una pastilla.
 * Vive en su propio contenedor (nunca dentro del DOM de React de Discord) para no
 * romper la página si Discord cambia.
 */

import * as DataStore from "@api/DataStore";

import { iniciarCola } from "./cola";
import { colaVideos, siguienteVideo, siguienteJuego } from "./acciones";
import { abrirSiguienteVideo, abrirSiguienteJuego, alternarAudioVideo, alternarMinirreproductor, pipActivo, videoOficialVisible } from "./nav";
import { formatDuration, StringKey, t } from "./i18n";
import { isConsoleOnlyQuest, isMobileOnlyQuest } from "./platform";
import { radarIconNode } from "./RadarIcon";
import { openQuestPanel } from "./QuestPanel";
import { isExpiringSoon, QuestInfo, QuestStatus, readQuestsFrom } from "./quests";
import { alternarSeguimiento, settings } from "./settings";
import { seguimiento } from "./seguimiento";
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
let refreshTimer: ReturnType<typeof setInterval> | undefined;
let refreshDebounce: ReturnType<typeof setTimeout> | undefined;
let unsubscribe: (() => void) | undefined;
let unsubscribeTracking: (() => void) | undefined;
let lastQuests: QuestInfo[] = [];
let allQuests: QuestInfo[] = [];
let wasQuestPage = false;
let resizeBound = false;
let visibilityBound = false;
let lastSignature = "";
let mode: OverlayMode = "mini";

function setMode(next: OverlayMode): void {
    mode = next;
    customWidth = null;
    void DataStore.del(WIDTH_KEY).catch(() => { });
    lastSignature = "";
    refresh();
}

/**
 * ¿Estamos en la página de Misiones de Discord?
 * Solo mira la ruta: leer `document.body.innerText` cada segundo obliga a Discord a
 * recalcular el layout de toda la página y era el mayor coste del panel.
 */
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

function iconButton(icon: string, title: string, onClick: () => void): HTMLButtonElement {
    const button = el("button", "vc-qt-overlay-icon", icon);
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

function quickControls(paused: boolean, compact = false): HTMLElement {
    const quick = el("div", compact ? "vc-qt-overlay-actions vc-qt-compact-actions" : "vc-qt-quick");
    const queue = iconButton(compact ? "▶▶" : "▶▶ " + t("queueStart"), t("queueStart"), () => iniciarCola());
    const videoCount = colaVideos(allQuests).length;
    queue.title = `${t("queueStart")} · ${videoCount} ${t("queueCompatible")}`;
    queue.disabled = paused;
    quick.append(queue);
    const next = iconButton(compact ? "▶" : "▶ " + t("nextVideo"), t("nextVideo"), () => abrirSiguienteVideo(readQuestsFrom(getQuestStore(true))));
    next.disabled = paused || !siguienteVideo(allQuests);
    const video = videoOficialVisible();
    if (!compact || (!video && !pipActivo())) quick.append(next);
    if (video || pipActivo()) {
        const mini = iconButton(compact ? "▣" : "▣ " + t(pipActivo() ? "closePip" : "openPip"), t(pipActivo() ? "closePip" : "openPip"), () => {
            void alternarMinirreproductor().finally(() => { lastSignature = ""; refresh(); });
        });
        mini.setAttribute("aria-pressed", String(pipActivo()));
        quick.append(mini);
    }
    if (!compact) {
        const game = iconButton("🎮 " + t("nextGame"), t("nextGame"), () => abrirSiguienteJuego(readQuestsFrom(getQuestStore(true))));
        game.disabled = paused || !siguienteJuego(allQuests);
        quick.append(game);
    }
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

function buildHeader(quests: QuestInfo[]): HTMLElement {
    const head = el("div", "vc-qt-overlay-head");
    const title = el("div", "vc-qt-overlay-title");
    const paused = seguimiento.pausado();
    const inProgress = quests.filter(q => q.status === "inProgress").length;
    const claimable = quests.filter(q => q.status === "completed").length;
    title.append(radarIconNode(mode === "mini" ? 16 : 18), el("span", "vc-qt-brand-label", t("overlayTitle")));
    title.title = `${t("overlayTitle")} · ${t(paused ? "trackingPaused" : "trackingLive")} · ${inProgress} ${t("summaryInProgress")} · ${claimable} ${t("summaryClaimable")}`;
    const control = iconButton(paused ? "⏵" : "Ⅱ", t(paused ? "trackingResume" : "trackingPause"), alternarSeguimiento);
    control.setAttribute("aria-pressed", String(paused));

    if (mode === "mini") {
        const actions = quickControls(paused, true);
        actions.prepend(control);
        actions.append(iconButton("▢", t("overlayExpand"), () => setMode("normal")));
        const dot = el("span", "vc-qt-mini-dot");
        dot.classList.toggle("vc-qt-mini-paused", paused);
        dot.title = t(paused ? "trackingPaused" : "trackingLive");
        title.append(dot);
        head.append(title, actions);
        return head;
    }

    const actions = el("div", "vc-qt-overlay-actions");
    actions.append(control,
        iconButton("—", t("overlayMinimize"), () => setMode("mini")),
        iconButton("⛶", t(mode === "wide" ? "overlayRestore" : "overlayMaximize"), () => setMode(mode === "wide" ? "normal" : "wide")),
        iconButton("▤", t("overlayOpenPanel"), () => openQuestPanel())
    );
    head.append(title, actions);
    const wrap = el("div");
    wrap.append(head, el("div", "vc-qt-overlay-summary", t(paused ? "trackingPaused" : "trackingLive")), quickControls(paused));
    wrap.append(el("div", "vc-qt-overlay-summary", `${inProgress} ${t("summaryInProgress")} · ${claimable} ${t("summaryClaimable")}`));
    return wrap;
}

function buildRow(quest: QuestInfo): HTMLElement {
    const pct = Math.round(quest.progress * 100);
    const mobileOnly = isMobileOnlyQuest(quest);
    const consoleOnly = isConsoleOnlyQuest(quest) && (quest.status === "inProgress" || quest.status === "available");
    const row = el("div", "vc-qt-overlay-row vc-qt-overlay-row-" + quest.status);
    row.title = `${quest.name} · ${quest.reward} · ${pct}%`;
    row.addEventListener("click", () => openQuestPanel());

    const top = el("div", "vc-qt-overlay-top");
    const name = el("div", "vc-qt-overlay-name", quest.name);
    const pctEl = el("span", "vc-qt-overlay-pct", `${pct}%`);
    const status = el("span", "vc-qt-overlay-status vc-qt-overlay-status-" + (mobileOnly || consoleOnly ? "mobile" : quest.status),
        t(mobileOnly ? "overlayMobile" : consoleOnly ? "platformConsole" : STATUS_KEYS[quest.status]));
    if (mobileOnly || consoleOnly) status.title = t(mobileOnly ? "mobileOnly" : "consoleOnly");
    top.append(name, pctEl, status);

    const bar = el("div", "vc-qt-overlay-bar");
    const fill = el("div", "vc-qt-overlay-fill vc-qt-overlay-fill-" + quest.status);
    fill.style.width = `${pct}%`;
    bar.append(fill);

    const meta = el("div", "vc-qt-overlay-meta");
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
/* Arrastrar y recordar la posición / drag and remember position       */
/* ------------------------------------------------------------------ */

let savedPos: { left: number; top: number; } | null = null;
let customWidth: number | null = null;
let posRequested = false;

const MIN_WIDTH = 280;

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

function defaultWidth(): number {
    return mode === "wide" ? 440 : mode === "mini" ? 248 : 296;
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

/** Agrupa eventos de ratón por frame: mover/redimensionar sin forzar layout en cada píxel. */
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
    // Durante el arrastre basta con cambiar el ancho; se repinta una vez al soltar.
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

/** Asa de la esquina para ensanchar el panel arrastrando. */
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
            // Un solo repintado al soltar.
            lastSignature = "";
            refresh();
        };
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
    });
    return grip;
}

function attachDrag(host: HTMLElement): void {
    host.addEventListener("mousedown", (event: MouseEvent) => {
        if (event.button !== 0) return;
        const target = event.target as HTMLElement | null;
        if (!target?.closest?.(".vc-qt-overlay-head") || target.closest("button")) return;

        const rect = host.getBoundingClientRect();
        const offsetX = event.clientX - rect.left;
        const offsetY = event.clientY - rect.top;
        host.classList.add("vc-qt-dragging");
        event.preventDefault();

        const move = rafThrottle((e: MouseEvent) => {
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
            if (savedPos) {
                void DataStore.set(POS_KEY, savedPos)
                    .catch(e => logger.debug("No se pudo guardar la posición del panel", e));
            }
        };
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
    });

    // Doble clic en la cabecera: vuelve a la esquina por defecto.
    host.addEventListener("dblclick", (event: MouseEvent) => {
        const target = event.target as HTMLElement | null;
        if (!target?.closest?.(".vc-qt-overlay-head") || target.closest("button")) return;
        savedPos = null;
        host.style.left = "";
        host.style.top = "";
        host.style.right = "";
        void DataStore.del(POS_KEY).catch(() => { });
    });

    // Un único listener de resize en toda la sesión (antes se acumulaba uno por montaje).
    if (!resizeBound) {
        resizeBound = true;
        window.addEventListener("resize", () => applyPos());
    }
}
function render(quests: QuestInfo[]): void {
    if (!container) return;

    // Opacidad y ocultar-cuando-vacío se aplican siempre, aunque el resto no cambie.
    container.dataset.qtTheme = settings.store.theme ?? "discord";
    const opacity = Number(settings.store.overlayOpacity);
    container.style.opacity = Number.isFinite(opacity) ? String(clamp(opacity, 50, 100) / 100) : "0.95";
    const hideWhenEmpty = settings.store.overlayHideWhenEmpty !== false && quests.length === 0 && !siguienteVideo(allQuests) && !seguimiento.pausado();
    container.style.display = hideWhenEmpty ? "none" : "";

    const width = currentWidth();
    // Hash barato en vez de JSON.stringify de todas las Quests.
    let hash = 2166136261;
    hash = Math.imul(hash ^ mode.length, 16777619);
    hash = Math.imul(hash ^ width, 16777619);
    for (const q of quests) {
        hash = Math.imul(hash ^ Math.round(q.progress * 1000), 16777619);
        hash = Math.imul(hash ^ STATUS_ORDER[q.status], 16777619);
        if (q.expiresAt) hash = Math.imul(hash ^ q.expiresAt, 16777619);
    }
    const signature = `${seguimiento.pausado()}:${quests.length}:${hash}:${settings.store.avisosSilenciados}:${siguienteVideo(allQuests)?.id ?? ""}:${videoOficialVisible()?.muted ?? "none"}::${settings.store.lang}:${pipActivo()}:${siguienteJuego(allQuests)?.id ?? ""}`;
    if (signature === lastSignature) return;
    lastSignature = signature;

    container.style.width = `${width}px`;
    if (savedPos) applyPos();

    const root = el("div", "vc-qt-overlay vc-qt-overlay-mode-" + mode);
    root.classList.toggle("vc-qt-overlay-narrow", width < 320);
    root.append(buildHeader(quests));

    if (mode !== "mini") {
        if (!quests.length) root.append(el("div", "vc-qt-overlay-empty", t("overlayNoQuests")));
        for (const quest of quests) root.append(buildRow(quest));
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
        // Por defecto solo lo que importa: en curso y recompensas por reclamar.
        const quests = settings.store.overlayShowAll
            ? all
            : all.filter(q => q.status === "inProgress" || q.status === "completed");
        lastQuests = quests;
        render(quests);
    } catch (e) {
        logger.debug("Overlay de Misiones falló", e);
    }
}

/** Refresco agrupado: varios eventos del store seguidos no repintan varias veces. */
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
    // Refresco de respaldo cada 5 s: los cambios reales llegan por el store (agrupados) y
    // nada de trabajo con la ventana minimizada. El store y los avisos siguen al día.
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
}

function unmount(): void {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = undefined;
    if (refreshDebounce) clearTimeout(refreshDebounce);
    refreshDebounce = undefined;
    if (visibilityBound) {
        visibilityBound = false;
        document.removeEventListener("visibilitychange", onVisibilityChange);
    }
    unsubscribeTracking?.();
    unsubscribeTracking = undefined;
    unsubscribe?.();
    unsubscribe = undefined;
    container?.remove();
    container = null;
    lastSignature = "";
}

/** Arranca el vigilante de ruta: monta/desmonta el panel al entrar/salir de Misiones. */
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
    setTimeout(sync, 1500);
}

export function stopQuestPageOverlay(): void {
    if (routerTimer) clearInterval(routerTimer);
    routerTimer = undefined;
    unmount();
}
