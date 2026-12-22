/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 pilahito
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { RenderModalProps } from "@vencord/discord-types";
import { Modal, openModal, showToast, TextInput, useEffect, useMemo, useState } from "@webpack/common";

import { RadarIcon } from "./RadarIcon";
import { colaVideos, imagenPrivada, puedeAbrirVideo } from "./acciones";
import { buscarEstable, REPOSITORIO, type ResultadoActualizacion, VERSION_RASTREADOR } from "./actualizaciones";
import { iniciarCola } from "./cola";
import { compararProgreso, consolas } from "./consola";
import { clearHistory, getHistory, HistoryEntry } from "./history";
import { formatDate, formatDuration, setLang, StringKey, t } from "./i18n";
import { abrirMision, abrirSiguienteVideo, abrirSiguienteJuego, openExternal, openMobileQuestQR } from "./nav";
import { platformOfQuest, QuestPlatform } from "./platform";
import { isExpiringSoon, QuestInfo, QuestStatus, readQuestsFrom, SortKey, sortQuests, TaskCategory } from "./quests";
import { alternarSeguimiento, langs, settings, themes } from "./settings";
import { getQuestStore, subscribeStore } from "./store";
import { seguimiento } from "./seguimiento";

const STATUS_KEYS: Record<QuestStatus, StringKey> = {
    available: "statusAvailable",
    inProgress: "statusInProgress",
    completed: "statusCompleted",
    claimed: "statusClaimed",
    expired: "statusExpired"
};

const TYPE_KEYS: Record<TaskCategory, StringKey> = {
    video: "typeVideo",
    play: "typePlay",
    stream: "typeStream",
    activity: "typeActivity",
    other: "typeOther"
};

const TYPE_ICONS: Record<TaskCategory, string> = {
    video: "▶",
    play: "🎮",
    stream: "📡",
    activity: "🧩",
    other: "★"
};

const SORT_KEYS: Record<SortKey, StringKey> = {
    expiry: "sortExpiry",
    progress: "sortProgress",
    name: "sortName",
    newest: "sortNewest"
};

export function readCurrentQuests(force = false): { quests: QuestInfo[]; found: boolean; } {
    const store = getQuestStore(force);
    return { quests: readQuestsFrom(store), found: !!store };
}

function useLiveQuests() {
    const [state, setState] = useState(() => readCurrentQuests());
    const [, setTick] = useState(0);

    useEffect(() => {
        // Varios eventos del store seguidos no deben provocar varios renders: se agrupan.
        let pending: ReturnType<typeof setTimeout> | undefined;
        const update = () => {
            if (pending || seguimiento.pausado()) return;
            pending = setTimeout(() => {
                pending = undefined;
                if (!seguimiento.pausado()) setState(readCurrentQuests());
            }, 250);
        };
        const unsub = subscribeStore(update);
        const baja = seguimiento.suscribir(pausado => {
            if (pending) clearTimeout(pending);
            pending = undefined;
            if (!pausado) update();
        });
        const timer = setInterval(() => { if (!seguimiento.pausado()) { setState(readCurrentQuests()); setTick(n => n + 1); } }, 30_000);
        return () => {
            baja();
            unsub();
            clearInterval(timer);
            if (pending) clearTimeout(pending);
        };
    }, []);

    return [state, () => {
        const nuevo = readCurrentQuests(true);
        setState(nuevo);
        return nuevo;
    }] as const;
}

function Chip({ active, onClick, children }: { active: boolean; onClick(): void; children: React.ReactNode; }) {
    return (
        <button type="button" className={"vc-qt-chip" + (active ? " vc-qt-chip-active" : "")} onClick={onClick}>
            {children}
        </button>
    );
}

function minutes(sec: number) {
    return Math.floor(sec / 60);
}

function hintFor(q: QuestInfo): string | undefined {
    if (q.status === "completed") return t("claimableHint");
    const platform = platformOfQuest(q);
    if (platform === "mobile") return t("mobileOnly");
    if (platform === "console") return t("consoleOnly");
    if (q.status === "available") return t("acceptHint");
    if (q.status !== "inProgress") return undefined;
    switch (q.category) {
        case "play": return t("playHint");
        case "stream": return t("streamHint");
        case "video": return t("videoHint");
        default: return undefined;
    }
}

