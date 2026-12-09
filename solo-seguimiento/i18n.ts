/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export type Lang = "es" | "en" | "pt";

const es = {
    panelTitle: "Quests de Discord",
    panelSubtitle: "Progreso real, avisos e historial local de tus misiones.",
    openPanel: "Abrir panel de Quests",
    close: "Cerrar",
    refresh: "Actualizar",
    tabQuests: "Quests",
    tabHistory: "Historial",
    search: "Buscar por nombre, juego o recompensa…",
    filterStatus: "Estado",
    filterType: "Tipo",
    filterPlatform: "Plataforma",
    platformMobile: "Móvil",
    platformConsole: "Consola",
    sortBy: "Ordenar",
    all: "Todas",
    statusAvailable: "Sin aceptar",
    statusInProgress: "En curso",
    statusCompleted: "Completada",
    statusClaimed: "Reclamada",
    statusExpired: "Caducada",
    typeVideo: "Ver vídeo",
    typePlay: "Jugar",
    typeStream: "Stream",
    typeActivity: "Actividad",
    typeOther: "Otra",
    sortExpiry: "Caduca antes",
    sortProgress: "Más progreso",
    sortName: "Nombre",
    sortNewest: "Más nuevas",
    reward: "Recompensa",
    progress: "Progreso",
    timeLeft: "Quedan",
    expired: "Caducada",
    noExpiry: "Sin fecha de fin",
    minutes: "min",
    of: "de",
    summaryInProgress: "en curso",
    summaryClaimable: "por reclamar",
    summaryExpiring: "caducan pronto",
    claimableHint: "¡Completada! Reclama tu recompensa tú mismo en Discord.",
    acceptHint: "Acéptala en Discord para empezar a sumar progreso.",
    playHint: "Juega con Discord abierto para avanzar.",
    streamHint: "Haz stream del juego en una llamada para avanzar.",
    videoHint: "Mira el vídeo desde la propia Quest en Discord.",
    openInDiscord: "Abrir en Discord",
    openGame: "Página del juego",
    externalNote: "Se abre fuera de Discord: no suma progreso.",
    externalConfirm: "¿Abrir este enlace en tu navegador? Discord no suma progreso.",
    emptyQuests: "No hay Quests que coincidan.",
    storeMissing: "No encuentro el store de Quests. Abre una vez Descubrir → Quests y pulsa Actualizar.",
    emptyHistory: "Todavía no hay Quests completadas en el historial.",
    clearHistory: "Borrar historial",
    historyCleared: "Historial borrado",
    completedOn: "Completada",
    claimedOn: "Reclamada",
    firstRun: "Primera ejecución: Quests registradas sin avisar",
    notifNewTitle: "Quest nueva disponible",
    notifMobileTitle: "Quest solo para móvil",
    notifMobileBody: "Ábrela en la app de Discord del teléfono para completarla.",
    notifExpiringTitle: "Quest a punto de caducar",
    notifNearTitle: "¡Casi la tienes!",
    notifNearBody: "llevas un {p}% de progreso",
    notifClaimTitle: "Ya puedes reclamar tu recompensa",
    notifClaimBody: "Reclámala tú en Discord → Quests",
    readOnlyFooter: "El rastreador no completa, simula ni reclama nada: solo te informa.",
    consoleOnly: "Solo se puede hacer en consola.",
    mobileOnly: "Solo se puede hacer desde el móvil (app de Discord).",
    mobileQR: "Ver QR en el móvil",
    mobileQRFailed: "Abre la Quest en Misiones y pulsa «Ver en el móvil».",
    overlayTitle: "Progreso de Misiones",
    overlayOpenPanel: "Abrir panel",
    overlayNoQuests: "No hay Quests disponibles.",
    overlayClaimable: "¡Recompensa lista!",
    overlayMinimize: "Minimizar",
    overlayExpand: "Expandir",
    overlayMaximize: "Maximizar",
    overlayRestore: "Restaurar tamaño",
    overlayResize: "Arrastra para ensanchar",
    overlayMobile: "Móvil",
    overlayMobileHint: "Hazla en el móvil",
    language: "Idioma",
    theme: "Tema",
    questCount: "misiones",
};

