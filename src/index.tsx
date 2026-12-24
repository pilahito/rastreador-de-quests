/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { ApplicationCommandInputType } from "@api/Commands";
import * as DataStore from "@api/DataStore";
import { showNotification } from "@api/Notifications";
import { useEffect, useState } from "@webpack/common";
import definePlugin from "@utils/types";
import { RadarIcon } from "./RadarIcon";
import { recordHistory } from "./history";
import { setLang, t } from "./i18n";
import { buscarEstable } from "./actualizaciones";
import { evaluarAvisosNuevas, resumenNuevas } from "./avisos";
import { detenerCola, estadoIconoDesdeFase, obtenerEstadoCola, suscribirEstadoCola } from "./cola";
import { cancelarAccesoMision } from "./nav";
import { isMobileOnlyQuest } from "./platform";
import { startQuestPageOverlay, stopQuestPageOverlay } from "./QuestOverlay";
import { openQuestPanel, readCurrentQuests } from "./QuestPanel";
import { isExpiringSoon, QuestInfo } from "./quests";
import { settings } from "./settings";
import { seguimiento } from "./seguimiento";
import { getQuestStore, logger, QUEST_EVENTS, subscribeStore } from "./store";

const LEGACY_SEEN_KEY = "QuestTracker_seenQuestIds";
const STATE_KEY = "QuestTracker_state_v2";

type NotifyKind = "expiring" | "near" | "claim" | "mobile";

interface TrackerState {
    seen: string[];
    notified: Record<string, NotifyKind[]>;
}

const QuestChatButton: ChatBarButtonFactory = ({ isMainChat }) => {
    const [fase, setFase] = useState(() => obtenerEstadoCola().fase);
    useEffect(() => suscribirEstadoCola(est => setFase(est.fase)), []);
    if (!isMainChat || !settings.store.showChatButton) return null;
    return (
        <ChatBarButton tooltip={t("openPanel")} onClick={() => openQuestPanel()}>
            <RadarIcon estado={estadoIconoDesdeFase(fase)} />
        </ChatBarButton>
    );
};

async function loadState(): Promise<TrackerState> {
    const state = await DataStore.get<TrackerState>(STATE_KEY);
    if (state?.seen) return { seen: state.seen, notified: state.notified ?? {} };

    // Migrate v1.0 data / migrar datos de la v1.0
    const legacy = await DataStore.get<string[]>(LEGACY_SEEN_KEY);
    return { seen: Array.isArray(legacy) ? legacy : [], notified: {} };
}

function notify(title: string, body: string) {
    if (settings.store.avisosSilenciados) return;
    void showNotification({
        title,
        body,
        onClick: () => openQuestPanel()
    });
}


function logQuests(quests: QuestInfo[]) {
    logger.info(`Found / Encontradas: ${quests.length} quest(s)`);
    for (const q of quests) {
        logger.info(`- ${q.name} [${q.category}/${q.status}] ${Math.round(q.progress * 100)}% · ${q.reward} · expires ${q.expiresAt ? new Date(q.expiresAt).toISOString() : "?"}`);
    }
}

let updateTimer: ReturnType<typeof setInterval> | undefined;
let ultimoAvisoActualizacion: string | undefined;
async function comprobarActualizaciones() {
    if (!activo || !settings.store.avisarActualizaciones) return;
    const r = await buscarEstable();
    if (!activo || !settings.store.avisarActualizaciones || settings.store.avisosSilenciados) return;
    if (r.tipo === "disponible" && r.tag !== ultimoAvisoActualizacion) {
        ultimoAvisoActualizacion = r.tag;
        notify(t("updateAvailable", { version: r.tag }), t("updateNotifyHint"));
    }
}
let checking = false;
let pending = false;
let activo = false;
let bajaSeguimiento: (() => void) | undefined;

