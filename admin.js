(() => {
  const STATUS_LABELS = {
    new: "جديد",
    in_review: "قيد المراجعة",
    contacted: "تم التواصل",
    in_progress: "قيد التنفيذ",
    completed: "مكتمل",
    rejected: "مرفوض",
  };

  const $ = (id) => document.getElementById(id);

  function showAlert(el, msg, isError = false) {
    el.textContent = msg;
    el.className = `alert show ${isError ? "alert-error" : "alert-success"}`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, { credentials: "same-origin", ...opts });
    let data = {};
    try {
      data = await res.json();
    } catch (_) {}
    if (!res.ok) {
      const err = new Error(data.detail || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function setLoggedIn(username) {
    $("loginView").style.display = "none";
    $("dashboardView").style.display = "block";
    $("logoutBtn").style.display = "inline-flex";
    $("adminUserLabel").style.display = "inline";
    $("adminUserLabel").textContent = `مرحباً، ${username}`;
    loadAll();
  }

  function setLoggedOut() {
    $("loginView").style.display = "flex";
    $("dashboardView").style.display = "none";
    $("logoutBtn").style.display = "none";
    $("adminUserLabel").style.display = "none";
  }

  async function checkSession() {
    try {
      const me = await api("/api/admin/me");
      if (me.authenticated) setLoggedIn(me.username);
    } catch (_) {
      setLoggedOut();
    }
  }

  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const alertEl = $("loginAlert");
    const btn = $("loginSubmitBtn");
    alertEl.className = "alert";
    btn.disabled = true;
    try {
      const res = await api("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: $("loginUsername").value.trim(),
          password: $("loginPassword").value,
        }),
      });
      $("loginPassword").value = "";
      setLoggedIn(res.username);
    } catch (err) {
      showAlert(alertEl, err.message || "فشل تسجيل الدخول.", true);
    } finally {
      btn.disabled = false;
    }
  });

  $("logoutBtn").addEventListener("click", async () => {
    await api("/api/admin/logout", { method: "POST" }).catch(() => {});
    setLoggedOut();
  });

  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-tab");
      document.querySelectorAll("[data-tab]").forEach((b) => {
        b.className = b === btn ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm";
      });
      ["requests", "messages", "projects", "settings"].forEach((tab) => {
        $(`tab-${tab}`).style.display = tab === target ? "block" : "none";
      });
    });
  });

  async function loadStats() {
    const s = await api("/api/admin/stats");
    const items = [
      ["الإجمالي", s.total || 0],
      ["جديد", s.new || 0],
      ["قيد المراجعة", s.in_review || 0],
      ["قيد التنفيذ", s.in_progress || 0],
      ["مكتمل", s.completed || 0],
      ["رسائل التواصل", s.contact_messages || 0],
    ];
    $("statsGrid").innerHTML = items
      .map(
        ([lbl, val]) =>
          `<div class="stat-card"><div class="stat-val">${val}</div><div class="stat-lbl">${lbl}</div></div>`
      )
      .join("");
  }

  async function loadRequests() {
    const q = encodeURIComponent($("reqSearchInput").value.trim());
    const st = encodeURIComponent($("reqStatusFilter").value);
    const data = await api(`/api/admin/requests?status=${st}&q=${q}`);
    const body = $("requestsTableBody");
    if (!data.requests.length) {
      body.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);">لا توجد طلبات</td></tr>`;
      return;
    }
    body.innerHTML = data.requests
      .map(
        (r) => `
      <tr>
        <td><code>${escapeHtml(r.reference_code)}</code></td>
        <td>${escapeHtml(r.client_name)}</td>
        <td>${escapeHtml(r.system_type)}</td>
        <td dir="ltr">${escapeHtml(r.email)}<br>${escapeHtml(r.phone)}</td>
        <td><span class="status-badge st-${escapeHtml(r.status)}">${STATUS_LABELS[r.status] || r.status}</span></td>
        <td>${escapeHtml((r.created_at || "").slice(0, 10))}</td>
        <td><button type="button" class="btn btn-secondary btn-sm" data-open-req="${r.id}">عرض</button></td>
      </tr>`
      )
      .join("");
    body.querySelectorAll("[data-open-req]").forEach((btn) => {
      btn.addEventListener("click", () => openRequest(btn.getAttribute("data-open-req")));
    });
  }

  async function openRequest(id) {
    const r = await api(`/api/admin/requests/${id}`);
    const statusOptions = Object.entries(STATUS_LABELS)
      .map(([k, v]) => `<option value="${k}" ${r.status === k ? "selected" : ""}>${v}</option>`)
      .join("");
    const attachHtml = r.has_attachment
      ? `<a class="btn btn-secondary btn-sm" href="/api/admin/requests/${r.id}/attachment">تحميل المرفق: ${escapeHtml(r.attachment_original_name)}</a>`
      : `<span style="color:var(--text-muted);">لا يوجد مرفق</span>`;
    $("reqModalBody").innerHTML = `
      <h2 class="card-title" style="margin-bottom:12px;">${escapeHtml(r.reference_code)} — ${escapeHtml(r.client_name)}</h2>
      <p style="color:var(--text-muted);margin-bottom:16px;">${escapeHtml(r.description)}</p>
      <div style="display:grid;gap:8px;margin-bottom:18px;font-size:0.9rem;">
        <div><strong>النشاط:</strong> ${escapeHtml(r.activity_type)}</div>
        <div><strong>نوع النظام:</strong> ${escapeHtml(r.system_type)}</div>
        <div><strong>المنصات:</strong> ${escapeHtml((r.platforms || []).join(", "))}</div>
        <div><strong>المرفق:</strong> ${attachHtml}</div>
      </div>
      <div style="display:grid;gap:12px;">
        <div class="field">
          <label>الحالة</label>
          <select id="modalStatus" class="select">${statusOptions}</select>
        </div>
        <div class="field">
          <label>ملاحظات داخلية</label>
          <textarea id="modalNotes" class="textarea">${escapeHtml(r.internal_notes || "")}</textarea>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="modalSaveBtn">حفظ التعديلات</button>
        <div id="modalAlert" class="alert"></div>
      </div>
    `;
    $("reqModal").classList.add("open");
    $("modalSaveBtn").addEventListener("click", async () => {
      try {
        await api(`/api/admin/requests/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: $("modalStatus").value,
            internal_notes: $("modalNotes").value,
          }),
        });
        showAlert($("modalAlert"), "تم الحفظ بنجاح.");
        loadStats();
        loadRequests();
      } catch (err) {
        showAlert($("modalAlert"), err.message, true);
      }
    });
  }

  $("reqModalClose").addEventListener("click", () => $("reqModal").classList.remove("open"));
  $("reqModal").addEventListener("click", (e) => {
    if (e.target === $("reqModal")) $("reqModal").classList.remove("open");
  });

  async function loadMessages() {
    const data = await api("/api/admin/messages");
    const body = $("messagesTableBody");
    if (!data.messages.length) {
      body.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">لا توجد رسائل</td></tr>`;
      return;
    }
    body.innerHTML = data.messages
      .map(
        (m) => `
      <tr>
        <td><code>${escapeHtml(m.reference_code)}</code></td>
        <td>${escapeHtml(m.sender_name)}</td>
        <td dir="ltr">${escapeHtml(m.email)}</td>
        <td>${escapeHtml(m.subject)}</td>
        <td style="white-space:normal;max-width:320px;">${escapeHtml(m.message)}</td>
        <td>${escapeHtml((m.created_at || "").slice(0, 10))}</td>
      </tr>`
      )
      .join("");
  }

  async function loadProjects() {
    const data = await api("/api/admin/projects");
    const body = $("projectsTableBody");
    if (!data.projects.length) {
      body.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">لا توجد مشاريع</td></tr>`;
      return;
    }
    body.innerHTML = data.projects
      .map(
        (p) => `
      <tr>
        <td><code>${escapeHtml(p.slug)}</code></td>
        <td>${escapeHtml(p.title_ar)}</td>
        <td>${p.published ? "منشور" : "مخفي"}</td>
        <td><button type="button" class="btn btn-secondary btn-sm" data-del-proj="${escapeHtml(p.slug)}">حذف</button></td>
      </tr>`
      )
      .join("");
    body.querySelectorAll("[data-del-proj]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const slug = btn.getAttribute("data-del-proj");
        if (!confirm(`حذف المشروع ${slug}؟`)) return;
        await api(`/api/admin/projects/${encodeURIComponent(slug)}`, { method: "DELETE" });
        loadProjects();
      });
    });
  }

  async function loadSettings() {
    const s = await api("/api/admin/settings");
    $("settingEmail").value = s.contact_email || "";
    $("settingWhatsapp").value = s.whatsapp || "";
  }

  $("settingsForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contact_email: $("settingEmail").value.trim(),
          whatsapp: $("settingWhatsapp").value.trim(),
        }),
      });
      showAlert($("settingsAlert"), "تم حفظ الإعدادات.");
    } catch (err) {
      showAlert($("settingsAlert"), err.message, true);
    }
  });

  $("reqRefreshBtn").addEventListener("click", loadRequests);
  $("reqStatusFilter").addEventListener("change", loadRequests);
  $("reqSearchInput").addEventListener("input", () => {
    clearTimeout(window.__reqTimer);
    window.__reqTimer = setTimeout(loadRequests, 300);
  });

  function loadAll() {
    Promise.all([loadStats(), loadRequests(), loadMessages(), loadProjects(), loadSettings()]).catch(
      (err) => {
        if (err.status === 401) setLoggedOut();
      }
    );
  }

  checkSession();
})();
