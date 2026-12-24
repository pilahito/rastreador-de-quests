use std::{
    fs,
    path::{Path, PathBuf},
    process::{Command, Output},
    time::{SystemTime, UNIX_EPOCH},
};

struct Fixture(PathBuf);
impl Fixture {
    fn new() -> Self {
        let n = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let p = std::env::temp_dir().join(format!("Vencord de prueba {}-{n}", std::process::id()));
        fs::create_dir(&p).unwrap();
        fs::create_dir_all(p.join("src/plugins")).unwrap();
        fs::write(p.join("package.json"), "{\n    \"name\": \"vencord\"\n}\n").unwrap();
        fs::write(p.join("pnpm-lock.yaml"), "").unwrap();
        Self(p)
    }
    fn target(&self) -> PathBuf {
        self.0.join("src/userplugins/questTracker")
    }
}
impl Drop for Fixture {
    fn drop(&mut self) {
        fs::remove_dir_all(&self.0).unwrap();
    }
}
fn cli(action: &str, root: &Path) -> Output {
    Command::new(env!("CARGO_BIN_EXE_rastreador-instalar"))
        .args([action, "--vencord"])
        .arg(root)
        .output()
        .unwrap()
}
fn stdout(o: &Output) -> String {
    String::from_utf8_lossy(&o.stdout).into_owned()
}

#[test]
fn instalacion_y_actualizacion_con_copia() {
    let v = Fixture::new();
    assert!(stdout(&cli("estado", &v.0)).contains("No instalado"));
    assert!(cli("instalar", &v.0).status.success());
    assert!(stdout(&cli("estado", &v.0)).contains("coinciden"));
    assert!(!cli("instalar", &v.0).status.success());
    let note = v.target().join("nota.txt");
    fs::write(&note, "conservar").unwrap();
    let result = cli("actualizar", &v.0);
    assert!(result.status.success());
    let text = stdout(&result);
    let backup = text
        .lines()
        .find_map(|s| s.strip_prefix("Copia anterior: "))
        .unwrap();
    assert!(!Path::new(backup).starts_with(v.0.join("src/userplugins")));
    assert_eq!(
        fs::read_to_string(Path::new(backup).join("nota.txt")).unwrap(),
        "conservar"
    );
    assert!(!note.exists());
    assert!(stdout(&cli("actualizar", &v.0)).contains("ya están al día"));
}

#[test]
fn no_instala_en_un_proyecto_que_no_es_vencord() {
    let v = Fixture::new();
    fs::write(v.0.join("package.json"), "{\n    \"name\": \"otro\"\n}\n").unwrap();
    assert!(!cli("instalar", &v.0).status.success());
    assert!(!v.0.join("src/userplugins").exists());
}

#[test]
#[cfg(unix)]
fn no_modifica_plugin_enlazado() {
    let v = Fixture::new();
    assert!(cli("instalar", &v.0).status.success());
    let outside = v.0.join("original");
    fs::rename(v.target(), &outside).unwrap();
    std::os::unix::fs::symlink(&outside, v.target()).unwrap();
    assert!(!cli("actualizar", &v.0).status.success());
    assert!(fs::symlink_metadata(v.target()).unwrap().is_symlink());
    assert!(outside.join("index.tsx").exists());
}

#[test]
fn preparar_es_idempotente_y_copia_rastreador_oficial() {
    let v = Fixture::new();
    assert!(cli("preparar", &v.0).status.success());
    for (nombre, original) in [
        ("acciones.ts", &include_bytes!("../../src/acciones.ts")[..]),
        ("actualizaciones.ts", &include_bytes!("../../src/actualizaciones.ts")[..]),
        ("avisos.ts", &include_bytes!("../../src/avisos.ts")[..]),
        ("cola.ts", &include_bytes!("../../src/cola.ts")[..]),
        ("consola.ts", &include_bytes!("../../src/consola.ts")[..]),
        ("RadarIcon.tsx", &include_bytes!("../../src/RadarIcon.tsx")[..]),
        ("ritmoHumano.ts", &include_bytes!("../../src/ritmoHumano.ts")[..]),
        ("seguimiento.ts", &include_bytes!("../../src/seguimiento.ts")[..]),
        ("LICENSE", &include_bytes!("../../src/LICENSE")[..]),
    ] {
        assert_eq!(fs::read(v.target().join(nombre)).unwrap(), original);
    }
    assert!(!v.target().join("auto").exists());
    assert!(!v.target().join("AutoConsent.tsx").exists());
    assert!(stdout(&cli("preparar", &v.0)).contains("ya están al día"));
}