async function checkForChanges() {
    const ticket = seguimiento.comenzar();
    if (!activo || ticket === undefined) return;
    if (checking) {
        pending = true;
        return;
    }
    checking = true;
    try {
        setLang(settings.store.lang);
        const { quests } = readCurrentQuests();
        if (!quests.length) return;
        if (settings.store.logToConsole && settings.store.proteccionPrivacidad === false) logQuests(quests);

        const state = await loadState();
        if (!activo || !seguimiento.vigente(ticket)) return;
        if (settings.store.guardarHistorial !== false) await recordHistory(quests);
        if (!activo || !seguimiento.vigente(ticket)) return;
        const s = settings.store;
        const firstRun = state.seen.length === 0;
        const seen = new Set(state.seen);

        const mark = (id: string, kind: NotifyKind) => {
            const list = state.notified[id] ?? (state.notified[id] = []);
            if (list.includes(kind)) return false;
            list.push(kind);
            return true;
        };

        const seenPrevios = [...state.seen];
        const avisosNuevas = evaluarAvisosNuevas(quests, seenPrevios, {
            firstRun,
            notifyNew: s.notifyNew,
            autoOpenOnNew: s.autoOpenOnNew === true,
            avisosSilenciados: s.avisosSilenciados === true,
        });
        if (avisosNuevas.nuevas.length === 1) {
            const q = avisosNuevas.nuevas[0];
            notify(t("notifNewTitle"), `${q.name} — ${t("reward")}: ${q.reward}`);
        } else if (avisosNuevas.nuevas.length > 1) {
            notify(
                t("notifNewGroupTitle", { n: avisosNuevas.nuevas.length }),
                resumenNuevas(avisosNuevas.nuevas),
            );
        }

        for (const q of quests) {
            seen.add(q.id);

            if (firstRun) {
                // Remember what was already true so we don't spam on first run
                if (q.status === "completed") mark(q.id, "claim");
                continue;
            }

            // Quests que solo valida la app móvil: recordatorio para hacerlas en el teléfono.
            if (s.notifyMobile !== false && isMobileOnlyQuest(q)
                && (q.status === "available" || q.status === "inProgress") && mark(q.id, "mobile")) {
                notify(t("notifMobileTitle"), `${q.name} — ${t("notifMobileBody")}`);
            }

            if (s.notifyExpiring && q.status !== "claimed" && isExpiringSoon(q, s.expiryHours ?? 24) && mark(q.id, "expiring")) {
                notify(t("notifExpiringTitle"), `${q.name} — ${t("timeLeft")}: ${new Date(q.expiresAt!).toLocaleString()}`);
            }

            if (s.notifyNearComplete && q.status === "inProgress" && q.progress * 100 >= (s.nearCompletePercent ?? 80) && mark(q.id, "near")) {
                notify(t("notifNearTitle"), `${q.name}: ${t("notifNearBody", { p: Math.round(q.progress * 100) })}`);
            }

            if (s.notifyClaimable && q.status === "completed" && mark(q.id, "claim")) {
                notify(t("notifClaimTitle"), `${q.name} — ${q.reward}. ${t("notifClaimBody")}`);
            }
        }

        // Forget flags of quests that no longer exist / olvidar flags de quests que ya no existen
        const current = new Set(quests.map(q => q.id));
        for (const id of Object.keys(state.notified)) if (!current.has(id)) delete state.notified[id];

        if (firstRun) logger.info(`${t("firstRun")} (${quests.length})`);
        // Solo se escribe si algo cambió de verdad (evita escrituras en IndexedDB cada minuto).
        const nextState: TrackerState = { seen: [...seen].slice(-1000), notified: state.notified };
        const serialized = JSON.stringify(nextState);
        if (serialized !== lastSavedState) {
            await DataStore.set(STATE_KEY, nextState);
            lastSavedState = serialized;
        }
        if (avisosNuevas.abrirPanel && activo && !seguimiento.pausado()) {
            openQuestPanel();
        }
    } catch (e) {
        logger.error("Quest check failed / Falló la comprobación de Quests", e);
    } finally {
        checking = false;
        if (pending) {
            pending = false;
            scheduleCheck();
        }
    }
}

let debounceTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleCheck() {
    if (!activo || seguimiento.pausado()) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => void checkForChanges(), 1500);
}

let unsubscribeStore: (() => void) | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let intervalTimer: ReturnType<typeof setInterval> | undefined;
let lastSavedState = "";

function attachToStore(attempt = 0) {
    if (getQuestStore(attempt > 0)) {
        unsubscribeStore = subscribeStore(scheduleCheck);
        scheduleCheck();
        return;
    }
    if (attempt === 6) {
        logger.warn(
            "Quest store not found yet. Open Discover → Quests once. / " +
            "Todavía no encuentro el store de Quests. Abre Descubrir → Quests una vez."
        );
    }
    // Keep retrying slowly / seguir reintentando despacio
    retryTimer = setTimeout(() => attachToStore(attempt + 1), attempt < 6 ? 5000 : 60_000);
}

export default definePlugin({
    name: "RastreadorDeQuests",
    description: "GhostQuest — panel de misiones, cola secuencial con ritmo humano, avisos e historial local.",
    searchTerms: ["ghostquest", "rastreador", "quests", "misiones", "recompensas", "discord"],
    authors: [{ name: "pilahito", id: 0n }],
    tags: ["Utility", "Notifications", "Commands"],
    dependencies: ["CommandsAPI", "ChatInputButtonAPI", "UserSettingsAPI"],

    settings,

    chatBarButton: {
        icon: RadarIcon,
        render: QuestChatButton
    },

    toolboxActions: {
        "GhostQuest": () => {
            setLang(settings.store.lang);
            openQuestPanel();
        }
    },

    commands: [
        {
            name: "quests",
            description: "Open the GhostQuest panel / Abre el panel de GhostQuest",
            inputType: ApplicationCommandInputType.BUILT_IN,
            execute() {
                setLang(settings.store.lang);
                openQuestPanel();
            }
        }
    ],

    // We only LISTEN to these events / solo ESCUCHAMOS estos eventos
    flux: Object.fromEntries(QUEST_EVENTS.map(ev => [ev, () => scheduleCheck()])),

    /** Public read-only helper for other plugins / devtools. */
    getQuests: () => readCurrentQuests().quests,
    openPanel: openQuestPanel,

    start() {
        activo = true;
        seguimiento.cambiar(settings.store.seguimientoPausado === true);
        bajaSeguimiento = seguimiento.suscribir(pausado => {
            if (pausado) detenerCola();
            if (pausado) {
                cancelarAccesoMision();
                clearTimeout(debounceTimer);
                pending = false;
            } else {
                scheduleCheck();
            }
        });
        setLang(settings.store.lang);
        startQuestPageOverlay();
        void comprobarActualizaciones();
        updateTimer = setInterval(() => void comprobarActualizaciones(), 60 * 60_000);
        retryTimer = setTimeout(() => attachToStore(0), 3000);
        // Periodic re-check for time-based warnings / comprobación periódica de caducidad
        intervalTimer = setInterval(scheduleCheck, 5 * 60_000);

    },

    stop() {
        detenerCola();
        cancelarAccesoMision();
        activo = false;
        clearInterval(updateTimer);
        updateTimer = undefined;
        pending = false;
        bajaSeguimiento?.();
        bajaSeguimiento = undefined;
        clearTimeout(retryTimer);
        clearTimeout(debounceTimer);
        clearInterval(intervalTimer);
        unsubscribeStore?.();
        unsubscribeStore = undefined;
        stopQuestPageOverlay();
    }
});
