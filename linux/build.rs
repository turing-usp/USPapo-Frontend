// Embeds Exact's static web build (USPAPO_WEB) and the window icon in the binary, and fixes the
// default backend (USPAPO_BACKEND) and Supabase (USPAPO_SUPABASE) the app was built against.
use std::{env, fmt::Write as _, fs, path::Path};

fn main() {
    let web = env::var("USPAPO_WEB").expect("USPAPO_WEB: a pasta do build web (scripts/construir.sh linux)");
    println!("cargo:rerun-if-env-changed=USPAPO_WEB");
    println!("cargo:rerun-if-env-changed=USPAPO_BACKEND");
    println!("cargo:rerun-if-env-changed=USPAPO_SUPABASE");
    println!("cargo:rerun-if-changed={web}");

    let mut arquivos = Vec::new();
    juntar(Path::new(&web), Path::new(&web), &mut arquivos);
    arquivos.sort();
    let mut fonte = String::from("pub static ARQUIVOS: &[(&str, &[u8])] = &[\n");
    for (rota, caminho) in &arquivos {
        println!("cargo:rerun-if-changed={caminho}");
        writeln!(fonte, "    ({rota:?}, include_bytes!({caminho:?})),").unwrap();
    }
    fonte.push_str("];\n");

    // The icon as raw RGBA, so the binary needs no PNG decoder.
    let png = Path::new(&env::var("CARGO_MANIFEST_DIR").unwrap()).join("../public/icon-192.png");
    println!("cargo:rerun-if-changed={}", png.display());
    let mut leitor = png::Decoder::new(std::io::BufReader::new(fs::File::open(&png).unwrap()))
        .read_info()
        .unwrap();
    let mut rgba = vec![0; leitor.output_buffer_size().unwrap()];
    let info = leitor.next_frame(&mut rgba).unwrap();
    assert_eq!(info.color_type, png::ColorType::Rgba, "o ícone precisa ser RGBA");
    rgba.truncate(info.buffer_size());
    let saida = env::var("OUT_DIR").unwrap();
    fs::write(Path::new(&saida).join("icone.rgba"), &rgba).unwrap();
    writeln!(fonte, "pub const ICONE_LADO: u32 = {};", info.width).unwrap();
    fs::write(Path::new(&saida).join("arquivos.rs"), fonte).unwrap();

    let backend = env::var("USPAPO_BACKEND").unwrap_or_else(|_| "https://uspapo-backend.onrender.com".into());
    println!("cargo:rustc-env=USPAPO_BACKEND_PADRAO={}", backend.trim_end_matches('/'));
    let supabase = env::var("USPAPO_SUPABASE").unwrap_or_default();
    println!("cargo:rustc-env=USPAPO_SUPABASE_PADRAO={}", supabase.trim_end_matches('/'));
}

fn juntar(raiz: &Path, pasta: &Path, arquivos: &mut Vec<(String, String)>) {
    for entrada in fs::read_dir(pasta).unwrap() {
        let caminho = entrada.unwrap().path();
        if caminho.is_dir() {
            juntar(raiz, &caminho, arquivos);
        } else {
            let rota = caminho.strip_prefix(raiz).unwrap().to_string_lossy().replace('\\', "/");
            arquivos.push((rota, caminho.canonicalize().unwrap().to_string_lossy().into_owned()));
        }
    }
}
