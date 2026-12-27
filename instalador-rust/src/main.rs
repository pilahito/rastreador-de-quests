use std::{
    env, fs, io,
    path::{Path, PathBuf},
    process::ExitCode,
    time::{SystemTime, UNIX_EPOCH},
};

macro_rules! sources {
    ($($name:literal),+ $(,)?) => {
        &[$(($name, include_bytes!(concat!("../../src/", $name)))),+]
    };
}
const FILES: &[(&str, &[u8])] = sources![
    "LICENSE",
    "QuestOverlay.ts",
    "QuestPanel.tsx",
    "RadarIcon.tsx",
    "acciones.test.mjs",
    "acciones.ts",
    "actualizaciones.test.mjs",
    "actualizaciones.ts",
    "avisos.test.mjs",
    "avisos.ts",
    "cola.test.mjs",
    "cola.ts",
    "consola.test.mjs",
    "consola.ts",
    "history.ts",
    "i18n.ts",
    "index.tsx",
    "nav.ts",
    "platform.ts",
    "quests.test.mjs",
    "quests.ts",
    "ritmoHumano.test.mjs",
    "ritmoHumano.ts",
    "seguimiento.test.mjs",
    "seguimiento.ts",
    "settings.ts",
    "store.ts",
    "style.css",
];
const SLOT: &str = "questTracker";
const LOCK: &str = ".quest-tracker-install.lock";
const HELP: &str =
    "GhostQuest — Uso: rastreador-instalar estado|instalar|actualizar|preparar --vencord <ruta-al-código-de-Vencord> [--compilar]";

fn error(message: impl Into<String>) -> io::Error {
    io::Error::other(message.into())
}

