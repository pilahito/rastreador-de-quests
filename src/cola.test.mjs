import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { colaVideos, mismaFuenteVideo, videoConfirmado } from "./acciones.ts";

const compiled = ts.transpileModule(readFileSync(new URL("./cola.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText;
function fixture(quests) {
    const clicked = [], messages = [];
    let video, focused = true, paused = false, i = 0;
    const timers = new Map();
    const make = () => Object.assign(new EventTarget(), {
        textContent: "", disabled: false, removed: false, append() {}, setAttribute() {},
        remove() { this.removed = true; }
    });
    const createVideo = (id) => Object.assign(new EventTarget(), {
        isConnected: true, paused: true, ended: false, currentTime: 0, duration: 10, controls: true, src: "", closest:()=>null,
        play() { this.paused = false; this.dispatchEvent(new Event("play")); return Promise.resolve(); },
        pause() { this.paused = true; this.dispatchEvent(new Event("pause")); },
        end(confirm = true) { this.currentTime = this.duration; this.ended = true; this.paused = true; if (confirm && id) { const q = quests.find(x=>x.id===id); if(q) q.status="completed"; } this.dispatchEvent(new Event("ended")); }
    });
    const document = { visibilityState:"visible", hasFocus:()=>focused, createElement:make, body:make() };
    const modules = {
        "@webpack/common": { showToast: ({text}) => messages.push(text) },
        "./acciones": {colaVideos, mismaFuenteVideo, videoConfirmado},
        "./i18n": {t: key=>key},
        "./nav": {
            abrirMision(q, names, run, done) { clicked.push(q.id); video = createVideo(q.id); done(true); },
            cancelarAccesoMision() {},
            cerrarVideoTerminado() {},
            videoOficialVisible:()=>video && !video.ended ? video : undefined,
            videosOficialesVisibles:()=>video && !video.ended ? [video] : []
        },
        "./quests": {readQuestsFrom:()=>quests},
        "./seguimiento": {seguimiento:{pausado:()=>paused}},
        "./store": {getQuestStore:()=>({})}
    };
    const module = {exports:{}};
    vm.runInNewContext(compiled, { exports:module.exports, require:n=>modules[n], document, location:{ pathname:"/quest-home" },
        setTimeout: fn=>{timers.set(++i,fn); return i;}, clearTimeout:id=>timers.delete(id),
        console, Number, Map });
    const api = module.exports;
    return {
        api, clicked, messages, video:()=>video, timers, focus: value=>{focused=value;}, pause:value=>{paused=value;},
        visible:value=>{document.visibilityState=value ? "visible" : "hidden";},
        previo(url="", controls=true) { video=createVideo(quests.find(x=>x.videoUrl && x.videoUrl===url)?.id); video.controls=controls; video.src=url; return video; },
        tick() { const [id,fn] = timers.entries().next().value ?? []; if(fn) {timers.delete(id); fn();} }
    };
}
const q = (id, status="inProgress", key="WATCH_VIDEO") => ({id, name:id, status, tasks:[{category:"video",key}]});
test("no autoplay al cargar; inicia y pasa al siguiente solo cuando acaba el reproductor", () => {
    const f=fixture([q("a"),q("b"),q("mobile","inProgress","WATCH_VIDEO_ON_MOBILE")]);
    assert.deepEqual(f.clicked,[]);
    f.api.iniciarCola();
    assert.deepEqual(f.clicked,["a"]);
    assert.equal(f.video().paused,false);
    f.video().dispatchEvent(new Event("ended")); // No debe avanzar si el medio sigue sin terminar.
    f.tick();
    assert.deepEqual(f.clicked,["a"]);
    f.video().end();
    f.tick();
    assert.deepEqual(f.clicked,["a","b"]);
    f.video().end();
    f.tick();
    assert.equal(f.messages.at(-1), "queueFinished");
    assert.equal(f.timers.size,0);
});
test("detener no activa otra misión, incluso si llega un ended tardío", () => {
    const f=fixture([q("a"),q("b")]); f.api.iniciarCola();
    const v=f.video(); f.api.detenerCola();
    assert.equal(v.paused,true);
    v.end(); f.tick(); assert.deepEqual(f.clicked,["a"]); assert.equal(f.timers.size,0);
});
test("Discord visible en el segundo monitor continúa sin solicitar el foco", () => {
    const f=fixture([q("a"),q("b")]); f.api.iniciarCola(); f.focus(false);
    f.video().end(); f.tick(); assert.deepEqual(f.clicked,["a","b"]);
});
test("Discord oculto espera y vuelve a continuar cuando es visible", () => {
    const f=fixture([q("a"),q("b")]); f.api.iniciarCola(); f.visible(false);
    f.video().end(); f.tick(); assert.deepEqual(f.clicked,["a"]); assert.deepEqual(f.messages,[]);
    f.visible(true); f.tick(); assert.deepEqual(f.clicked,["a","b"]);
});
test("no hay aviso de cerrar el vídeo: espera y sigue automáticamente", () => {
    const f=fixture([q("a"),q("b")]); const v=f.previo();
    f.api.iniciarCola(); assert.deepEqual(f.clicked,[]); assert.deepEqual(f.messages,[]);
    v.end(); f.tick(); assert.deepEqual(f.clicked,["a"]);
});
test("la cola adopta un vídeo ya abierto si corresponde a una misión aceptada", () => {
    const url="https://cdn.discordapp.com/quests/123/real.mp4";
    const f=fixture([q("a"),{...q("b"),videoUrl:url}]); const v=f.previo(url);
    f.api.iniciarCola(); assert.deepEqual(f.clicked,[]); assert.equal(v.paused,false);
    v.end(); f.tick(); assert.deepEqual(f.clicked,["a"]);
});
test("un fondo sin controles no bloquea la apertura de una misión", () => {
    const f=fixture([q("a")]); f.previo("",false); f.api.iniciarCola(); assert.deepEqual(f.clicked,["a"]);
});
test("no acepta misiones ni reproduce las exclusivas de móvil", () => {
    const f=fixture([q("a","available"),q("mobile","inProgress","WATCH_VIDEO_ON_MOBILE")]);
    f.api.iniciarCola(); assert.deepEqual(f.clicked,[]); assert.equal(f.messages.at(-1),"queueEmpty");
});

test("el vídeo termina pero Discord no confirma: no se abre otra misión", () => {
    const f=fixture([q("a"),q("b")]); f.api.iniciarCola();
    f.video().end(false);
    for(let i=0;i<32;i++) f.tick();
    assert.deepEqual(f.clicked,["a"]);
    assert.equal(f.messages.at(-1), "queueNotConfirmed");
    assert.equal(f.timers.size,0);
});
test("la cola espera la confirmación oficial retrasada", () => {
    const a=q("a"), b=q("b"); const f=fixture([a,b]); f.api.iniciarCola();
    f.video().end(false); f.tick(); assert.deepEqual(f.clicked,["a"]);
    a.status="completed"; f.tick(); f.tick(); assert.deepEqual(f.clicked,["a","b"]);
});
test("seleccionar un anuncio concreto no abre los demás", () => {
    const f=fixture([q("a"),q("b")]); f.api.iniciarCola("b");
    assert.deepEqual(f.clicked,["b"]);
    f.video().end(); f.tick(); assert.deepEqual(f.clicked,["b"]);
    assert.equal(f.messages.at(-1), "queueFinished");
});
