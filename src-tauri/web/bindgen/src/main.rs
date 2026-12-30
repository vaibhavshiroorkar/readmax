//! readmax-web-bindgen <in.wasm> <out dir>
fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [input, out] = args.as_slice() else {
        panic!("usage: readmax-web-bindgen <in.wasm> <out dir>")
    };
    wasm_bindgen_cli_support::Bindgen::new()
        .input_path(input)
        .web(true)
        .expect("web output")
        .typescript(false)
        .generate(out)
        .expect("generate the bindings");
}
