//! The browser hands the sign-in result back to a one-shot HTTP listener on
//! 127.0.0.1. These helpers read that request; the listener is in desktop.rs.

/// What the browser's redirect carried.
#[derive(Debug, PartialEq, Eq)]
pub enum Redirect {
    Code(String),
    /// The user said no, or Google refused (`access_denied` and others).
    Refused(String),
    /// Some other request to the port, such as `/favicon.ico`.
    Other,
}

/// Reads the request line, `GET /?code=...&state=... HTTP/1.1`. A state that
/// does not match is refused: the request did not come from our sign-in.
pub fn parse_request_line(line: &str, expected_state: &str) -> Redirect {
    let Some(target) = line.split_whitespace().nth(1) else {
        return Redirect::Other;
    };
    let Ok(url) = tauri::Url::parse(&format!("http://127.0.0.1{target}")) else {
        return Redirect::Other;
    };
    if url.path() != "/" {
        return Redirect::Other;
    }
    let mut code = None;
    let mut state = None;
    let mut error = None;
    for (key, value) in url.query_pairs() {
        match key.as_ref() {
            "code" => code = Some(value.into_owned()),
            "state" => state = Some(value.into_owned()),
            "error" => error = Some(value.into_owned()),
            _ => {}
        }
    }
    if let Some(error) = error {
        return Redirect::Refused(error);
    }
    match (code, state) {
        (Some(code), Some(state)) if state == expected_state => Redirect::Code(code),
        (Some(_), _) => Redirect::Refused("state_mismatch".into()),
        _ => Redirect::Other,
    }
}

/// The page the browser shows after the redirect.
pub fn response(signed_in: bool) -> String {
    let message = if signed_in {
        "Readmax is signed in. You can close this tab."
    } else {
        "Readmax did not sign in. You can close this tab and try again from Readmax."
    };
    let body = format!(
        "<!doctype html><meta charset=\"utf-8\"><title>Readmax</title>\
         <body style=\"font:18px system-ui;margin:3rem\"><p>{message}</p></body>"
    );
    format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_the_code_when_the_state_matches() {
        let line = "GET /?state=abc&code=4%2F0Ab_x&scope=x HTTP/1.1";
        assert_eq!(
            parse_request_line(line, "abc"),
            Redirect::Code("4/0Ab_x".into())
        );
    }

    #[test]
    fn refuses_a_code_with_another_state() {
        let line = "GET /?state=evil&code=x HTTP/1.1";
        assert_eq!(
            parse_request_line(line, "abc"),
            Redirect::Refused("state_mismatch".into())
        );
    }

    #[test]
    fn reports_a_refusal_from_google() {
        let line = "GET /?error=access_denied&state=abc HTTP/1.1";
        assert_eq!(
            parse_request_line(line, "abc"),
            Redirect::Refused("access_denied".into())
        );
    }

    #[test]
    fn ignores_other_requests() {
        assert_eq!(
            parse_request_line("GET /favicon.ico HTTP/1.1", "abc"),
            Redirect::Other
        );
        assert_eq!(parse_request_line("garbage", "abc"), Redirect::Other);
    }
}
