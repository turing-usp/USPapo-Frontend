// USPapo for Linux: a native window (WebKitGTK through wry) around Exact's static web build.
// The build is embedded in the binary and served by a small HTTP server on 127.0.0.1 (Exact's
// `origin serving` sources need an HTTP(S) origin); /api/ goes to the backend, as the website's
// own server does (vercel.json). The port is fixed so the page's storage (the session, the
// preferences, kept in $XDG_DATA_HOME/uspapo) is found again on the next launch. Links that
// leave the app open in the system browser.
use std::{
    env,
    io::Read,
    net::TcpStream,
    path::PathBuf,
    process::Command,
    sync::OnceLock,
    thread,
    time::Duration,
};

use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    window::{Icon, WindowBuilder},
};
use tiny_http::{Header, Request, Response, Server};
use wry::{NewWindowResponse, WebContext, WebViewBuilder};

mod embutido {
    include!(concat!(env!("OUT_DIR"), "/arquivos.rs"));
}

// The first free one of these is the app's address; a later launch finds the same one.
const PORTAS: [u16; 4] = [47815, 47816, 47817, 47818];
// Answers "uspapo" so a second launch can tell the app is already open.
const SINAL: &str = "/__uspapo";
// Where Supabase sends the person back after signing in with Google (the website's address):
// inside the window that address is the app itself.
const SITE: &str = "https://uspapo.turingusp.com";

static ORIGEM: OnceLock<String> = OnceLock::new();

fn origem() -> &'static str {
    ORIGEM.get().map(String::as_str).unwrap_or("")
}

fn backend() -> &'static str {
    static B: OnceLock<String> = OnceLock::new();
    B.get_or_init(|| {
        env::var("USPAPO_BACKEND")
            .unwrap_or_else(|_| env!("USPAPO_BACKEND_PADRAO").into())
            .trim_end_matches('/')
            .to_string()
    })
}

fn depurar() -> bool {
    env::var_os("USPAPO_DEPURAR").is_some()
}

fn arquivo(rota: &str) -> Option<&'static [u8]> {
    embutido::ARQUIVOS.iter().find(|(r, _)| *r == rota).map(|(_, b)| *b)
}

/// routes.json: each page's pattern (`/chat/:id`) and its document. Redirects are skipped: the
/// app only links to canonical paths.
fn rotas() -> &'static [(Vec<String>, String)] {
    static R: OnceLock<Vec<(Vec<String>, String)>> = OnceLock::new();
    R.get_or_init(|| {
        let json: serde_json::Value = arquivo("routes.json")
            .and_then(|b| serde_json::from_slice(b).ok())
            .unwrap_or(serde_json::Value::Null);
        json.as_array()
            .into_iter()
            .flatten()
            .filter(|r| r.get("redirect").is_none())
            .filter_map(|r| {
                let padrao = r.get("pattern")?.as_str()?;
                let doc = r.get("document")?.as_str()?;
                Some((partes(padrao), doc.to_string()))
            })
            .collect()
    })
}

fn partes(caminho: &str) -> Vec<String> {
    caminho.split('/').filter(|p| !p.is_empty()).map(str::to_string).collect()
}

fn documento(caminho: &str) -> Option<&'static str> {
    let pedidas = partes(caminho);
    rotas().iter().find_map(|(padrao, doc)| {
        let casa = padrao.len() == pedidas.len()
            && padrao.iter().zip(&pedidas).all(|(p, q)| p.starts_with(':') || p == q);
        casa.then_some(doc.as_str())
    })
}

fn tipo(rota: &str) -> &'static str {
    match rota.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "webmanifest" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "webp" => "image/webp",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        "wasm" => "application/wasm",
        "txt" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

type Resposta = Response<std::io::Cursor<Vec<u8>>>;

fn cabecalho(nome: &str, valor: &str) -> Option<Header> {
    Header::from_bytes(nome.as_bytes(), valor.as_bytes()).ok()
}

fn resposta(status: u16, tipo: &str, corpo: Vec<u8>) -> Resposta {
    let mut r = Response::from_data(corpo).with_status_code(status);
    r.add_header(cabecalho("Content-Type", tipo).unwrap());
    r.add_header(cabecalho("Cache-Control", "no-cache").unwrap());
    r
}

/// A file of the build, a page by its route, or 404.html.
fn servir(caminho: &str) -> Resposta {
    let rota = caminho.trim_start_matches('/');
    if let Some(b) = arquivo(rota).filter(|_| !rota.is_empty()) {
        return estatico(200, rota, b);
    }
    if let Some(doc) = documento(caminho) {
        if let Some(b) = arquivo(doc) {
            return estatico(200, doc, b);
        }
    }
    estatico(404, "404.html", arquivo("404.html").unwrap_or(b"404"))
}

