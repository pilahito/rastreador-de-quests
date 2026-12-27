import test from "node:test";
import assert from "node:assert/strict";
import {
    esAccionAceptar,
    esAccionVideo,
    puedeAbrirVideo,
    destinoHttps,
    imagenPrivada,
    siguienteVideo,
    siguienteJuego,
    permitePip,
    colaVideos,
    colaElegibles,
    estadoInicioCola,
    priorizarCola,
    esVideoDecorativo,
    mismaFuenteVideo,
    videoConfirmado,
    tituloMision,
    idAssetMision
} from "./acciones.ts";

test("solo controles de vídeo oficiales inequívocos", () => {
    for (const label of ["Ver vídeo", "Iniciar misión de vídeo", "Watch Video", "Resume video"]) assert.ok(esAccionVideo(label));
    for (const label of ["Reproducir gratis", "Jugar ya", "Reclamar recompensa", "Ver en el móvil", "Ver vídeo de otra misión"]) assert.ok(!esAccionVideo(label));
});
test("no inicia misiones reclamadas ni vídeo exclusivo del móvil", () => {
    const q={status:"inProgress",tasks:[{category:"video",key:"WATCH_VIDEO"}]};
    assert.ok(puedeAbrirVideo(q));
    assert.ok(!puedeAbrirVideo({...q,status:"claimed"}));
    assert.ok(!puedeAbrirVideo({...q,tasks:[{category:"video",key:"WATCH_VIDEO_ON_MOBILE"}]}));
    assert.ok(!puedeAbrirVideo({...q,tasks:[{category:"play",key:"PLAY_ON_PLAYSTATION"}]}));
});

test("protección: solo HTTPS sin credenciales y miniaturas de Discord", () => {
    assert.equal(destinoHttps("http://example.org"), undefined);
    assert.equal(destinoHttps("https://usuario:clave@example.org"), undefined);
    assert.equal(destinoHttps("https://ad.doubleclick.net/a").hostname, "ad.doubleclick.net");
    assert.equal(imagenPrivada("https://cdn.discordapp.com/quests/1/logo.png"), "https://cdn.discordapp.com/quests/1/logo.png");
    assert.equal(imagenPrivada("https://cdn.discordapp.com.tracker.example/pixel"), undefined);
    assert.equal(imagenPrivada("https://tracker.example/pixel"), undefined);
});

test("elige vídeo de escritorio pendiente sin iniciar otro automáticamente", () => {
    const video = {tasks:[{category:"video",key:"WATCH_VIDEO"}]};
    const active = {...video,status:"inProgress",expiresAt:200};
    const available = {...video,status:"available",expiresAt:150};
    assert.equal(siguienteVideo([available,active],100),active);
    assert.equal(siguienteVideo([available,active],175),active);
    assert.equal(siguienteVideo([available,active],201),undefined);
    assert.equal(siguienteVideo([{...video,status:"claimed"}],100),undefined);
});

test("elige juegos de escritorio, no consola, móvil ni recompensas cobradas", () => {
    const play={status:"inProgress",tasks:[{category:"play",key:"PLAY_ON_DESKTOP"}]};
    assert.equal(siguienteJuego([play]),play);
    for(const key of ["PLAY_ON_XBOX","PLAY_ON_PLAYSTATION","PLAY_ON_MOBILE"]) assert.equal(siguienteJuego([{...play,tasks:[{category:"play",key}]}]),undefined);
    assert.equal(siguienteJuego([{...play,status:"claimed"}]),undefined);
});
test("el minirreproductor respeta disponibilidad y la prohibición del reproductor", () => {
    const video={disablePictureInPicture:false,readyState:2,videoWidth:640};
    assert.ok(permitePip(true,video));
    assert.ok(!permitePip(false,video));
    assert.ok(!permitePip(true,{...video,disablePictureInPicture:true}));
    assert.ok(!permitePip(true,{...video,readyState:0}));
    assert.ok(!permitePip(true,undefined));
});