function QuestCard({ q, comprobar }: { q: QuestInfo; comprobar: () => { quests: QuestInfo[]; }; }) {
    const [lectura, setLectura] = useState<{ key: StringKey; time: number; } | null>(null);
    const guia = platformOfQuest(q) === "console" && (q.status === "available" || q.status === "inProgress");
    const consola = consolas(q.tasks.map(x => x.key));
    const sitio = consola === "xbox" ? "Xbox" : consola === "playstation" ? "PlayStation" : t("consoleYourDevice");
    const [imgOk, setImgOk] = useState(true);
    const image = settings.store.proteccionPrivacidad !== false ? imagenPrivada(q.imageUrl) : q.imageUrl;
    const pct = Math.round(q.progress * 100);
    const now = Date.now();
    const soon = isExpiringSoon(q, settings.store.expiryHours ?? 24, now);
    const hint = hintFor(q);


    return (
        <div className={`vc-qt-card vc-qt-status-${q.status}`}>
            <div className="vc-qt-thumb">
                {image && imgOk
                    ? <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgOk(false)} />
                    : <span>{TYPE_ICONS[q.category]}</span>}
            </div>

            <div className="vc-qt-body">
                <div className="vc-qt-row">
                    <div className="vc-qt-title" title={q.name}>{q.name}</div>
                    <span className={`vc-qt-badge vc-qt-badge-${q.status}`}>{t(STATUS_KEYS[q.status])}</span>
                </div>

                <div className="vc-qt-meta">
                    <span>{q.game}{q.publisher && q.publisher !== q.game ? ` · ${q.publisher}` : ""}</span>
                    <span className="vc-qt-type">{TYPE_ICONS[q.category]} {t(TYPE_KEYS[q.category])}</span>
                </div>

                <div className="vc-qt-progress" title={`${pct}%`}>
                    <div className="vc-qt-progress-fill" style={{ width: `${pct}%` }} />
                </div>
                <div className="vc-qt-meta">
                    <span>
                        {t("progress")}: <b>{pct}%</b>
                        {q.targetSeconds > 0 && ` · ${minutes(Math.min(q.progressSeconds, q.targetSeconds))} ${t("of")} ${minutes(q.targetSeconds)} ${t("minutes")}`}
                    </span>
                    <span className={soon ? "vc-qt-soon" : undefined}>
                        {q.expiresAt
                            ? (q.expiresAt > now ? `${t("timeLeft")}: ${formatDuration(q.expiresAt - now)}` : t("expired"))
                            : t("noExpiry")}
                    </span>
                </div>

                <div className="vc-qt-reward">🎁 {t("reward")}: <b>{q.reward}</b></div>
                {hint && !guia && <div className={"vc-qt-hint" + (q.status === "completed" ? " vc-qt-hint-claim" : "")}>{hint}</div>}

                {guia && <details className="vc-qt-console-guide">
                    <summary>🎮 {t("consoleGuide")}</summary>
                    <ol>
                        <li>{t("consoleLink", { device: sitio })}</li>
                        <li>{t("consoleLaunch", { game: q.game || q.name, device: sitio })}</li>
                        <li>{q.targetSeconds > 0 && q.targetSeconds % 60 === 0
                            ? t("consoleDuration", { minutes: q.targetSeconds / 60 })
                            : t("consoleDurationUnknown")}</li>
                    </ol>
                    <p>{t("consoleStatusUnknown")}</p>
                    <Button size="small" variant="secondary" onClick={() => {
                        const nuevo = comprobar().quests.find(x => x.id === q.id);
                        setLectura({ key: compararProgreso(q, nuevo), time: Date.now() });
                    }}>{t("consoleCheck")}</Button>
                    {lectura && <p role="status">{t(lectura.key)} · {new Date(lectura.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>}
                </details>}

                <div className="vc-qt-actions">
                    {platformOfQuest(q) === "mobile" && (
                        <Button size="small" variant="primary" onClick={openMobileQuestQR}>
                            📱 {t("mobileQR")}
                        </Button>
                    )}
                    {q.status !== "expired" && q.status !== "claimed" && (
                        <Button size="small" variant="secondary" onClick={() => abrirMision(q, readCurrentQuests().quests.map(x => x.name))}>
                            {t("openInDiscord")}
                        </Button>
                    )}
                    {puedeAbrirVideo(q) && (
                        <Button size="small" variant="primary" onClick={() => q.status === "inProgress" ? iniciarCola(q.id) : abrirMision(q, readCurrentQuests().quests.map(x => x.name))}>
                            ▶ {t("startOfficialVideo")}
                        </Button>
                    )}
                    {q.gameUrl && (
                        <Button size="small" variant="secondary" title={t("externalNote")} onClick={() => openExternal(q.gameUrl)}>
                            {t("openGame")}
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}

function QuestsTab() {
    const [{ quests, found }, refresh] = useLiveQuests();
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState<QuestStatus | "all">("all");
    const [type, setType] = useState<TaskCategory | "all">("all");
    const [sort, setSort] = useState<SortKey>("expiry");
    const [platformFilter, setPlatformFilter] = useState<QuestPlatform | "all">("all");
    const hours = settings.store.expiryHours ?? 24;
    const summary = useMemo(() => ({
        inProgress: quests.filter(q => q.status === "inProgress").length,
        claimable: quests.filter(q => q.status === "completed").length,
        expiring: quests.filter(q => q.status !== "completed" && isExpiringSoon(q, hours)).length
    }), [quests, hours]);

    const presentTypes = useMemo(() => [...new Set(quests.flatMap(q => [q.category, ...q.tasks.map(x => x.category)]))], [quests]);

    const visible = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return sortQuests(quests.filter(q =>
            (status === "all" || q.status === status) &&
            (type === "all" || q.category === type || q.tasks.some(task => task.category === type)) &&
            (platformFilter === "all" || platformOfQuest(q) === platformFilter) &&
            (!needle || `${q.name} ${q.game} ${q.publisher ?? ""} ${q.reward}`.toLowerCase().includes(needle))
        ), sort);
    }, [quests, query, status, type, platformFilter, sort]);

    return (
        <div className="vc-qt-tab">
            <div className="vc-qt-summary">
                <span><b>{quests.length}</b> Quests</span>
                <span><b>{summary.inProgress}</b> {t("summaryInProgress")}</span>
                <span><b>{colaVideos(quests).length}</b> {t("queueCompatible")}</span>
                <span className={summary.claimable ? "vc-qt-claim" : undefined}><b>{summary.claimable}</b> {t("summaryClaimable")}</span>
                <span className={summary.expiring ? "vc-qt-soon" : undefined}><b>{summary.expiring}</b> {t("summaryExpiring")}</span>
                <Button size="small" variant="secondary" onClick={refresh}>↻ {t("refresh")}</Button>
            </div>

            <TextInput value={query} onChange={setQuery} placeholder={t("search")} />

            <div className="vc-qt-filters">
                <span className="vc-qt-label">{t("filterStatus")}</span>
                <Chip active={status === "all"} onClick={() => setStatus("all")}>{t("all")}</Chip>
                {(Object.keys(STATUS_KEYS) as QuestStatus[]).map(s => (
                    <Chip key={s} active={status === s} onClick={() => setStatus(s)}>{t(STATUS_KEYS[s])}</Chip>
                ))}
            </div>
            <div className="vc-qt-filters">
                <span className="vc-qt-label">{t("filterType")}</span>
                <Chip active={type === "all"} onClick={() => setType("all")}>{t("all")}</Chip>
                {(Object.keys(TYPE_KEYS) as TaskCategory[]).filter(c => presentTypes.includes(c)).map(c => (
                    <Chip key={c} active={type === c} onClick={() => setType(c)}>{TYPE_ICONS[c]} {t(TYPE_KEYS[c])}</Chip>
                ))}
            </div>
            <div className="vc-qt-filters">
                <span className="vc-qt-label">{t("filterPlatform")}</span>
                <Chip active={platformFilter === "all"} onClick={() => setPlatformFilter("all")}>{t("all")}</Chip>
                <Chip active={platformFilter === "mobile"} onClick={() => setPlatformFilter("mobile")}>📱 {t("platformMobile")}</Chip>
                <Chip active={platformFilter === "console"} onClick={() => setPlatformFilter("console")}>🎮 {t("platformConsole")}</Chip>
            </div>
            <div className="vc-qt-filters">
                <span className="vc-qt-label">{t("sortBy")}</span>
                {(Object.keys(SORT_KEYS) as SortKey[]).map(k => (
                    <Chip key={k} active={sort === k} onClick={() => setSort(k)}>{t(SORT_KEYS[k])}</Chip>
                ))}
            </div>

            {!found && <div className="vc-qt-empty">{t("storeMissing")}</div>}
            {found && !visible.length && <div className="vc-qt-empty">{t("emptyQuests")}</div>}

            <div className="vc-qt-list">
                {visible.map(q => (
                    <QuestCard
                        key={q.id}
                        q={q}
                        comprobar={refresh}
                    />
                ))}
            </div>
        </div>
    );
}

function HistoryTab() {
    const [entries, setEntries] = useState<HistoryEntry[] | null>(null);

    useEffect(() => {
        void getHistory().then(setEntries);
    }, []);

    if (entries == null) return <div className="vc-qt-empty">…</div>;
    if (!entries.length) return <div className="vc-qt-empty">{t("emptyHistory")}</div>;

    return (
        <div className="vc-qt-tab">
            <div className="vc-qt-summary">
                <span><b>{entries.length}</b> Quests</span>
                <span><b>{entries.filter(e => e.claimedAt).length}</b> {t("statusClaimed").toLowerCase()}</span>
                <Button
                    size="small"
                    variant="dangerSecondary"
                    onClick={async () => {
                        await clearHistory();
                        setEntries([]);
                        showToast({ text: t("historyCleared"), variant: "success" } as any);
                    }}
                >
                    {t("clearHistory")}
                </Button>
            </div>
            <div className="vc-qt-list">
                {entries.map(e => (
                    <div key={e.id} className={`vc-qt-card vc-qt-status-${e.claimedAt ? "claimed" : "completed"}`}>
                        <div className="vc-qt-body">
                            <div className="vc-qt-row">
                                <div className="vc-qt-title">{e.name}</div>
                                <span className={`vc-qt-badge vc-qt-badge-${e.claimedAt ? "claimed" : "completed"}`}>
                                    {t(e.claimedAt ? "statusClaimed" : "statusCompleted")}
                                </span>
                            </div>
                            <div className="vc-qt-meta"><span>{e.game}</span><span>🎁 {e.reward}</span></div>
                            <div className="vc-qt-meta">
                                {e.completedAt && <span>{t("completedOn")}: {formatDate(e.completedAt)}</span>}
                                {e.claimedAt && <span>{t("claimedOn")}: {formatDate(e.claimedAt)}</span>}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function ActualizacionesPanel() {
    const [avisar, setAvisar] = useState(settings.store.avisarActualizaciones === true);
    const [buscando, setBuscando] = useState(false);
    const [resultado, setResultado] = useState<ResultadoActualizacion | null>(null);
    const comprobar = async () => {
        setBuscando(true);
        try { setResultado(await buscarEstable(true)); }
        finally { setBuscando(false); }
    };
    return (
        <div className="vc-qt-updates">
            <div className="vc-qt-filters">
                <span>{t("updateVersion")}: <b>{VERSION_RASTREADOR}</b> · {t("updateStable")}</span>
                <Button size="small" variant="secondary" disabled={buscando} onClick={() => void comprobar()}>
                    {t(buscando ? "updateChecking" : "updateCheck")}
                </Button>
            </div>
            <label><input type="checkbox" checked={avisar} onChange={e => {
                settings.store.avisarActualizaciones = e.target.checked;
                setAvisar(e.target.checked);
            }} /> {t("updateNotify")}</label>
            {resultado && <div className="vc-qt-filters" role="status">
                <span>{t(resultado.tipo === "disponible" ? "updateAvailable" : resultado.tipo === "alDia" ? "updateUpToDate" :
                    resultado.tipo === "sinEstable" ? "updateNone" : resultado.tipo === "limite" ? "updateLimit" : "updateError",
                    "tag" in resultado ? {version: resultado.tag} : undefined)}</span>
                {resultado.tipo === "disponible" && <Button size="small" variant="primary" onClick={() => openExternal(resultado.url)}>
                    {t("updateRelease")}
                </Button>}
            </div>}
            <Button size="small" variant="secondary" onClick={() => openExternal(REPOSITORIO + "/releases")}>{t("updateAll")}</Button>
        </div>
    );
}

function QuestPanel({ modalProps }: { modalProps: RenderModalProps; }) {
    const [lang, setLanguage] = useState(settings.store.lang ?? "es");
    const [theme, setTheme] = useState(settings.store.theme ?? "discord");
    setLang(lang);
    const [paused, setPaused] = useState(seguimiento.pausado);
    useEffect(() => seguimiento.suscribir(setPaused), []);
    const [tab, setTab] = useState<"quests" | "history">("quests");
    const [privacidad, setPrivacidad] = useState(settings.store.proteccionPrivacidad !== false);
    const [historial, setHistorial] = useState(settings.store.guardarHistorial !== false);
    const [flotante, setFlotante] = useState(settings.store.flotanteGlobal !== false);
    const [silencio, setSilencio] = useState(!!settings.store.avisosSilenciados);

    return (
        <Modal
            {...modalProps}
            size="lg"
            title={<span className="vc-qt-brand"><RadarIcon height={24} width={24} /><span>{t("panelTitle")}</span></span>}
            subtitle={t("panelSubtitle")}
            actions={[{ text: t("close"), variant: "secondary", onClick: modalProps.onClose }]}
        >
            <div className="vc-qt-root" data-qt-theme={theme}>
                <div className="vc-qt-filters vc-qt-preferences">
                    <Button size="small" variant="secondary" onClick={alternarSeguimiento}>{t(paused ? "trackingResume" : "trackingPause")}</Button>
                    <span role="status">{t(paused ? "trackingPaused" : "trackingLive")}</span>
                    <label>{t("language")}{" "}
                        <select value={lang} onChange={event => {
                            const choice = langs.find(item => item.value === event.target.value);
                            if (choice) { settings.store.lang = choice.value; setLanguage(choice.value); }
                        }}>
                            {langs.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                        </select>
                    </label>
                    <label>{t("theme")}{" "}
                        <select value={theme} onChange={event => {
                            const choice = themes.find(item => item.value === event.target.value);
                            if (choice) { settings.store.theme = choice.value; setTheme(choice.value); }
                        }}>
                            {themes.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                        </select>
                    </label>
                </div>
                <div className="vc-qt-filters vc-qt-preferences">
                    <label><input type="checkbox" checked={privacidad} onChange={e => { settings.store.proteccionPrivacidad = e.target.checked; setPrivacidad(e.target.checked); }} /> {t("privacyProtection")}</label>
                    <label><input type="checkbox" checked={historial} onChange={e => { settings.store.guardarHistorial = e.target.checked; setHistorial(e.target.checked); }} /> {t("localHistory")}</label>
                </div>
                <div className="vc-qt-filters vc-qt-preferences">
                    <label><input type="checkbox" checked={flotante} onChange={e => { settings.store.flotanteGlobal = e.target.checked; setFlotante(e.target.checked); }} /> {t("floatingEverywhere")}</label>
                    <label><input type="checkbox" checked={silencio} onChange={e => { settings.store.avisosSilenciados = e.target.checked; setSilencio(e.target.checked); }} /> {t("muteAlerts")}</label>
                    <Button size="small" variant="primary" disabled={paused} onClick={() => iniciarCola()}>▶▶ {t("queueStart")}</Button>
                    <Button size="small" variant="secondary" disabled={paused} onClick={() => abrirSiguienteVideo(readCurrentQuests(true).quests)}>▶ {t("nextVideo")}</Button>
                    <Button size="small" variant="secondary" disabled={paused} onClick={() => abrirSiguienteJuego(readCurrentQuests(true).quests)}>🎮 {t("nextGame")}</Button>
                </div>
                <ActualizacionesPanel />
                <div className="vc-qt-tabs">
                    <Chip active={tab === "quests"} onClick={() => setTab("quests")}>{t("tabQuests")}</Chip>
                    <Chip active={tab === "history"} onClick={() => setTab("history")}>{t("tabHistory")}</Chip>
                </div>
                {tab === "quests" && <QuestsTab />}
                {tab === "history" && <HistoryTab />}
                <div className="vc-qt-footer">
                    {t("readOnlyFooter")}
                </div>
            </div>
        </Modal>
    );
}

export function openQuestPanel() {
    openModal(modalProps => <QuestPanel modalProps={modalProps} />);
}