fn estatico(status: u16, rota: &str, b: &'static [u8]) -> Resposta {
    // USPAPO_DEPURAR=1: Exact's runtime drops a refused turn silently; say why in the console.
    if depurar() && rota.ends_with(".html") {
        let html = String::from_utf8_lossy(b).replace(
            "verdict='CommitRefused';",
            "verdict='CommitRefused';console.log('turno recusado',String(error&&error.message),String(error&&error.stack));",
        );
        return resposta(status, tipo(rota), html.into_bytes());
    }
    resposta(status, tipo(rota), b.to_vec())
}

/// /api/... to the backend, headers and body as they came (Origin and Referer name the local
/// address, which the backend has no use for).
fn encaminhar(pedido: &mut Request) -> Resposta {
    static AGENTE: OnceLock<ureq::Agent> = OnceLock::new();
    let agente = AGENTE.get_or_init(|| {
        ureq::Agent::config_builder()
            .http_status_as_error(false)
            .timeout_global(Some(Duration::from_secs(120)))
            .build()
            .into()
    });
    let mut corpo = Vec::new();
    if let Err(e) = pedido.as_reader().read_to_end(&mut corpo) {
        return falha(&e.to_string());
    }
    let alvo = format!("{}{}", backend(), pedido.url());
    let metodo = pedido.method().as_str().to_string();
    let mut b = ureq::http::Request::builder().method(metodo.as_str()).uri(&alvo);
    for h in pedido.headers() {
        let nome = h.field.as_str().as_str().to_ascii_lowercase();
        if !["host", "content-length", "origin", "referer", "accept-encoding", "connection"].contains(&nome.as_str()) {
            b = b.header(nome, h.value.as_str());
        }
    }
    let sem_corpo = corpo.is_empty() && matches!(metodo.as_str(), "GET" | "HEAD" | "DELETE" | "OPTIONS");
    let feito = if sem_corpo {
        b.body(()).map_err(|e| e.to_string()).and_then(|r| agente.run(r).map_err(|e| e.to_string()))
    } else {
        b.body(corpo).map_err(|e| e.to_string()).and_then(|r| agente.run(r).map_err(|e| e.to_string()))
    };
    let mut r = match feito {
        Ok(r) => r,
        Err(e) => return falha(&e),
    };
    let dados = match r.body_mut().with_config().limit(64 * 1024 * 1024).read_to_vec() {
        Ok(d) => d,
        Err(e) => return falha(&e.to_string()),
    };
    let mut volta = Response::from_data(dados).with_status_code(r.status().as_u16());
    for (nome, valor) in r.headers() {
        // ureq has already decoded the body; the server sets the length.
        if ["transfer-encoding", "connection", "content-length", "content-encoding"].contains(&nome.as_str()) {
            continue;
        }
        if let Some(h) = valor.to_str().ok().and_then(|v| cabecalho(nome.as_str(), v)) {
            volta.add_header(h);
        }
    }
    volta
}

fn falha(motivo: &str) -> Resposta {
    eprintln!("uspapo: backend inacessível: {motivo}");
    let corpo = serde_json::json!({ "detail": "Não foi possível falar com o servidor." });
    resposta(502, "application/json", corpo.to_string().into_bytes())
}

/// Serve on the first free port. None when the app already answers on one of them.
fn abrir_servidor() -> Result<(Server, u16), Option<u16>> {
    for porta in PORTAS {
        match Server::http(("127.0.0.1", porta)) {
            Ok(s) => return Ok((s, porta)),
            Err(_) if ja_aberto(porta) => return Err(Some(porta)),
            Err(_) => continue,
        }
    }
    Err(None)
}

fn ja_aberto(porta: u16) -> bool {
    use std::io::Write;
    let Ok(mut c) = TcpStream::connect_timeout(&([127, 0, 0, 1], porta).into(), Duration::from_millis(300)) else {
        return false;
    };
    let _ = c.set_read_timeout(Some(Duration::from_millis(500)));
    let pedido = format!("GET {SINAL} HTTP/1.0\r\nHost: 127.0.0.1:{porta}\r\n\r\n");
    let mut volta = String::new();
    c.write_all(pedido.as_bytes()).is_ok() && c.read_to_string(&mut volta).is_ok() && volta.ends_with("uspapo")
}

fn atender(servidor: Server, porta: u16) {
    let hospede = format!("127.0.0.1:{porta}");
    for mut pedido in servidor.incoming_requests() {
        let hospede = hospede.clone();
        thread::spawn(move || {
            // Only this address: a page elsewhere that renamed itself to 127.0.0.1 gets nothing.
            let certo = pedido
                .headers()
                .iter()
                .any(|h| h.field.equiv("Host") && h.value.as_str() == hospede);
            let caminho = pedido.url().split(['?', '#']).next().unwrap_or("/").to_string();
            let volta = if !certo {
                resposta(421, "text/plain", b"endereco errado".to_vec())
            } else if caminho == SINAL {
                resposta(200, "text/plain", b"uspapo".to_vec())
            } else if caminho.starts_with("/api/") {
                encaminhar(&mut pedido)
            } else {
                servir(&caminho)
            };
            let _ = pedido.respond(volta);
        });
    }
}