test("cola solo misiones aceptadas, pendientes y vigentes, ordenada y sin duplicados", () => {
    const base = {id:"a", status:"inProgress", tasks:[{category:"video",key:"WATCH_VIDEO",target:60,value:15}], expiresAt:300};
    const soon={...base,id:"b",expiresAt:200};
    const cases=[base,soon,{...base,id:"c",status:"available"},
        {...base,id:"d",status:"completed"},{...base,id:"e",status:"claimed"},
        {...base,id:"f",expiresAt:99},{...base,id:"g",startsAt:101},
        {...base,id:"h",tasks:[{category:"video",key:"WATCH_VIDEO_ON_MOBILE"}]},
        {...base,id:"i",tasks:[{category:"video",key:"WATCH_VIDEO",target:60,value:60}]},
        {...base,id:"j",tasks:[{category:"play",key:"PLAY_ON_XBOX"}]},base];
    assert.deepEqual(colaVideos(cases,100).map(q=>q.id),["b","a"]);
    assert.equal(cases.length,11);
});
test("variantes de anuncios reales en español e inglés", () => {
    for(const label of ["Ver el vídeo","REPRODUCIR VÍDEO","Ver anuncio","Watch the video","Continue watching"]) assert.ok(esAccionVideo(label));
    for(const label of ["Aceptar misión","Reclamar","Watch on mobile","Play game"]) assert.ok(!esAccionVideo(label));
});

test("no confunde animaciones de fondo con vídeos de misiones", () => {
    assert.ok(esVideoDecorativo({loop:true,controls:false}));
    assert.ok(!esVideoDecorativo({loop:false,controls:false}));
    assert.ok(!esVideoDecorativo({loop:true,controls:true}));
    assert.ok(!esVideoDecorativo({loop:true,controls:false},true));
    assert.ok(esVideoDecorativo({loop:false,controls:true},false,true));
});
test("solo adopta una fuente HTTPS que corresponde al asset real", () => {
    assert.ok(mismaFuenteVideo("https://cdn.discordapp.com/quests/1/v.mp4?x=1","https://cdn.discordapp.com/quests/1/v.mp4?x=2"));
    assert.ok(!mismaFuenteVideo("https://cdn.discordapp.com/quests/2/v.mp4","https://cdn.discordapp.com/quests/1/v.mp4"));
    assert.ok(!mismaFuenteVideo("https://example.com/quests/1/v.mp4","https://cdn.discordapp.com/quests/1/v.mp4"));
    assert.ok(!mismaFuenteVideo(undefined,undefined));
});

test("la confirmación se lee exclusivamente de la misión oficial", () => {
    const q={status:"inProgress",tasks:[{category:"video",key:"WATCH_VIDEO",target:60,value:0}]};
    assert.ok(!videoConfirmado(q));
    assert.ok(!videoConfirmado({...q,tasks:[{...q.tasks[0],value:59}]}));
    assert.ok(videoConfirmado({...q,tasks:[{...q.tasks[0],value:60}]}));
    assert.ok(videoConfirmado({...q,status:"completed"}));
    assert.ok(!videoConfirmado(undefined));
});

test("reconoce el título de marketing de la captura sin confundir otras misiones", () => {
    assert.equal(tituloMision("Welcome to Motorfest!"),tituloMision("MISIÓN MOTORFEST"));
    assert.equal(tituloMision("MISIÓN ROYAL KINGDOM"),tituloMision("Royal Kingdom"));
    assert.notEqual(tituloMision("MISIÓN ROYAL KINGDOM"),tituloMision("Kingdom Come"));
});
test("identifica assets oficiales por ID exacto, no por una URL ajena", () => {
    assert.equal(idAssetMision("https://cdn.discordapp.com/quests/1234/hero.png"),"1234");
    assert.equal(idAssetMision("https://evil.example/quests/1234/hero.png"),undefined);
    assert.equal(idAssetMision("https://cdn.discordapp.com/quests/12345/hero.png"),"12345");
});

