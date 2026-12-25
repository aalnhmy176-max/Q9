(function () {
  "use strict";

  const STATUS_LABELS = {
    new: "جديد",
    in_review: "قيد المراجعة",
    contacted: "تم التواصل",
    in_progress: "قيد التنفيذ",
    completed: "مكتمل",
    rejected: "مرفوض",
  };

  let allRequests = [];
  let activeRequestId = null;

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDate(iso) {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" });
    } catch (_) {
      return iso;
    }
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, { credentials: "same-origin", ...opts });
    if (res.status === 401) {
      showLogin();
      throw new Error("Unauthorized");
    }
    return res;
  }

  function showLogin() {
    document.getElementById("loginView").style.display = "block";
    document.getElementById("dashboardView").style.display = "none";
  }

  function showDashboard(username) {
    document.getElementById("loginView").style.display = "none";
    document.getElementById("dashboardView").style.display = "block";
    document.getElementById("adminUserBadge").textContent = username || "admin";
    loadAll();
  }

  async function loadAll() {
    try {
      const [statsRes, reqRes, msgRes] = await Promise.all([
        api("/api/admin/stats"),
        api(buildRequestsUrl()),
        api("/api/admin/messages"),
      ]);
      const stats = await statsRes.json();
      const reqData = await reqRes.json();
      const msgData = await msgRes.json();

      renderStats(stats);
      allRequests = reqData.requests || [];
      renderRequestsTable(allRequests);
      renderMessagesTable(msgData.messages || []);
      await loadExtras();
    } catch (_) {}
  }

  function buildRequestsUrl() {
    const status = document.getElementById("filterStatus").value;
    const q = document.getElementById("searchInput").value.trim();
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (q) params.set("q", q);
    const qs = params.toString();
    return `/api/admin/requests${qs ? "?" + qs : ""}`;
  }

  function renderStats(s) {
    const box = document.getElementById("statsGrid");
    box.innerHTML = `
      <div class="stat-card"><div class="stat-val">${esc(s.total || 0)}</div><div class="stat-lbl">إجمالي الطلبات</div></div>
      <div class="stat-card"><div class="stat-val">${esc(s.new || 0)}</div><div class="stat-lbl">جديد</div></div>
      <div class="stat-card"><div class="stat-val">${esc(s.in_review || 0)}</div><div class="stat-lbl">قيد المراجعة</div></div>
      <div class="stat-card"><div class="stat-val">${esc(s.in_progress || 0)}</div><div class="stat-lbl">قيد التنفيذ</div></div>
      <div class="stat-card"><div class="stat-val">${esc(s.completed || 0)}</div><div class="stat-lbl">مكتمل</div></div>
      <div class="stat-card"><div class="stat-val">${esc(s.contact_messages || 0)}</div><div class="stat-lbl">رسائل التواصل</div></div>
    `;
  }

  function renderRequestsTable(rows) {
    const tbody = document.getElementById("requestsBody");
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:32px;">لا توجد طلبات مطابقة حالياً.</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map((r) => `
      <tr>
        <td><code style="color:var(--blue);font-weight:700;">${esc(r.reference_code)}</code></td>
        <td><strong>${esc(r.client_name)}</strong><div style="font-size:0.78rem;color:var(--text-muted);">${esc(r.company_name || "—")}</div></td>
        <td>${esc(r.system_type)}</td>
        <td>${esc((r.platforms || []).join(", "))}</td>
        <td><span class="status-badge st-${esc(r.status)}">${esc(STATUS_LABELS[r.status] || r.status)}</span></td>
        <td style="font-size:0.82rem;color:var(--text-muted);">${esc(formatDate(r.created_at))}</td>
        <td><button type="button" class="btn btn-secondary btn-sm" data-view-req="${esc(r.id)}">التفاصيل</button></td>
      </tr>
    `).join("");

    tbody.querySelectorAll("[data-view-req]").forEach((btn) => {
      btn.addEventListener("click", () => openRequestDetail(Number(btn.getAttribute("data-view-req"))));
    });
  }

  function renderMessagesTable(rows) {
    const tbody = document.getElementById("messagesBody");
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:32px;">لا توجد رسائل تواصل حالياً.</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map((m) => `
      <tr>
        <td><code style="color:var(--blue);font-weight:700;">${esc(m.reference_code)}</code></td>
        <td><strong>${esc(m.sender_name)}</strong><div style="font-size:0.78rem;color:var(--text-muted);">${esc(m.email)} ${esc(m.phone)}</div></td>
        <td>${esc(m.subject || "—")}</td>
        <td style="white-space:normal;min-width:260px;color:var(--text-muted);">${esc(m.message)}</td>
        <td style="font-size:0.82rem;color:var(--text-muted);">${esc(formatDate(m.created_at))}</td>
      </tr>
    `).join("");
  }

  async function openRequestDetail(id) {
    const res = await api(`/api/admin/requests/${id}`);
    if (!res.ok) return;
    const r = await res.json();
    activeRequestId = r.id;

    const attachHtml = r.has_attachment
      ? `<a class="btn btn-secondary btn-sm" href="/api/admin/requests/${esc(r.id)}/attachment" target="_blank" rel="noopener">تحميل المرفق: ${esc(r.attachment_original_name)}</a>`
      : `<span style="color:var(--text-muted);font-size:0.88rem;">لا يوجد مرفق</span>`;

    document.getElementById("detailBody").innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:20px;">
        <div>
          <code style="color:var(--blue);font-weight:700;font-size:1.05rem;">${esc(r.reference_code)}</code>
          <h2 style="margin-top:4px;">${esc(r.client_name)}</h2>
          <div style="color:var(--text-muted);font-size:0.9rem;">${esc(r.company_name || "بدون اسم شركة")}</div>
        </div>
        <span class="status-badge st-${esc(r.status)}">${esc(STATUS_LABELS[r.status] || r.status)}</span>
      </div>
      <div class="grid-2" style="gap:12px;margin-bottom:18px;font-size:0.9rem;">
        <div class="card" style="padding:14px;"><strong>البريد الإلكتروني:</strong><br/>${esc(r.email)}</div>
        <div class="card" style="padding:14px;"><strong>الهاتف / واتساب:</strong><br/><span dir="ltr">${esc(r.phone)}</span></div>
        <div class="card" style="padding:14px;"><strong>نوع النشاط:</strong><br/>${esc(r.activity_type)}</div>
        <div class="card" style="padding:14px;"><strong>نوع النظام:</strong><br/>${esc(r.system_type)}</div>
        <div class="card" style="padding:14px;"><strong>المنصات:</strong><br/>${esc((r.platforms || []).join(" / "))}</div>
        <div class="card" style="padding:14px;"><strong>الميزانية / الموعد:</strong><br/>${esc(r.budget)} — ${esc(r.expected_timeline || "غير محدد")}</div>
      </div>
      <div class="card" style="padding:16px;margin-bottom:16px;">
        <strong>وصف فكرة المشروع والاحتياجات:</strong>
        <p style="margin-top:8px;white-space:pre-wrap;color:var(--text-muted);">${esc(r.description)}</p>
      </div>
      <div style="margin-bottom:20px;">${attachHtml}</div>
      <hr style="border:none;border-top:1px solid var(--border);margin:20px 0;"/>
      <div class="field" style="margin-bottom:14px;">
        <label for="editStatus">تغيير حالة الطلب</label>
        <select id="editStatus" class="select">
          ${Object.entries(STATUS_LABELS).map(([k, lbl]) => `<option value="${k}" ${r.status === k ? "selected" : ""}>${lbl}</option>`).join("")}
        </select>
      </div>
      <div class="field" style="margin-bottom:16px;">
        <label for="editNotes">ملاحظات داخلية (لا تظهر للعميل)</label>
        <textarea id="editNotes" class="textarea" rows="4">${esc(r.internal_notes || "")}</textarea>
      </div>
      <button type="button" class="btn btn-primary btn-sm" id="saveDetailBtn">حفظ التغييرات</button>
      <div id="detailAlert" class="alert"></div>
    `;
    document.getElementById("detailModal").classList.add("open");

    document.getElementById("saveDetailBtn").addEventListener("click", async () => {
      const status = document.getElementById("editStatus").value;
      const internal_notes = document.getElementById("editNotes").value;
      const patchRes = await api(`/api/admin/requests/${activeRequestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, internal_notes }),
      });
      const alertEl = document.getElementById("detailAlert");
      if (patchRes.ok) {
        alertEl.className = "alert show alert-success";
        alertEl.textContent = "تم حفظ الحالة والملاحظات بنجاح.";
        await loadAll();
      } else {
        alertEl.className = "alert show alert-error";
        alertEl.textContent = "تعذر حفظ التغييرات.";
      }
    });
  }

  function exportCsv() {
    if (!allRequests.length) return;
    const headers = ["reference_code", "client_name", "company_name", "email", "phone", "activity_type", "system_type", "platforms", "budget", "status", "created_at"];
    const lines = [headers.join(",")];
    allRequests.forEach((r) => {
      const vals = headers.map((h) => {
        const v = h === "platforms" ? (r.platforms || []).join("|") : (r[h] ?? "");
        return `"${String(v).replace(/"/g, '""')}"`;
      });
      lines.push(vals.join(","));
    });
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `q9-requests-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  let projects = [];

  function notify(id, ok, msg) {
    const el = document.getElementById(id);
    el.className = `alert show alert-${ok ? "success" : "error"}`;
    el.textContent = msg;
  }

  async function loadExtras() {
    const [p, st] = await Promise.all([api("/api/admin/projects"), api("/api/admin/settings")]);
    projects = (await p.json()).projects || [];
    const cfg = await st.json();
    const f = document.getElementById("settingsForm");
    f.elements.contact_email.value = cfg.contact_email || "";
    f.elements.whatsapp.value = cfg.whatsapp || "";
    const list = document.getElementById("projectList");
    list.innerHTML = projects.map((x, i) => `
      <div class="card" style="padding:14px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <strong>${esc(x.title_ar)}${x.published ? "" : " (مخفي)"}</strong>
        <span><button type="button" class="btn btn-secondary btn-sm" data-edit="${i}">تعديل / رفع ملف</button>
        <button type="button" class="btn btn-secondary btn-sm" data-del="${i}">حذف</button></span>
      </div>`).join("");
  }

  function initExtras() {
    const tabs = ["Requests", "Messages", "Projects", "Settings"];
    tabs.forEach((name) => {
      document.getElementById(`tab${name}`).addEventListener("click", () => {
        tabs.forEach((n) => {
          document.getElementById(`${n.toLowerCase()}Panel`).style.display = n === name ? "block" : "none";
          document.getElementById(`tab${n}`).className = `btn btn-${n === name ? "primary" : "secondary"} btn-sm`;
        });
      });
    });

    const form = document.getElementById("projectForm");
    form.addEventListener("reset", () => { form.elements.slug.value = ""; });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      notify("projectAlert", true, "جارٍ الرفع...");
      try {
        const res = await api("/api/admin/projects", { method: "POST", body: new FormData(form) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          notify("projectAlert", false, typeof data.detail === "string" ? data.detail : "تعذر الحفظ، تحقق من الحقول.");
          return;
        }
        form.reset();
        notify("projectAlert", true, "تم الحفظ.");
        await loadExtras();
      } catch (_) {
        notify("projectAlert", false, "تعذر الرفع.");
      }
    });

    document.getElementById("projectList").addEventListener("click", async (e) => {
      const { edit, del } = e.target.dataset;
      if (edit !== undefined) {
        const x = projects[edit];
        form.reset();
        form.elements.slug.value = x.slug;
        form.elements.title.value = x.title_ar || "";
        form.elements.summary.value = x.summary_ar || "";
        form.elements.description.value = x.description_ar || "";
        form.elements.features.value = (x.features || []).join("\n");
        form.elements.link.value = x.link || "";
        form.elements.published.checked = x.published;
        form.scrollIntoView();
      } else if (del !== undefined && confirm("حذف المشروع نهائياً؟")) {
        await api(`/api/admin/projects/${projects[del].slug}`, { method: "DELETE" });
        await loadExtras();
      }
    });

    document.getElementById("settingsForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const res = await api("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
      });
      notify("settingsAlert", res.ok, res.ok ? "تم تحديث بيانات التواصل." : "تعذر الحفظ، تحقق من البريد.");
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = document.getElementById("loginUser").value.trim();
      const password = document.getElementById("loginPass").value;
      const err = document.getElementById("loginError");
      err.classList.remove("show");
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.authenticated) {
        err.textContent = data.detail || "بيانات الدخول غير صحيحة.";
        err.classList.add("show");
        return;
      }
      document.getElementById("loginPass").value = "";
      showDashboard(data.username);
    });

    document.getElementById("logoutBtn").addEventListener("click", async () => {
      await fetch("/api/admin/logout", { method: "POST", credentials: "same-origin" });
      showLogin();
    });

    document.getElementById("filterStatus").addEventListener("change", loadAll);
    document.getElementById("searchInput").addEventListener("input", () => {
      clearTimeout(window._q9SearchTimer);
      window._q9SearchTimer = setTimeout(loadAll, 250);
    });
    document.getElementById("refreshBtn").addEventListener("click", loadAll);
    document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);
    document.getElementById("detailCloseBtn").addEventListener("click", () => {
      document.getElementById("detailModal").classList.remove("open");
    });

    initExtras();

    try {
      const res = await fetch("/api/admin/me", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        showDashboard(data.username);
      } else {
        showLogin();
      }
    } catch (_) {
      showLogin();
    }
  });
})();
