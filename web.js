// ==UserScript==
// @name         Auto Login
// @namespace    auto
// @version      3.3
// @description  Auto login khi site đổi domain
// @include      /^https?:\/\/damconuong\.[a-z0-9-]+(\.[a-z]{2})?(:\d+)?([\/?#]|$)/i
// @grant        GM_log
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // 🔹 Chuỗi đã mã hoá (XOR + Base64) để ẩn domain và tài khoản
    const KEY = 0x5a;

    const _e = {
//        domain: "Pjs3OTU0LzU0PQ==",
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

//    const DOMAIN = dec(_e.domain);
    const EMAIL = dec(_e.email);
    const PASSWORD = dec(_e.password);

    // 🔹 log: chỉ ghi GM_log/console, không hiện gì trên trang
    const log = function () {
        const msg = Array.prototype.map.call(arguments, (a) => {
            if (typeof a === "string") return a;
            try { return JSON.stringify(a); } catch (e) { return String(a); }
        }).join(" ");

        try { if (typeof GM_log === "function") GM_log(msg); } catch (e) {}
        try { console.log.apply(console, arguments); } catch (e) {}
    };
/*
    // 🔹 Chỉ chạy nếu đúng domain
    if (!location.hostname.includes(DOMAIN)) {
        return;
    }

    log("🌐 Domain hợp lệ:", location.hostname);
*/
    const STORE_KEY = "auto_login_token";

    // 🔹 Lấy CSRF token
    function getToken() {
        const meta = document.querySelector('meta[name="csrf-token"]');
        const input = document.querySelector('input[name="_token"]');

        if (meta && meta.content) return meta.content;
        if (input && input.value) return input.value;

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
                log("⛔ Không tìm thấy token sau nhiều lần thử → dừng");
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

            if (res.ok || res.redirected) {
                log("✅ Login thành công");
                log("🔑 Token:", token);

                try {
                    sessionStorage.setItem(STORE_KEY, token);
                } catch (e) {}

                setTimeout(() => {
                    location.reload();
                }, 2000);
            } else {
                const text = await res.text();
                log("❌ Login fail:", text);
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
            log("✅ Token đã lưu sau reload:", saved);
        }

        setTimeout(() => autoLogin(0), 2000);
    });
})();