test("detecta botones oficiales de aceptar misión sin confundir otros controles", () => {
    for (const label of ["Aceptar misión", "Aceptar", "Accept Quest", "Enroll", "Aceitar missão", "Inscribirse"]) {
        assert.ok(esAccionAceptar(label), label);
    }
    for (const label of ["Reclamar recompensa", "Ver vídeo", "Ver en el móvil", "Enlace promocional externo"]) {
        assert.ok(!esAccionAceptar(label), label);
    }
});

test("priorizarCola y colaElegibles ordenan progreso parcial, inscritas y nuevas respetando omitidas", () => {
    const base = { tasks: [{ category: "video", key: "WATCH_VIDEO", target: 60, value: 0 }], expiresAt: 500 };
    const nueva = { ...base, id: "nueva", status: "available", progress: 0 };
    const inscrita0 = { ...base, id: "inscrita0", status: "inProgress", progress: 0 };
    const parcial = { ...base, id: "parcial", status: "inProgress", progress: 0.4 };
    const movil = { id: "movil", status: "available", progress: 0, tasks: [{ category: "video", key: "WATCH_VIDEO_ON_MOBILE" }], expiresAt: 300 };
    const hecha = { ...base, id: "hecha", status: "completed", progress: 1 };

    assert.deepEqual(priorizarCola([nueva, inscrita0, parcial]).map(q => q.id), ["parcial", "inscrita0", "nueva"]);
    assert.deepEqual(colaElegibles([nueva, inscrita0, parcial, movil, hecha], { incluirDisponibles: false }, 100).map(q => q.id), ["parcial", "inscrita0"]);
    assert.deepEqual(colaElegibles([nueva, inscrita0, parcial, movil, hecha], { incluirDisponibles: true }, 100).map(q => q.id), ["parcial", "inscrita0", "nueva"]);
    assert.deepEqual(colaElegibles([nueva, inscrita0, parcial], { incluirDisponibles: true, omitidas: new Set(["parcial"]) }, 100).map(q => q.id), ["inscrita0", "nueva"]);
});

test("reconoce botones de vídeo con cuenta atrás dinámica en es/en/pt", () => {
    for (const label of ["Ver 21 s", "Ver 1 min", "Ver vídeo 21 s", "Watch 30s", "Watch 1 min 15 s", "Assistir 15 s", "Continuar 12 s", "Resume 18s"]) {
        assert.ok(esAccionVideo(label), label);
    }
    for (const label of ["Reclamar 21 s", "Jugar 15 min", "Ver en el móvil", "Open 30s"]) {
        assert.ok(!esAccionVideo(label), label);
    }
});

test("estadoInicioCola incluye vídeos al 72% y distingue cuando todo está omitido", () => {
    const ragnarok = {
        id: "ragnarok",
        status: "inProgress",
        progress: 0.72,
        tasks: [{ category: "video", key: "WATCH_VIDEO", target: 75, value: 54 }],
        expiresAt: 900
    };
    const juego = {
        id: "juego",
        status: "inProgress",
        progress: 0.1,
        tasks: [{ category: "play", key: "PLAY_ON_DESKTOP", target: 900, value: 90 }],
        expiresAt: 900
    };

    const activo = estadoInicioCola([ragnarok, juego], { incluirDisponibles: true, omitidas: [] }, 100);
    assert.deepEqual(activo.elegibles.map(q => q.id), ["ragnarok"]);
    assert.equal(activo.totalCompatibles, 1);
    assert.equal(activo.soloOmitidas, false);

    const todoOmitido = estadoInicioCola([ragnarok, juego], { incluirDisponibles: true, omitidas: ["ragnarok"] }, 100);
    assert.equal(todoOmitido.elegibles.length, 0);
    assert.equal(todoOmitido.totalCompatibles, 1);
    assert.equal(todoOmitido.soloOmitidas, true);

    const soloJuego = estadoInicioCola([juego], { incluirDisponibles: true, omitidas: [] }, 100);
    assert.equal(soloJuego.elegibles.length, 0);
    assert.equal(soloJuego.totalCompatibles, 0);
    assert.equal(soloJuego.soloOmitidas, false);
});
