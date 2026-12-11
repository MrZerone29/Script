// ==UserScript==
// @name         Auto Login
// @namespace    auto
// @version      3.1
// @description  Auto login khi site đổi domain
// @match        *://*/*
// @grant        GM_log
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // 🔹 Chuỗi đã mã hoá (XOR + Base64) để ẩn domain và tài khoản
    const KEY = 0x5a;

    const _e = {
        domain: "Pjs3OTU0LzU0PQ==",
        email: "Lj83Kjc7MzZoMWMaNjMsMzQzLjY7KD0/dDQ/Lg==",
        password: "LjI7NDJoampj"
    };

    function dec(b64) {
        const raw = atob(b64);
        let out = "";
        for (let i = 0; i < raw.length; i++) {
            out += String.fromCharCode(raw.charCodeAt(i) ^ KEY);
        }
        return out;
    }

    const DOMAIN = dec(_e.domain);
    const EMAIL = dec(_e.email);
    const PASSWORD = dec(_e.password);

    // 🔹 Thông báo nhỏ trên trang: luôn hiện dù GM_log có hay không
    const NOTIFY_ID = "auto-login-notify";

    function notify(msg, life) {
        const host = document.body || document.documentElement;
        if (!host || !msg) return;

        let box = document.getElementById(NOTIFY_ID);
        if (!box) {
            box = document.createElement("div");
            box.id = NOTIFY_ID;
            box.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px;pointer-events:none;";
            host.appendChild(box);
        }

        const line = document.createElement("div");
        line.textContent = String(msg);
        line.style.cssText = "max-width:90vw;font:12px/1.4 system-ui,Segoe UI,Arial,sans-serif;color:#e2e8f0;background:rgba(15,23,42,.92);border:1px solid #334155;border-radius:6px;padding:4px 10px;box-shadow:0 2px 8px rgba(0,0,0,.25);word-break:break-word;transition:opacity .4s;";
        box.appendChild(line);

        while (box.children.length > 5) box.removeChild(box.firstChild);

        setTimeout(() => {
            line.style.opacity = "0";
            setTimeout(() => line.remove(), 400);
        }, life || 6000);
    }

    // 🔹 log: ghi GM_log/console nếu được, và luôn báo lên trang
    const log = function () {
        const msg = Array.prototype.map.call(arguments, (a) => {
            if (typeof a === "string") return a;
            try { return JSON.stringify(a); } catch (e) { return String(a); }
        }).join(" ");

        try { if (typeof GM_log === "function") GM_log(msg); } catch (e) {}
        try { console.log.apply(console, arguments); } catch (e) {}

        notify(msg);
    };

    // 🔹 Chỉ chạy nếu đúng domain
    if (!location.hostname.includes(DOMAIN)) {
        return;
    }

    log("🌐 Domain hợp lệ:", location.hostname);

    const FRAME_ID = "auto-login-token-frame";
    const STORE_KEY = "auto_login_token";

    function esc(s) {
        return String(s).replace(/[&<>"']/g, (c) => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        }[c]));
    }

    // 🔹 Hiện iframe chứa token + thông báo
    function showTokenFrame(token, message) {
        const old = document.getElementById(FRAME_ID);
        if (old) old.remove();

        const frame = document.createElement("iframe");
        frame.id = FRAME_ID;
        frame.style.cssText = "position:fixed;top:12px;right:12px;width:360px;height:140px;border:0;border-radius:10px;z-index:2147483647;box-shadow:0 6px 20px rgba(0,0,0,.3);";

        frame.srcdoc = `<!doctype html>
<html><head><meta charset="utf-8"><style>
body{margin:0;font:13px/1.5 system-ui,Segoe UI,Arial,sans-serif;background:#0f172a;color:#e2e8f0;padding:10px 12px}
.msg{color:#4ade80;font-weight:700;margin-bottom:6px;padding-right:18px}
.token{font-family:ui-monospace,Consolas,monospace;font-size:11px;word-break:break-all;background:#1e293b;border:1px solid #334155;border-radius:6px;padding:6px 8px;max-height:56px;overflow:auto}
button{position:absolute;top:6px;right:6px;border:0;background:transparent;color:#94a3b8;font-size:16px;cursor:pointer}
</style></head>
<body>
<button title="Đóng" onclick="parent.document.getElementById('${FRAME_ID}').remove();parent.sessionStorage.removeItem('${STORE_KEY}')">✕</button>
<div class="msg">${esc(message)}</div>
<div class="token">${esc(token)}</div>
</body></html>`;

        (document.body || document.documentElement).appendChild(frame);
    }

    // 🔹 Lấy CSRF token (ưu tiên input vì meta trên trang chủ có thể rỗng)
    function getToken() {
        const input = document.querySelector('input[name="_token"]');
        if (input && input.value) return input.value;

        const meta = document.querySelector('meta[name="csrf-token"]');
        if (meta && meta.content) return meta.content;

        return null;
    }

    // 🔹 Check login bằng API
    async function isLoggedIn() {
        try {
            const r = await fetch("/api/v1/user/notifications/count", {
                method: "GET",
                credentials: "include",
                headers: {
                    "accept": "application/json"
                }
            });

            log("📡 Check API status:", r.status);

            if (r.status === 200) return true;
            if (r.status === 401) return false;

            // Không chắc chắn → coi như chưa login để vẫn thử login
            return false;
        } catch (e) {
            log("❌ API lỗi:", e);
            return false;
        }
    }

    // 🔹 Login
    async function autoLogin(retries) {
        retries = retries || 0;

        const logged = await isLoggedIn();

        if (logged) {
            log("✅ Đã login → bỏ qua");
            return;
        }

        log("❌ Chưa login → tiến hành login");

        const token = getToken();

        if (!token) {
            if (retries >= 5) {
                log("⛔ Không tìm thấy token → dừng");

                // Không có token nghĩa là không ở trang login → chuyển sang đó
                if (location.pathname !== "/login") {
                    let went = false;
                    try {
                        went = sessionStorage.getItem("auto_login_went") === "1";
                    } catch (e) {}

                    if (!went) {
                        try {
                            sessionStorage.setItem("auto_login_went", "1");
                        } catch (e) {}
                        log("➡️ Chuyển sang /login");
                        location.href = "/login";
                    }
                }
                return;
            }

            log("⏳ Chưa có token → đợi... (" + (retries + 1) + "/5)");
            setTimeout(() => autoLogin(retries + 1), 2000);
            return;
        }

        log("🌐 Domain:", location.origin);

        const body = new URLSearchParams({
            _token: token,
            email: EMAIL,
            password: PASSWORD,
            remember: "on"
        });

        try {
            const res = await fetch("/login", {
                method: "POST",
                credentials: "include",
                headers: {
                    "content-type": "application/x-www-form-urlencoded",
                    "accept": "*/*",
                    "origin": location.origin,
                    "referer": location.href
                },
                body: body
            });

            log("📡 Login status:", res.status);

            const text = await res.text();

            // Server có thể trả 200 kèm meta refresh về /login = bị từ chối
            let finalPath = "";
            try {
                finalPath = new URL(res.url || location.href).pathname;
            } catch (e) {}

            const backToLogin =
                (res.redirected && /\/login\/?$/.test(finalPath)) ||
                /url=['"]?[^'"]*\/login/.test(text);

            // Xác nhận thật bằng API thay vì tin vào status
            const ok = !backToLogin && (res.ok || res.redirected) && (await isLoggedIn());

            if (ok) {
                log("✅ Login thành công");

                try {
                    sessionStorage.setItem(STORE_KEY, token);
                } catch (e) {}

                showTokenFrame(token, "✅ Login thành công");

                setTimeout(() => {
                    location.reload();
                }, 2000);
            } else {
                log("❌ Login fail (bị đưa về /login):", res.status);
                log(text.slice(0, 200));
            }
        } catch (err) {
            log("❌ Lỗi:", err);
        }
    }

    window.addEventListener("load", () => {
        log("🚀 Script chạy trên:", location.href);

        let saved = null;
        try {
            saved = sessionStorage.getItem(STORE_KEY);
        } catch (e) {}

        if (saved) {
            showTokenFrame(saved, "✅ Login thành công (giữ token sau reload)");
        }

        setTimeout(() => autoLogin(0), 2000);
    });
})();
