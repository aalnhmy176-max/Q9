(function () {
  "use strict";

  const PAGE_TITLES = {
    home: { ar: "Q9 Technologies | حلول برمجية وأنظمة رقمية متطورة", en: "Q9 Technologies | Technology. Innovation. Possibilities." },
    services: { ar: "الخدمات | Q9 Technologies", en: "Services | Q9 Technologies" },
    portfolio: { ar: "الأعمال والمشاريع | Q9 Technologies", en: "Portfolio | Q9 Technologies" },
    request: { ar: "اطلب تصميم نظامك الخاص | Q9 Technologies", en: "Request Your Custom System | Q9 Technologies" },
    about: { ar: "من نحن | Q9 Technologies", en: "About Us | Q9 Technologies" },
    contact: { ar: "تواصل معنا | Q9 Technologies", en: "Contact | Q9 Technologies" },
  };

  let currentLang = localStorage.getItem("q9_lang") || "ar";
  let currentTheme = localStorage.getItem("q9_theme") || "dark";
  let formToken = "";
  let projectsCache = [];
  let siteConfig = {};

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function applyTheme(theme) {
    currentTheme = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", currentTheme);
    localStorage.setItem("q9_theme", currentTheme);
    const btn = document.getElementById("themeToggle");
    if (btn) {
      btn.setAttribute("aria-label", currentTheme === "dark" ? "Light mode" : "Dark mode");
      btn.innerHTML = currentTheme === "dark"
        ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>'
        : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    }
  }

  function applyLang(lang) {
    currentLang = lang === "en" ? "en" : "ar";
    const dict = window.Q9_I18N[currentLang];
    document.documentElement.setAttribute("lang", dict.lang);
    document.documentElement.setAttribute("dir", dict.dir);
    localStorage.setItem("q9_lang", currentLang);

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (dict[key] !== undefined) el.textContent = dict[key];
    });

    const langBtn = document.getElementById("langToggle");
    if (langBtn) langBtn.textContent = dict.lang_btn;

    renderProjects();
    renderContactChannels();
    updatePageTitle(getRouteFromPath(location.pathname).page);
  }

  function getRouteFromPath(pathname) {
    const clean = (pathname || "/").replace(/\/+$/, "") || "/";
    if (clean === "/") return { page: "home", slug: null };
    if (clean === "/services") return { page: "services", slug: null };
    if (clean === "/portfolio") return { page: "portfolio", slug: null };
    if (clean.startsWith("/portfolio/")) return { page: "portfolio", slug: clean.slice("/portfolio/".length) };
    if (clean === "/request") return { page: "request", slug: null };
    if (clean === "/about") return { page: "about", slug: null };
    if (clean === "/contact") return { page: "contact", slug: null };
    return { page: "home", slug: null };
  }

  function updatePageTitle(page) {
    const entry = PAGE_TITLES[page] || PAGE_TITLES.home;
    document.title = entry[currentLang] || entry.ar;
  }

  function navigate(path, push = true) {
    if (push) history.pushState({}, "", path);
    const { page, slug } = getRouteFromPath(path);

    document.querySelectorAll(".page-view").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `page-${page}`);
    });
    document.querySelectorAll(".nav-link").forEach((a) => {
      const target = a.getAttribute("data-route");
      a.classList.toggle("active", target === page);
    });

    const navMenu = document.getElementById("navLinks");
    if (navMenu) navMenu.classList.remove("open");

    updatePageTitle(page);
    window.scrollTo({ top: 0, behavior: "smooth" });

    if (page === "portfolio" && slug) {
      openProjectModal(slug, false);
    }
  }

  function renderProjectCard(proj) {
    const dict = window.Q9_I18N[currentLang];
    const features = (proj.features && proj.features[currentLang]) || [];
    const previewFeatures = features.slice(0, 4);
    return `
      <article class="project-card">
        <div class="project-media">
          <img src="${esc(proj.image)}" alt="${esc(proj.name)}" loading="lazy" width="1200" height="675" />
        </div>
        <div class="project-body">
          <span class="project-tag">${esc((proj.category && proj.category[currentLang]) || "")}</span>
          <h3 class="project-name">${esc(proj.name)}</h3>
          <p class="card-text">${esc((proj.summary && proj.summary[currentLang]) || "")}</p>
          <ul class="feature-list">
            ${previewFeatures.map((f) => `<li>${esc(f)}</li>`).join("")}
          </ul>
          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            <button type="button" class="btn btn-primary btn-sm" data-open-project="${esc(proj.slug)}">${esc(dict.btn_view_details)}</button>
            <button type="button" class="btn btn-secondary btn-sm" data-share-project="${esc(proj.slug)}">${esc(dict.btn_share_link)}</button>
          </div>
        </div>
      </article>
    `;
  }

  function renderProjects() {
    const html = projectsCache.map(renderProjectCard).join("");
    const homeBox = document.getElementById("homeProjectsGrid");
    const portBox = document.getElementById("portfolioProjectsGrid");
    if (homeBox) homeBox.innerHTML = html;
    if (portBox) portBox.innerHTML = html;

    document.querySelectorAll("[data-open-project]").forEach((btn) => {
      btn.addEventListener("click", () => openProjectModal(btn.getAttribute("data-open-project"), true));
    });
    document.querySelectorAll("[data-share-project]").forEach((btn) => {
      btn.addEventListener("click", () => copyProjectLink(btn.getAttribute("data-share-project"), btn));
    });
  }

  function openProjectModal(slug, updateUrl = true) {
    const proj = projectsCache.find((p) => p.slug === slug);
    if (!proj) return;
    const dict = window.Q9_I18N[currentLang];
    const features = (proj.features && proj.features[currentLang]) || [];
    const body = document.getElementById("projectModalBody");
    body.innerHTML = `
      <div style="margin:-32px -32px 24px -32px;overflow:hidden;border-radius:22px 22px 0 0;background:#0D131D;">
        <img src="${esc(proj.image)}" alt="${esc(proj.name)}" style="width:100%;max-height:360px;object-fit:cover;" />
      </div>
      <span class="project-tag">${esc((proj.category && proj.category[currentLang]) || "")}</span>
      <h2 style="font-size:2rem;font-weight:800;margin-bottom:10px;">${esc(proj.name)}</h2>
      <p class="card-text" style="font-size:1rem;margin-bottom:22px;">${esc((proj.description && proj.description[currentLang]) || "")}</p>
      <h3 style="font-size:1.05rem;font-weight:700;margin-bottom:8px;">${esc(dict.modal_features)}</h3>
      <ul class="feature-list" style="margin-top:8px;">
        ${features.map((f) => `<li>${esc(f)}</li>`).join("")}
      </ul>
      <div style="padding:14px 18px;border-radius:12px;background:var(--blue-soft);color:var(--text-muted);font-size:0.9rem;margin-bottom:24px;">
        <strong style="color:var(--blue);">${esc(dict.modal_tech)}:</strong>
        ${esc((proj.tech_note && proj.tech_note[currentLang]) || "")}
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:12px;">
        <button type="button" class="btn btn-primary btn-sm" id="modalReqSimilar">${esc(dict.modal_request_similar)}</button>
        <button type="button" class="btn btn-secondary btn-sm" id="modalShareBtn">${esc(dict.btn_share_link)}</button>
      </div>
    `;
    document.getElementById("projectModal").classList.add("open");
    if (updateUrl) history.pushState({}, "", `/portfolio/${slug}`);

    document.getElementById("modalReqSimilar").addEventListener("click", () => {
      closeProjectModal(false);
      navigate("/request");
      const sysInput = document.getElementById("reqSystemType");
      if (sysInput) sysInput.value = proj.name;
    });
    document.getElementById("modalShareBtn").addEventListener("click", (e) => copyProjectLink(slug, e.currentTarget));
  }

  function closeProjectModal(restoreUrl = true) {
    document.getElementById("projectModal").classList.remove("open");
    if (restoreUrl && location.pathname.startsWith("/portfolio/")) {
      history.pushState({}, "", "/portfolio");
    }
  }

  function copyProjectLink(slug, btnEl) {
    const url = `${location.origin}/portfolio/${slug}`;
    const dict = window.Q9_I18N[currentLang];
    navigator.clipboard?.writeText(url).then(() => {
      const orig = btnEl.textContent;
      btnEl.textContent = dict.copied_msg;
      setTimeout(() => { btnEl.textContent = orig; }, 2000);
    }).catch(() => {});
  }

  function renderContactChannels() {
    const box = document.getElementById("contactChannelsBox");
    if (!box) return;
    const dict = window.Q9_I18N[currentLang];
    const items = [];
    if (siteConfig.email) {
      items.push(`<div class="card" style="padding:18px;"><strong>Email</strong><div style="margin-top:4px;"><a href="mailto:${esc(siteConfig.email)}" style="color:var(--blue);">${esc(siteConfig.email)}</a></div></div>`);
    }
    if (siteConfig.whatsapp) {
      const wa = siteConfig.whatsapp.replace(/[^\d]/g, "");
      items.push(`<div class="card" style="padding:18px;"><strong>WhatsApp</strong><div style="margin-top:4px;"><a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener noreferrer" style="color:var(--blue);direction:ltr;display:inline-block;">${esc(siteConfig.whatsapp)}</a></div></div>`);
    }
    const socials = siteConfig.socials || {};
    Object.entries(socials).forEach(([name, url]) => {
      if (url && /^https?:\/\//i.test(url)) {
        items.push(`<a class="btn btn-secondary btn-sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name.toUpperCase())}</a>`);
      }
    });
    if (items.length === 0) {
      box.innerHTML = `<p class="card-text">${esc(dict.contact_not_configured)}</p>`;
    } else {
      box.innerHTML = `<div style="display:grid;gap:12px;">${items.join("")}</div>`;
    }
  }

  async function refreshFormToken() {
    try {
      const res = await fetch("/api/challenge", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        formToken = data.token || "";
      }
    } catch (_) {
      formToken = "";
    }
  }

  async function loadInitialData() {
    try {
      const [projRes, cfgRes] = await Promise.all([
        fetch("/api/projects"),
        fetch("/api/config"),
      ]);
      if (projRes.ok) {
        const p = await projRes.json();
        projectsCache = p.projects || [];
      }
      if (cfgRes.ok) {
        siteConfig = await cfgRes.json();
      }
    } catch (_) {}
    renderProjects();
    renderContactChannels();
    await refreshFormToken();
  }

  function showAlert(elId, type, htmlContent) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.className = `alert show alert-${type}`;
    el.innerHTML = htmlContent;
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function bindRequestForm() {
    const form = document.getElementById("requestForm");
    if (!form) return;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      const platforms = Array.from(form.querySelectorAll('input[name="platform"]:checked')).map((c) => c.value);
      if (platforms.length === 0) {
        showAlert("requestAlert", "error", currentLang === "ar"
          ? "يرجى اختيار منصة واحدة على الأقل."
          : "Please select at least one target platform.");
        return;
      }

      const fd = new FormData(form);
      fd.set("platforms", JSON.stringify(platforms));
      fd.set("form_token", formToken);

      btn.disabled = true;
      const origLabel = btn.textContent;
      btn.textContent = currentLang === "ar" ? "جاري الإرسال..." : "Submitting...";

      try {
        const res = await fetch("/api/requests", { method: "POST", body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !data.reference_code) {
          throw new Error(data.detail || (currentLang === "ar" ? "تعذر حفظ الطلب. يرجى التحقق من البيانات والمحاولة مجدداً." : "Could not save request. Please verify your details and try again."));
        }
        const msg = currentLang === "ar"
          ? `<strong>تم استلام وحفظ طلبك بنجاح.</strong><br/>احتفظ بالرقم المرجعي التالي لمتابعة حالة الطلب:<div class="ref-box">${esc(data.reference_code)}</div>`
          : `<strong>Your request has been received and saved.</strong><br/>Keep this reference code for follow-up:<div class="ref-box">${esc(data.reference_code)}</div>`;
        showAlert("requestAlert", "success", msg);
        form.reset();
        await refreshFormToken();
      } catch (err) {
        showAlert("requestAlert", "error", esc(err.message));
      } finally {
        btn.disabled = false;
        btn.textContent = origLabel;
      }
    });
  }

  function bindContactForm() {
    const form = document.getElementById("contactForm");
    if (!form) return;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      const payload = {
        sender_name: form.sender_name.value.trim(),
        email: form.email.value.trim(),
        phone: form.phone.value.trim(),
        subject: form.subject.value.trim(),
        message: form.message.value.trim(),
        website_url: form.website_url.value,
        form_token: formToken,
      };
      btn.disabled = true;
      try {
        const res = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.detail || (currentLang === "ar" ? "تعذر إرسال الرسالة." : "Failed to send message."));
        }
        const msg = currentLang === "ar"
          ? `<strong>تم حفظ رسالتك بنجاح.</strong> رقم المرجع: <span class="ref-box">${esc(data.reference_code)}</span>`
          : `<strong>Message saved successfully.</strong> Reference: <span class="ref-box">${esc(data.reference_code)}</span>`;
        showAlert("contactAlert", "success", msg);
        form.reset();
        await refreshFormToken();
      } catch (err) {
        showAlert("contactAlert", "error", esc(err.message));
      } finally {
        btn.disabled = false;
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    applyTheme(currentTheme);
    applyLang(currentLang);

    document.getElementById("themeToggle")?.addEventListener("click", () => {
      applyTheme(currentTheme === "dark" ? "light" : "dark");
    });
    document.getElementById("langToggle")?.addEventListener("click", () => {
      applyLang(currentLang === "ar" ? "en" : "ar");
    });
    document.getElementById("menuToggle")?.addEventListener("click", () => {
      document.getElementById("navLinks")?.classList.toggle("open");
    });
    document.getElementById("modalCloseBtn")?.addEventListener("click", () => closeProjectModal(true));
    document.getElementById("projectModal")?.addEventListener("click", (e) => {
      if (e.target.id === "projectModal") closeProjectModal(true);
    });

    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        navigate(el.getAttribute("data-nav"));
      });
    });

    window.addEventListener("popstate", () => navigate(location.pathname, false));

    bindRequestForm();
    bindContactForm();
    navigate(location.pathname, false);
    loadInitialData();
  });
})();
