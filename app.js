(function () {
  "use strict";

  const FALLBACK_EMAIL = "";
  const DEFAULT_SUBJECT = "مشكلة في طلب نظام - Q9";

  const state = {
    lang: localStorage.getItem("q9_lang") || "ar",
    theme: localStorage.getItem("q9_theme") || "dark",
    projects: [],
    siteConfig: null,
  };

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function t(key) {
    const dict = window.Q9_I18N?.[state.lang] || window.Q9_I18N?.ar || {};
    return dict[key] ?? key;
  }

  function getContactEmail(cfg) {
    const c = cfg || state.siteConfig || {};
    const val = c.contact_email || c.email || "";
    return typeof val === "string" && val.trim() ? val.trim() : FALLBACK_EMAIL;
  }

  function applyThemeAndLang() {
    const dict = window.Q9_I18N?.[state.lang] || window.Q9_I18N?.ar || {};
    document.documentElement.lang = dict.lang || state.lang;
    document.documentElement.dir = dict.dir || (state.lang === "ar" ? "rtl" : "ltr");
    document.documentElement.setAttribute("data-theme", state.theme);

    const langBtn = document.getElementById("langToggle");
    if (langBtn) langBtn.textContent = dict.lang_btn || (state.lang === "ar" ? "EN" : "عربي");

    const themeBtn = document.getElementById("themeToggle");
    if (themeBtn) themeBtn.textContent = state.theme === "dark" ? "☀" : "☾";

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      if (k && dict[k] !== undefined) el.textContent = dict[k];
    });
  }

  function getRouteFromPath(pathname) {
    const clean = (pathname || "/").replace(/\/+$/, "") || "/";
    if (clean === "/") return { page: "home", slug: null };
    if (clean === "/services") return { page: "services", slug: null };
    if (clean === "/portfolio") return { page: "portfolio", slug: null };
    if (clean.startsWith("/portfolio/")) return { page: "portfolio", slug: clean.replace("/portfolio/", "") };
    if (clean === "/request") return { page: "request", slug: null };
    if (clean === "/about") return { page: "about", slug: null };
    if (clean === "/contact") return { page: "contact", slug: null };
    return { page: "home", slug: null };
  }

  function setActivePage(pageName) {
    document.querySelectorAll(".page-view").forEach((sec) => {
      const isActive = sec.id === `page-${pageName}`;
      sec.classList.toggle("active", isActive);
      sec.style.display = isActive ? "block" : "none";
    });
    document.querySelectorAll(".nav-link").forEach((a) => {
      a.classList.toggle("active", a.getAttribute("data-route") === pageName);
    });
    document.getElementById("navLinks")?.classList.remove("open");
  }

  async function navigate(path, push = true) {
    const targetPath = path.startsWith("/") ? path : `/${path}`;
    if (push && window.location.pathname !== targetPath) {
      window.history.pushState({}, "", targetPath);
    }
    const { page, slug } = getRouteFromPath(targetPath);
    setActivePage(page);
    if (slug) openProjectModalBySlug(slug);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function projectLinks(p) {
    const a = (url, label, attr) => url ? `<a class="btn btn-primary btn-sm" href="${esc(url)}" ${attr}>${label}</a>` : "";
    const en = state.lang === "en";
    return a(p.file_url, en ? "Download" : (p.file_url || "").endsWith(".apk") ? "تحميل APK" : "تحميل الملف", "download") +
      a(p.link, en ? "Open link" : "فتح الرابط", 'target="_blank" rel="noopener"');
  }

  function renderProjectsGrid(containerId, projects) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!Array.isArray(projects) || !projects.length) {
      el.innerHTML = `<div class="card"><p class="card-text">${esc(t("portfolio_sub"))}</p></div>`;
      return;
    }
    el.innerHTML = projects
      .map((p) => {
        const title = state.lang === "en" ? p.title_en || p.title_ar : p.title_ar || p.title_en;
        const summary = state.lang === "en" ? p.summary_en || p.summary_ar : p.summary_ar || p.summary_en;
        const img = p.image
          ? `<img src="${esc(p.image)}" alt="${esc(title)}" style="width:100%;max-height:240px;object-fit:cover;border-radius:12px;margin-bottom:14px;" />`
          : "";
        return `
          <article class="card">
            ${img}
            <h3 class="card-title">${esc(title)}</h3>
            <p class="card-text" style="margin-bottom:16px;">${esc(summary)}</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              ${projectLinks(p)}
              <button type="button" class="btn btn-primary btn-sm" data-open-project="${esc(p.slug)}">${esc(t("btn_view_details"))}</button>
              <button type="button" class="btn btn-secondary btn-sm" data-copy-project="${esc(p.slug)}">${esc(t("btn_share_link"))}</button>
            </div>
          </article>
        `;
      })
      .join("");

    el.querySelectorAll("[data-open-project]").forEach((btn) => {
      btn.addEventListener("click", () => openProjectModalBySlug(btn.getAttribute("data-open-project")));
    });
    el.querySelectorAll("[data-copy-project]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const slug = btn.getAttribute("data-copy-project");
        const url = `${window.location.origin}/portfolio/${slug}`;
        try {
          await navigator.clipboard.writeText(url);
          btn.textContent = t("copied_msg");
        } catch (_) {}
      });
    });
  }

  function openProjectModalBySlug(slug) {
    const p = state.projects.find((item) => item.slug === slug);
    const modal = document.getElementById("projectModal");
    const body = document.getElementById("projectModalBody");
    if (!modal || !body || !p) return;

    const title = state.lang === "en" ? p.title_en || p.title_ar : p.title_ar || p.title_en;
    const desc =
      state.lang === "en"
        ? p.description_en || p.description_ar || p.summary_en
        : p.description_ar || p.description_en || p.summary_ar;
    const features = (state.lang === "en" && p.features_en) || p.features || [];
    const tech = Array.isArray(p.tech) ? p.tech : [];

    body.innerHTML = `
      <h2 style="margin-bottom:10px;">${esc(title)}</h2>
      <p style="color:var(--text-muted);margin-bottom:16px;white-space:pre-wrap;">${esc(desc)}</p>
      ${features.length ? `<h3 style="margin-bottom:8px;">${esc(t("modal_features"))}</h3><ul style="margin-bottom:14px;">${features.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
      ${tech.length ? `<h3 style="margin-bottom:8px;">${esc(t("modal_tech"))}</h3><p style="color:var(--text-muted);margin-bottom:18px;">${esc(tech.join(" · "))}</p>` : ""}
      <div style="display:flex;gap:10px;flex-wrap:wrap;">${projectLinks(p)}</div><br/>
      <button type="button" class="btn btn-primary btn-sm" id="modalRequestSimilarBtn">${esc(t("modal_request_similar"))}</button>
    `;
    modal.classList.add("open");
    modal.style.display = "flex";

    document.getElementById("modalRequestSimilarBtn")?.addEventListener("click", () => {
      modal.classList.remove("open");
      modal.style.display = "none";
      navigate("/request");
    });
  }

  function renderContactChannels() {
    const box = document.getElementById("contactChannelsBox");
    if (!box) return;
    const cfg = state.siteConfig || {};
    const email = getContactEmail(cfg);
    const whatsapp = typeof cfg.whatsapp === "string" ? cfg.whatsapp.trim() : "";
    const subj = encodeURIComponent(cfg.support_subject || DEFAULT_SUBJECT);

    const rows = !email ? [] : [
      `<div style="margin-bottom:12px;">
        <strong>البريد الإلكتروني:</strong><br/>
        <a href="mailto:${esc(email)}?subject=${subj}" style="color:var(--blue);text-decoration:underline;">${esc(email)}</a>
        <button type="button" class="btn btn-secondary btn-sm" id="copyContactEmailBtn" style="margin-inline-start:8px;">نسخ البريد</button>
      </div>`,
    ];
    if (whatsapp) {
      rows.push(`<div style="margin-bottom:12px;"><strong>واتساب:</strong> <span dir="ltr">${esc(whatsapp)}</span></div>`);
    }
    box.innerHTML = rows.join("");

    document.getElementById("copyContactEmailBtn")?.addEventListener("click", async (ev) => {
      try {
        await navigator.clipboard.writeText(email);
        ev.currentTarget.textContent = "تم النسخ";
      } catch (_) {}
    });
  }

  function injectRequestFallbackEmail() {
    const form = document.getElementById("requestForm");
    const email = getContactEmail();
    if (!email || !form || document.getElementById("q9RequestMailFallback")) return;
    const subj = encodeURIComponent(DEFAULT_SUBJECT);
    const box = document.createElement("div");
    box.id = "q9RequestMailFallback";
    box.style.cssText =
      "margin-top:18px;padding:14px 16px;border-radius:12px;background:#111827;border:1px solid #374151;color:#e5e7eb;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;";
    box.innerHTML = `
      <span style="font-size:0.9rem;">تواجه مشكلة في إرسال الطلب؟ تواصل مباشرة: <a href="mailto:${esc(email)}?subject=${subj}" style="color:#38bdf8;text-decoration:underline;">${esc(email)}</a></span>
      <button type="button" class="btn btn-secondary btn-sm" id="q9CopyFallbackMail">نسخ البريد</button>
    `;
    form.appendChild(box);
    document.getElementById("q9CopyFallbackMail")?.addEventListener("click", async (ev) => {
      try {
        await navigator.clipboard.writeText(email);
        ev.currentTarget.textContent = "تم النسخ";
      } catch (_) {}
    });
  }

  // The server rejects tokens younger than 2s, so fetch early and wait if needed
  let tokenPromise = null;
  function prefetchToken() {
    tokenPromise = requestToken().then((token) => ({ token, at: Date.now() }));
  }
  async function fetchChallengeToken() {
    if (!tokenPromise) prefetchToken();
    let t0 = await tokenPromise;
    if (!t0.token || Date.now() - t0.at > 6000000) {
      prefetchToken();
      t0 = await tokenPromise;
    }
    const wait = 3100 - (Date.now() - t0.at);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    return t0.token;
  }

  async function requestToken() {
    try {
      const res = await fetch("/api/challenge", { cache: "no-store" });
      if (!res.ok) return "";
      const data = await res.json();
      return data.token || "";
    } catch (_) {
      return "";
    }
  }

  function showAlert(el, type, msg) {
    if (!el) return;
    el.className = `alert show alert-${type}`;
    el.textContent = msg;
  }

  async function bindForms() {
    prefetchToken();
    const reqForm = document.getElementById("requestForm");
    if (reqForm) {
      reqForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById("requestAlert");
        const platforms = Array.from(reqForm.querySelectorAll('input[name="platform"]:checked')).map((i) => i.value);
        if (!platforms.length) {
          showAlert(alertEl, "error", "يرجى اختيار منصة واحدة على الأقل.");
          return;
        }
        const btn = reqForm.querySelector('[type="submit"]');
        if (btn.disabled) return;
        btn.disabled = true;
        showAlert(alertEl, "success", "جارٍ الإرسال...");
        const token = await fetchChallengeToken();
        const fd = new FormData(reqForm);
        fd.set("platforms", JSON.stringify(platforms));
        fd.set("form_token", token);

        try {
          const res = await fetch("/api/requests", { method: "POST", body: fd });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.success) {
            showAlert(alertEl, "error", `${data.detail || "تعذر إرسال الطلب."} يمكنك التواصل على: ${getContactEmail()}`);
            return;
          }
          showAlert(alertEl, "success", `تم إرسال طلبك بنجاح. الرقم المرجعي: ${data.reference_code}`);
          reqForm.reset();
        } catch (_) {
          showAlert(alertEl, "error", `تعذر الاتصال بالخادم. تواصل معنا مباشرة على: ${getContactEmail()}`);
        } finally {
          btn.disabled = false;
        }
      });
    }

    const contactForm = document.getElementById("contactForm");
    if (contactForm) {
      contactForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById("contactAlert");
        const token = await fetchChallengeToken();
        const payload = {
          sender_name: contactForm.querySelector('[name="sender_name"]')?.value.trim() || "",
          email: contactForm.querySelector('[name="email"]')?.value.trim() || "",
          phone: contactForm.querySelector('[name="phone"]')?.value.trim() || "",
          subject: contactForm.querySelector('[name="subject"]')?.value.trim() || "",
          message: contactForm.querySelector('[name="message"]')?.value.trim() || "",
          website_url: contactForm.querySelector('[name="website_url"]')?.value || "",
          form_token: token,
        };
        try {
          const res = await fetch("/api/contact", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.success) {
            showAlert(alertEl, "error", data.detail || "تعذر إرسال الرسالة.");
            return;
          }
          showAlert(alertEl, "success", `تم إرسال رسالتك بنجاح. المرجع: ${data.reference_code}`);
          contactForm.reset();
        } catch (_) {
          showAlert(alertEl, "error", "تعذر الاتصال بالخادم.");
        }
      });
    }
  }

  async function loadInitialData() {
    try {
      const [cfgRes, projRes] = await Promise.all([
        fetch("/api/config", { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
      ]);
      if (cfgRes.ok) state.siteConfig = await cfgRes.json();
      if (projRes.ok) {
        const projData = await projRes.json();
        state.projects = projData.projects || [];
      }
    } catch (_) {}

    renderProjectsGrid("homeProjectsGrid", state.projects.slice(0, 2));
    renderProjectsGrid("portfolioProjectsGrid", state.projects);
    renderContactChannels();
    injectRequestFallbackEmail();
  }

  document.addEventListener("DOMContentLoaded", async () => {
    applyThemeAndLang();

    document.querySelectorAll("[data-nav]").forEach((a) => {
      a.addEventListener("click", (e) => {
        const href = a.getAttribute("data-nav");
        if (!href) return;
        e.preventDefault();
        navigate(href, true);
      });
    });

    document.getElementById("langToggle")?.addEventListener("click", () => {
      state.lang = state.lang === "ar" ? "en" : "ar";
      localStorage.setItem("q9_lang", state.lang);
      applyThemeAndLang();
      renderProjectsGrid("homeProjectsGrid", state.projects.slice(0, 2));
      renderProjectsGrid("portfolioProjectsGrid", state.projects);
      renderContactChannels();
    });

    document.getElementById("themeToggle")?.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      localStorage.setItem("q9_theme", state.theme);
      applyThemeAndLang();
    });

    document.getElementById("menuToggle")?.addEventListener("click", () => {
      document.getElementById("navLinks")?.classList.toggle("open");
    });

    const modal = document.getElementById("projectModal");
    document.getElementById("modalCloseBtn")?.addEventListener("click", () => {
      if (modal) {
        modal.classList.remove("open");
        modal.style.display = "none";
      }
    });
    modal?.addEventListener("click", (e) => {
      if (e.target === modal) {
        modal.classList.remove("open");
        modal.style.display = "none";
      }
    });

    window.addEventListener("popstate", () => {
      const { page, slug } = getRouteFromPath(window.location.pathname);
      setActivePage(page);
      if (slug) openProjectModalBySlug(slug);
    });

    await bindForms();
    const { page, slug } = getRouteFromPath(window.location.pathname);
    setActivePage(page);
    await loadInitialData();
    if (slug) openProjectModalBySlug(slug);
  });
})();
