(function () {
  const FALLBACK_EMAIL = "support@q9.example";
  const DEFAULT_SUBJECT = "مشكلة في طلب نظام - Q9";

  function getContactEmail(config) {
    if (config && typeof config.contact_email === "string" && config.contact_email.trim()) {
      return config.contact_email.trim();
    }
    return FALLBACK_EMAIL;
  }

  function buildFallbackBox(email, subject) {
    const existing = document.getElementById("q9-order-fallback");
    if (existing) existing.remove();

    const safeSubject = encodeURIComponent(subject || DEFAULT_SUBJECT);
    const box = document.createElement("div");
    box.id = "q9-order-fallback";
    box.setAttribute("dir", "rtl");
    box.style.cssText =
      "position:relative;z-index:20;max-width:460px;margin:24px auto;padding:22px;border-radius:14px;background:#111827;color:#f9fafb;border:1px solid #374151;text-align:center;font-family:inherit;box-shadow:0 12px 32px rgba(0,0,0,.45);";

    box.innerHTML = `
      <p style="margin:0 0 8px;font-size:17px;font-weight:700;color:#ffffff;">تعذر فتح نافذة طلب النظام</p>
      <p style="margin:0 0 14px;font-size:14px;color:#d1d5db;">يمكنك التواصل معنا مباشرة عبر البريد الإلكتروني:</p>
      <a href="mailto:${email}?subject=${safeSubject}"
         style="display:inline-block;margin-bottom:14px;padding:8px 12px;border-radius:8px;background:#0f172a;color:#38bdf8;text-decoration:underline;font-weight:600;word-break:break-all;">
        ${email}
      </a>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
        <button type="button" id="q9-copy-email-btn"
          style="padding:9px 16px;border-radius:8px;border:0;background:#2563eb;color:#fff;font-weight:600;cursor:pointer;">
          نسخ البريد
        </button>
        <button type="button" id="q9-close-fallback-btn"
          style="padding:9px 16px;border-radius:8px;border:1px solid #4b5563;background:transparent;color:#e5e7eb;cursor:pointer;">
          إغلاق
        </button>
      </div>
    `;

    const copyBtn = box.querySelector("#q9-copy-email-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        const text = email;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(() => {
            copyBtn.textContent = "تم النسخ";
          }).catch(() => {});
        }
      });
    }

    const closeBtn = box.querySelector("#q9-close-fallback-btn");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        const modal = findOrderModal();
        if (modal) {
          modal.style.display = "none";
          modal.classList.remove("open", "active", "show");
        }
        box.remove();
      });
    }

    return box;
  }

  function findOrderModal() {
    return document.querySelector(
      "#order-modal, .order-modal, [data-order-modal], #request-system-modal, .request-system-modal"
    );
  }

  function ensureModalVisible(config) {
    const email = getContactEmail(config);
    const subject = (config && config.support_subject) || DEFAULT_SUBJECT;
    const modal = findOrderModal();

    if (!modal) {
      document.body.appendChild(buildFallbackBox(email, subject));
      return;
    }

    modal.style.display = "flex";
    modal.style.opacity = "1";
    modal.style.visibility = "visible";
    modal.style.pointerEvents = "auto";
    modal.style.backgroundColor = modal.style.backgroundColor || "rgba(0, 0, 0, 0.78)";

    const formOrField = modal.querySelector("form, input, textarea, select");
    const rect = formOrField ? formOrField.getBoundingClientRect() : null;
    if (!rect || rect.height < 24) {
      modal.appendChild(buildFallbackBox(email, subject));
    }
  }

  function loadConfigAndShow() {
    fetch("/site_config.json", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null)
      .then((cfg) => ensureModalVisible(cfg));
  }

  document.addEventListener("click", (event) => {
    const target = event.target.closest(
      "[data-open-order], #order-system-btn, .order-system-btn, #order-btn, .order-btn, button, a"
    );
    if (!target) return;

    const text = (target.textContent || "").trim();
    const isOrderTrigger =
      target.hasAttribute("data-open-order") ||
      text.includes("اطلب نظام") ||
      text.includes("طلب نظام");

    if (!isOrderTrigger) return;

    setTimeout(loadConfigAndShow, 140);
  });

  window.addEventListener("error", () => {
    if (document.getElementById("q9-order-fallback")) return;
    const modal = findOrderModal();
    if (modal && getComputedStyle(modal).display !== "none") {
      loadConfigAndShow();
    }
  });
})();