const en = {
    panelTitle: "Discord Quests",
    panelSubtitle: "Track actual quest progress, notifications and local history.",
    openPanel: "Open Quest panel",
    close: "Close",
    refresh: "Refresh",
    tabQuests: "Quests",
    tabHistory: "History",
    search: "Search by name, game or reward…",
    filterStatus: "Status",
    filterType: "Type",
    filterPlatform: "Platform",
    platformMobile: "Mobile",
    platformConsole: "Console",
    sortBy: "Sort",
    all: "All",
    statusAvailable: "Not accepted",
    statusInProgress: "In progress",
    statusCompleted: "Completed",
    statusClaimed: "Claimed",
    statusExpired: "Expired",
    typeVideo: "Watch video",
    typePlay: "Play",
    typeStream: "Stream",
    typeActivity: "Activity",
    typeOther: "Other",
    sortExpiry: "Expires first",
    sortProgress: "Most progress",
    sortName: "Name",
    sortNewest: "Newest",
    reward: "Reward",
    progress: "Progress",
    timeLeft: "Left",
    expired: "Expired",
    noExpiry: "No end date",
    minutes: "min",
    of: "of",
    summaryInProgress: "in progress",
    summaryClaimable: "to claim",
    summaryExpiring: "expiring soon",
    claimableHint: "Completed! Claim your reward yourself in Discord.",
    acceptHint: "Accept it in Discord to start earning progress.",
    playHint: "Play with Discord open to make progress.",
    streamHint: "Stream the game in a call to make progress.",
    videoHint: "Watch the video from the Quest itself in Discord.",
    openInDiscord: "Open in Discord",
    openGame: "Game page",
    externalNote: "Opens outside Discord: it does not add progress.",
    externalConfirm: "Open this link in your browser? It does not add Discord progress.",
    emptyQuests: "No Quests match.",
    storeMissing: "Quest store not found. Open Discover → Quests once and press Refresh.",
    emptyHistory: "No completed Quests in the history yet.",
    clearHistory: "Clear history",
    historyCleared: "History cleared",
    completedOn: "Completed",
    claimedOn: "Claimed",
    firstRun: "First run: Quests recorded silently",
    notifNewTitle: "New Quest available",
    notifMobileTitle: "Mobile-only Quest",
    notifMobileBody: "Open it in Discord's mobile app to complete it.",
    notifExpiringTitle: "Quest about to expire",
    notifNearTitle: "Almost there!",
    notifNearBody: "you are at {p}% progress",
    notifClaimTitle: "You can claim your reward",
    notifClaimBody: "Claim it yourself in Discord → Quests",
    readOnlyFooter: "The tracker never completes, simulates or claims anything: it only informs you.",
    consoleOnly: "Console only.",
    mobileOnly: "Mobile app only (Discord's mobile app).",
    mobileQR: "Show mobile QR",
    mobileQRFailed: "Open the Quest on Misiones and press “View on mobile”.",
    overlayTitle: "Quest progress",
    overlayOpenPanel: "Open panel",
    overlayNoQuests: "No quests available.",
    overlayClaimable: "Reward ready!",
    overlayMinimize: "Minimize",
    overlayExpand: "Expand",
    overlayMaximize: "Maximize",
    overlayRestore: "Restore size",
    overlayResize: "Drag to widen",
    overlayMobile: "Mobile",
    overlayMobileHint: "Do it on your phone",
    language: "Language",
    theme: "Theme",
    questCount: "quests",
};