fn meta(path: &Path) -> io::Result<Option<fs::Metadata>> {
    match fs::symlink_metadata(path) {
        Ok(m) => Ok(Some(m)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}
fn regular(path: &Path) -> io::Result<bool> {
    Ok(meta(path)?.is_some_and(|m| m.is_file()))
}
fn directory(path: &Path) -> io::Result<bool> {
    Ok(meta(path)?.is_some_and(|m| m.is_dir()))
}
fn checked_dir(path: &Path) -> io::Result<()> {
    if directory(path)? {
        Ok(())
    } else {
        Err(error(format!(
            "No es un directorio real (o es un enlace): {}",
            path.display()
        )))
    }
}
fn checkout(input: &Path) -> io::Result<PathBuf> {
    let root = input.canonicalize()?;
    checked_dir(&root)?;
    let package = root.join("package.json");
    if !regular(&package)? || !regular(&root.join("pnpm-lock.yaml"))? {
        return Err(error("Faltan package.json o pnpm-lock.yaml de Vencord."));
    }
    // El manifiesto de Vencord declara el nombre en su propia línea. Fallar si
    // el formato cambia es preferible a aceptar por error un checkout distinto.
    if !fs::read_to_string(package)?
        .lines()
        .any(|line| line.trim().trim_end_matches(',') == "\"name\": \"vencord\"")
    {
        return Err(error("package.json no identifica un checkout de Vencord."));
    }
    let source = root.join("src");
    checked_dir(&source)?;
    checked_dir(&source.join("plugins"))?;
    Ok(root)
}

fn recognized(target: &Path) -> io::Result<()> {
    checked_dir(target)?;
    let mut entries = fs::read_dir(target)?;
    let index = target.join("index.tsx");
    if !regular(&index)? {
        return Err(error(
            "No se reconoce el plugin existente. No se ha movido.",
        ));
    }
    let text = fs::read_to_string(index)?;
    if !text.contains("RastreadorDeQuests") && !text.contains("name: \"QuestTracker\"") {
        return Err(error(
            "La carpeta pertenece a otro plugin. No se ha movido.",
        ));
    }
    // Rechazar cualquier entrada enlazada antes de una actualización. Nunca se
    // incorporan archivos de la instalación antigua al nuevo plugin.
    fn validate(iter: &mut fs::ReadDir) -> io::Result<()> {
        for entry in iter {
            let entry = entry?;
            let ty = entry.file_type()?;
            if ty.is_dir() {
                validate(&mut fs::read_dir(entry.path())?)?;
            } else if !ty.is_file() {
                return Err(error(
                    "El plugin existente contiene un enlace o un archivo especial.",
                ));
            }
        }
        Ok(())
    }
    validate(&mut entries)
}
fn identical(target: &Path) -> io::Result<bool> {
    fn count_files(dir: &Path) -> io::Result<usize> {
        let mut count = 0;
        for entry in fs::read_dir(dir)? {
            let entry = entry?;
            let ty = entry.file_type()?;
            if ty.is_dir() {
                count += count_files(&entry.path())?;
            } else if ty.is_file() {
                count += 1;
            } else {
                return Err(error("Entrada no admitida en el plugin."));
            }
        }
        Ok(count)
    }
    if count_files(target)? != FILES.len() {
        return Ok(false);
    }
    for (name, data) in FILES {
        let path = target.join(name);
        if !regular(&path)? || fs::read(path)? != *data {
            return Ok(false);
        }
    }
    Ok(true)
}

struct Lock(PathBuf);
impl Drop for Lock {
    fn drop(&mut self) {
        let _ = fs::remove_dir(&self.0);
    }
}
fn acquire(root: &Path) -> io::Result<Lock> {
    let path = root.join(LOCK);
    fs::create_dir(&path).map_err(|e| error(format!(
        "No se pudo reservar el checkout ({e}). Si quedó un bloqueo de una ejecución interrumpida, revisa {}.",
        path.display()
    )))?;
    Ok(Lock(path))
}

// Directorio reservado mediante creación exclusiva. El staging está fuera de
// src/userplugins y en el mismo checkout. Se intenta publicar con rename.
fn staging(root: &Path) -> io::Result<PathBuf> {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    for i in 0..100 {
        let path = root.join(format!(".quest-tracker-{stamp}-{}-{i}", std::process::id()));
        match fs::create_dir(&path) {
            Ok(()) => return Ok(path),
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        }
    }
    Err(error("No se pudo crear un directorio temporal exclusivo."))
}

/// Limpia solo el staging recién reservado; nunca la copia anterior.
fn clean_stage(work: &Path, stage: &Path) {
    // El staging lo creó exclusivamente este proceso.
    let _ = fs::remove_dir_all(stage);
    let _ = fs::remove_dir(work);
}
#[derive(Clone, Copy, PartialEq, Eq)]
enum Action {
    Status,
    Install,
    Update,
    Prepare,
}
fn run(root: &Path, action: Action) -> io::Result<String> {
    let root = checkout(root)?;
    let src = root.join("src");
    let userplugins = src.join("userplugins");
    let target = userplugins.join(SLOT);
    if action == Action::Status {
        if meta(&userplugins)?.is_none() {
            return Ok("No instalado en este checkout.".into());
        }
        checked_dir(&userplugins)?;
        if meta(&target)?.is_none() {
            return Ok("No instalado en este checkout.".into());
        }
        recognized(&target)?;
        return if identical(&target)? {
            Ok("Fuentes instaladas y coinciden con este instalador. Discord aún puede requerir recompilar.".into())
        } else {
            Ok("Hay otra versión del plugin en este checkout.".into())
        };
    }

    let _lock = acquire(&root)?;
    checked_dir(&src)?;
    if meta(&userplugins)?.is_none() {
        if action == Action::Update {
            return Err(error(
                "No hay una instalación que actualizar. Usa instalar.",
            ));
        }
        fs::create_dir(&userplugins)?;
    }
    checked_dir(&userplugins)?;
    let exists = meta(&target)?.is_some();
    let action = if action == Action::Prepare {
        if exists {
            Action::Update
        } else {
            Action::Install
        }
    } else {
        action
    };
    match (action, exists) {
        (Action::Install, true) => {
            return Err(error(
                "La carpeta del plugin ya existe. Usa estado o actualizar.",
            ))
        }
        (Action::Update, false) => {
            return Err(error(
                "No hay una instalación que actualizar. Usa instalar.",
            ))
        }
        (Action::Update, true) => {
            recognized(&target)?;
            if identical(&target)? {
                return Ok("Las fuentes ya están al día; no se ha cambiado nada.".into());
            }
        }
        _ => {}
    }
    let work = staging(&root)?;
    let stage = work.join("nuevo");
    let backup = work.join("copia-anterior");
    let prepare = (|| -> io::Result<()> {
        fs::create_dir(&stage)?;
        for (name, data) in FILES {
            let output = stage.join(name);
            if let Some(parent) = output.parent() {
                fs::create_dir_all(parent)?;
            }
            fs::write(output, data)?;
        }
        // Revalidar antes de mover nada.
        checked_dir(&src)?;
        checked_dir(&userplugins)?;
        if exists {
            recognized(&target)?;
        } else if meta(&target)?.is_some() {
            return Err(error("El destino apareció durante la instalación."));
        }
        Ok(())
    })();
    if let Err(e) = prepare {
        clean_stage(&work, &stage);
        return Err(e);
    }
    if exists {
        if let Err(e) = fs::rename(&target, &backup) {
            clean_stage(&work, &stage);
            return Err(e);
        }
    }
    if let Err(e) = fs::rename(&stage, &target) {
        if exists {
            let restored = match meta(&target) {
                Ok(None) => fs::rename(&backup, &target).is_ok(),
                _ => false,
            };
            if !restored {
                clean_stage(&work, &stage);
                return Err(error(format!(
                    "Falló la actualización ({e}). Recupera la copia en {}",
                    backup.display()
                )));
            }
        }
        clean_stage(&work, &stage);
        return Err(e);
    }
    let mut out = format!(
        "Fuentes copiadas en {}. Aún no se ha compilado Vencord ni reiniciado Discord.",
        target.display()
    );
    if exists {
        out.push_str(&format!("\nCopia anterior: {}", backup.display()));
    } else {
        let _ = fs::remove_dir(&work);
    }
    Ok(out)
}

fn main() -> ExitCode {
    let mut args = env::args_os().skip(1);
    let command = args.next().unwrap_or_default();
    if command.is_empty() || command == "--help" || command == "-h" || command == "ayuda" {
        println!("{HELP}");
        return ExitCode::SUCCESS;
    }
    let action = match command.to_str() {
        Some("estado" | "status") => Action::Status,
        Some("instalar" | "install") => Action::Install,
        Some("actualizar" | "update") => Action::Update,
        Some("preparar" | "prepare") => Action::Prepare,
        _ => {
            eprintln!("{HELP}");
            return ExitCode::from(2);
        }
    };
    let (Some(flag), Some(path)) = (args.next(), args.next()) else {
        eprintln!("{HELP}");
        return ExitCode::from(2);
    };
    let compile = match args.next() {
        None => false,
        Some(flag) if flag == "--compilar" && args.next().is_none() && action != Action::Status => {
            true
        }
        _ => {
            eprintln!("{HELP}");
            return ExitCode::from(2);
        }
    };
    if flag != "--vencord" || path.is_empty() {
        eprintln!("{HELP}");
        return ExitCode::from(2);
    }
    match run(Path::new(&path), action) {
        Ok(message) => {
            println!("{message}");
            if compile {
                let cli = if cfg!(windows) { "pnpm.cmd" } else { "pnpm" };
                for flags in [&["install", "--frozen-lockfile"][..], &["build"][..]] {
                    match std::process::Command::new(cli)
                        .args(flags)
                        .current_dir(&path)
                        .status()
                    {
                        Ok(status) if status.success() => (),
                        other => {
                            eprintln!("No se pudo completar pnpm {flags:?}: {other:?}. Las fuentes siguen instaladas; revisa la copia de seguridad.");
                            return ExitCode::FAILURE;
                        }
                    }
                }
                println!("Compilación completada. Selecciona la carpeta dist de Vencord en Vesktop o usa el instalador oficial de Vencord para Discord Desktop.");
            }
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("No se ha podido completar: {e}");
            ExitCode::FAILURE
        }
    }
}