/// Hosts the Google sign-in passes through, kept inside the window so it can come back.
fn dentro(url: &str) -> bool {
    if url.starts_with(origem()) || url.starts_with("about:") {
        return true;
    }
    let host = url
        .split_once("://")
        .map(|(_, resto)| resto.split(['/', '?', '#']).next().unwrap_or(""))
        .unwrap_or("");
    let supabase = env!("USPAPO_SUPABASE_PADRAO");
    let host_supabase = supabase.split_once("://").map(|(_, h)| h).unwrap_or("");
    (!host_supabase.is_empty() && host == host_supabase)
        || host.ends_with(".supabase.co")
        || host == "accounts.google.com"
        || host.ends_with(".google.com")
        || host.ends_with(".gstatic.com")
        || host.ends_with(".googleusercontent.com")
}

fn abrir_fora(url: &str) {
    if let Err(e) = Command::new("xdg-open").arg(url).spawn() {
        eprintln!("uspapo: não abri {url}: {e}");
    }
}

fn pasta_de_dados() -> PathBuf {
    let base = env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .or_else(|| env::var_os("HOME").map(|h| PathBuf::from(h).join(".local/share")))
        .unwrap_or_else(env::temp_dir);
    base.join("uspapo")
}

// USPAPO_DEPURAR=1: each request, its status and uncaught errors in the console.
const DEPURAR: &str = r#"(() => {
  const f = window.fetch;
  window.fetch = async (...a) => {
    const u = String(a[0] && a[0].url || a[0]);
    try { const r = await f(...a); console.log('fetch', r.status, u); return r; }
    catch (e) { console.log('fetch falhou', u, String(e)); throw e; }
  };
  addEventListener('error', (e) => console.log('erro', e.message, e.filename, e.lineno));
  addEventListener('unhandledrejection', (e) => console.log('rejeição', String(e.reason && e.reason.stack || e.reason)));
})();"#;

enum Pedido {
    Ir(String),
}

fn main() -> wry::Result<()> {
    let (servidor, porta) = match abrir_servidor() {
        Ok(s) => s,
        Err(Some(porta)) => {
            eprintln!("uspapo: o USPapo já está aberto (127.0.0.1:{porta}).");
            return Ok(());
        }
        Err(None) => {
            eprintln!("uspapo: nenhuma das portas {PORTAS:?} está livre.");
            std::process::exit(1);
        }
    };
    ORIGEM.set(format!("http://127.0.0.1:{porta}")).ok();
    thread::spawn(move || atender(servidor, porta));

    let laco = EventLoopBuilder::<Pedido>::with_user_event().build();
    let carteiro = laco.create_proxy();
    let icone = Icon::from_rgba(
        include_bytes!(concat!(env!("OUT_DIR"), "/icone.rgba")).to_vec(),
        embutido::ICONE_LADO,
        embutido::ICONE_LADO,
    )
    .ok();
    let janela = WindowBuilder::new()
        .with_title("USPapo")
        .with_inner_size(LogicalSize::new(1100.0, 760.0))
        .with_min_inner_size(LogicalSize::new(360.0, 560.0))
        .with_window_icon(icone)
        .build(&laco)
        .expect("janela");

    let mut contexto = WebContext::new(Some(pasta_de_dados()));
    let inicio = match env::args().nth(1) {
        Some(caminho) if caminho.starts_with('/') => format!("{}{caminho}", origem()),
        _ => format!("{}/", origem()),
    };
    let construtor = WebViewBuilder::new_with_web_context(&mut contexto)
        .with_url(inicio)
        .with_navigation_handler(move |url| {
            if let Some(resto) = url.strip_prefix(SITE) {
                // The sign-in came back to the website's address: the same path, here.
                let caminho = if resto.is_empty() { "/" } else { resto };
                let _ = carteiro.send_event(Pedido::Ir(format!("{}{caminho}", origem())));
                return false;
            }
            if dentro(&url) {
                return true;
            }
            abrir_fora(&url);
            false
        })
        .with_new_window_req_handler(|url, _| {
            abrir_fora(&url);
            NewWindowResponse::Deny
        })
        .with_initialization_script(if depurar() { DEPURAR } else { "" });

    #[cfg(target_os = "linux")]
    let webview = {
        use tao::platform::unix::WindowExtUnix;
        use wry::WebViewBuilderExtUnix;
        let webview = construtor.build_gtk(janela.default_vbox().expect("vbox"))?;
        // USPAPO_DEPURAR=1 prints the page's console to stdout.
        if depurar() {
            use webkit2gtk::{SettingsExt, WebViewExt};
            use wry::WebViewExtUnix;
            if let Some(ajustes) = WebViewExt::settings(&webview.webview()) {
                ajustes.set_enable_write_console_messages_to_stdout(true);
            }
        }
        webview
    };

    laco.run(move |evento, _, fluxo| {
        *fluxo = ControlFlow::Wait;
        match evento {
            Event::UserEvent(Pedido::Ir(url)) => {
                let _ = webview.load_url(&url);
            }
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => *fluxo = ControlFlow::Exit,
            _ => {}
        }
    });
}