const pt = {
    panelTitle: "Missões do Discord",
    panelSubtitle: "Acompanhe o progresso real, os avisos e o histórico local.",
    openPanel: "Abrir painel de missões",
    close: "Fechar",
    refresh: "Atualizar",
    tabQuests: "Missões",
    tabHistory: "Histórico",
    search: "Buscar por nome, jogo ou recompensa…",
    filterStatus: "Estado",
    filterType: "Tipo",
    filterPlatform: "Plataforma",
    platformMobile: "Celular",
    platformConsole: "Console",
    sortBy: "Ordenar",
    all: "Todas",
    statusAvailable: "Não aceita",
    statusInProgress: "Em andamento",
    statusCompleted: "Concluída",
    statusClaimed: "Resgatada",
    statusExpired: "Expirada",
    typeVideo: "Assistir ao vídeo",
    typePlay: "Jogar",
    typeStream: "Transmitir",
    typeActivity: "Atividade",
    typeOther: "Outra",
    sortExpiry: "Expiram primeiro",
    sortProgress: "Maior progresso",
    sortName: "Nome",
    sortNewest: "Mais recentes",
    reward: "Recompensa",
    progress: "Progresso",
    timeLeft: "Restam",
    expired: "Expirada",
    noExpiry: "Sem data de término",
    minutes: "min",
    of: "de",
    summaryInProgress: "em andamento",
    summaryClaimable: "para resgatar",
    summaryExpiring: "expiram em breve",
    claimableHint: "Concluída! Resgate sua recompensa no Discord.",
    acceptHint: "Aceite a missão no Discord para começar a progredir.",
    playHint: "Jogue com o Discord aberto para progredir.",
    streamHint: "Transmita o jogo em uma chamada para progredir.",
    videoHint: "Assista ao vídeo na própria missão no Discord.",
    openInDiscord: "Abrir no Discord",
    openGame: "Página do jogo",
    externalNote: "Abre fora do Discord e não conta para o progresso.",
    externalConfirm: "Abrir este link no navegador? Não contará para o progresso.",
    emptyQuests: "Nenhuma missão encontrada.",
    storeMissing: "Abra Descobrir → Missões no Discord e clique em Atualizar.",
    emptyHistory: "Nenhuma missão concluída no histórico.",
    clearHistory: "Limpar histórico",
    historyCleared: "Histórico limpo",
    completedOn: "Concluída em",
    claimedOn: "Resgatada em",
    firstRun: "Primeira execução: missões registradas sem avisos",
    notifNewTitle: "Nova missão disponível",
    notifMobileTitle: "Missão exclusiva para celular",
    notifMobileBody: "Abra no Discord do celular para concluí-la.",
    notifExpiringTitle: "Missão prestes a expirar",
    notifNearTitle: "Quase lá!",
    notifNearBody: "você atingiu {p}% de progresso",
    notifClaimTitle: "Você já pode resgatar sua recompensa",
    notifClaimBody: "Resgate no Discord → Missões",
    readOnlyFooter: "Este rastreador só informa: não conclui, simula nem resgata nada.",
    consoleOnly: "Disponível apenas em console.",
    mobileOnly: "Disponível apenas no aplicativo do Discord para celular.",
    mobileQR: "Ver código QR no celular",
    mobileQRFailed: "Abra a missão e toque em «Ver no celular».",
    overlayTitle: "Progresso das missões",
    overlayOpenPanel: "Abrir painel",
    overlayNoQuests: "Nenhuma missão disponível.",
    overlayClaimable: "Recompensa disponível!",
    overlayMinimize: "Minimizar",
    overlayExpand: "Expandir",
    overlayMaximize: "Maximizar",
    overlayRestore: "Restaurar tamanho",
    overlayResize: "Arraste para ampliar",
    overlayMobile: "Celular",
    overlayMobileHint: "Conclua no celular",
    language: "Idioma",
    theme: "Tema",
    questCount: "missões",
};

const strings = { es, en, pt };
const locales = { es: "es-ES", en: "en-US", pt: "pt-BR" };

export type StringKey = keyof typeof es;

let currentLang: Lang = "es";

export function setLang(lang: string | undefined, locale = globalThis.document?.documentElement?.lang || globalThis.navigator?.language || "es") {
    if (lang === "es" || lang === "en" || lang === "pt") {
        currentLang = lang;
        return;
    }
    // "auto": follow Discord / browser locale
    const prefix = locale.toLowerCase().split(/[-_]/)[0];
    currentLang = prefix === "es" || prefix === "pt" ? prefix : "en";
}

export function getLang(): Lang {
    return currentLang;
}

export function t(key: StringKey, vars?: Record<string, string | number>): string {
    let s: string = strings[currentLang]?.[key] ?? es[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
}

/** "2 d 4 h", "3 h 12 min", "45 min" */
export function formatDuration(ms: number): string {
    if (ms <= 0) return t("expired");
    const min = Math.floor(ms / 60000);
    const d = Math.floor(min / 1440);
    const h = Math.floor((min % 1440) / 60);
    const m = min % 60;
    if (d > 0) return `${d} d ${h} h`;
    if (h > 0) return `${h} h ${m} ${t("minutes")}`;
    return `${Math.max(m, 1)} ${t("minutes")}`;
}

export function formatDate(d: Date | number | undefined): string {
    if (d == null) return "?";
    try {
        return new Date(d).toLocaleString(locales[currentLang], { dateStyle: "medium", timeStyle: "short" });
    } catch {
        return new Date(d).toISOString();
    }
}
