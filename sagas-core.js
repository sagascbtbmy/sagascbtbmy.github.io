(function () {
  const CFG = window.SAGAS_CONFIG || {};
  const API_URL = CFG.apiUrl || "";
  const IS_MASTER_PORTAL = Boolean(CFG.isMasterPortal);
  let currentSchoolId = String(CFG.schoolId || "").trim().toLowerCase();

  const HURUF = ["A", "B", "C", "D", "E"];
  const TIPE_LABELS = {
    PG: "Pilihan Ganda",
    MCMA: "PG Kompleks (MCMA)",
    BS: "Benar / Salah",
    ISIAN: "Isian Singkat",
    ESSAY: "Uraian (AI)",
    POLL: "Jajak Pendapat"
  };

  let publicData = { sekolah: null, rombelList: [], siswaByRombel: {} };
  let activePaket = null, activeSoalList = [], validUnlockPins = ["80808"];
  let studentInfo = { idRombel: "", tingkat: "", namaRombel: "", absen: "", nama: "" };
  let userAnswers = [], currentIdx = 0, reviewIdx = 0, lastEvaluations = [];
  let examLockActive = false, intentionalExit = false, violationCount = 0, isPreviewMode = false;
  let examTimerInterval = null, sisaDetikUjian = 0, progresDebounceTimer = null, pendingResumeData = null;

  let adminPinCache = "", adminState = null;
  let editorSoalTemp = [], editorKisiTemp = [], editorSelectedTpSet = new Set(), siswaTempList = [];
  let lastAnalisisComputed = null, lastLegerComputed = null, forumInterval = null;

  async function callApi(action, payload = {}) {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(Object.assign({ action, schoolId: currentSchoolId, isMasterPortal: IS_MASTER_PORTAL }, payload))
    });
    return await res.json();
  }

  function injectStyles() {
    const css = `
      *{box-sizing:border-box;font-family:'Segoe UI',Roboto,-apple-system,Arial,sans-serif;-webkit-tap-highlight-color:transparent}
      body{background:#eef2f6;color:#0f172a;margin:0;min-height:100vh;display:flex;flex-direction:column}
      .no-select{user-select:none;-webkit-user-select:none}
      .app-wrap{width:100%;max-width:700px;margin:0 auto;padding:12px 12px 96px;flex:1}
      .hidden{display:none!important}
      .school-header{background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 65%,#1d4ed8 100%);color:#fff;border-radius:18px;padding:16px;text-align:center;box-shadow:0 8px 20px rgba(15,23,42,.18);margin-bottom:14px;border-bottom:3px solid #f59e0b}
      .brand-row{display:flex;align-items:center;justify-content:center;gap:12px;margin-bottom:8px;text-align:left}
      .brand-logo{width:54px;height:54px;border-radius:14px;background:#0f172a;border:2px solid #fbbf24;flex-shrink:0;overflow:hidden}
      .brand-logo img{width:100%;height:100%;display:block}
      .brand-titles h1{margin:0;font-size:19px;font-weight:900;letter-spacing:.5px;color:#fbbf24}
      .brand-sub{font-size:11px;opacity:.92;line-height:1.35;margin-top:2px}
      .school-pill{display:inline-block;background:rgba(255,255,255,.15);border:1px solid rgba(255,255,255,.28);padding:5px 14px;border-radius:999px;font-size:12px;font-weight:800;margin-top:4px}
      .card{background:#fff;border-radius:16px;padding:16px;box-shadow:0 2px 12px rgba(15,23,42,.06);border:1px solid #e2e8f0;margin-bottom:14px}
      .step-box{border:2px solid #e2e8f0;border-radius:14px;padding:12px 14px;margin-bottom:12px;background:#fff;transition:.2s}
      .step-box.active-step{border-color:#2563eb;background:#f8faff}
      .step-box.completed-step{border-color:#22c55e;background:#f0fdf4}
      .step-box.locked-step{background:#f8fafc;opacity:.65}
      .step-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
      .step-title{font-weight:800;font-size:13.5px;display:flex;align-items:center;gap:7px}
      .step-num{width:22px;height:22px;border-radius:50%;background:#cbd5e1;color:#334155;font-size:12px;font-weight:800;display:inline-flex;align-items:center;justify-content:center}
      .active-step .step-num{background:#2563eb;color:#fff}
      .completed-step .step-num{background:#16a34a;color:#fff}
      .step-status{font-size:11px;font-weight:700;color:#64748b}
      .completed-step .step-status{color:#15803d}.active-step .step-status{color:#1d4ed8}
      label.field-label{display:block;font-weight:700;font-size:12.5px;margin-bottom:5px;color:#1e293b}
      select,input[type=text],input[type=password],input[type=number],textarea{width:100%;padding:10px 12px;border:2px solid #cbd5e1;border-radius:11px;font-size:14px;background:#fff;color:#0f172a;margin-bottom:10px}
      .step-box select,.step-box input{margin-bottom:0}
      select:disabled,input:disabled{background:#e2e8f0!important;color:#64748b;cursor:not-allowed}
      select:focus,input:focus,textarea:focus{outline:none;border-color:#2563eb}
      .token-input{text-transform:uppercase;font-weight:800;letter-spacing:2px;text-align:center;font-size:16px!important}
      .btn-primary{width:100%;background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#fff;border:none;padding:12px;border-radius:12px;font-size:14.5px;font-weight:700;cursor:pointer}
      .btn-primary:disabled{background:#94a3b8;cursor:not-allowed}
      .btn-secondary{background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;padding:11px;border-radius:10px;font-weight:700;font-size:13.5px;cursor:pointer}
      .btn-danger{background:#dc2626;color:#fff;border:none;padding:11px;border-radius:10px;font-weight:700;font-size:13.5px;cursor:pointer}
      .btn-admin-entry{width:100%;background:#fff;color:#1e293b;border:1.5px solid #cbd5e1;padding:11px;border-radius:12px;font-size:13px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px}
      .school-link-card{display:flex;justify-content:space-between;align-items:center;padding:12px;border:1.5px solid #e2e8f0;border-radius:12px;margin-bottom:8px;text-decoration:none;color:#0f172a;background:#f8fafc}
      .school-link-card:hover{border-color:#2563eb;background:#eff6ff}
      .dev-footer{text-align:center;font-size:11.5px;color:#475569;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:11px;line-height:1.5}
      .dev-footer strong{color:#0f172a;display:block;font-size:12px}
      .exam-topbar{background:#fff;border-radius:14px;padding:12px 14px;margin-bottom:12px;border:1px solid #e2e8f0}
      .topbar-row1{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}
      .student-badge{display:flex;flex-direction:column;min-width:0}
      .student-badge strong{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .student-badge span{font-size:11px;color:#64748b}
      .topbar-actions{display:flex;align-items:center;gap:5px;flex-shrink:0}
      .timer-pill{background:#fef3c7;border:1.5px solid #f59e0b;color:#92400e;font-weight:800;font-size:12px;padding:5px 8px;border-radius:9px}
      .timer-pill.danger{background:#fee2e2;border-color:#ef4444;color:#b91c1c}
      .icon-btn{border:1.5px solid #cbd5e1;background:#f8fafc;color:#1e293b;border-radius:10px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px}
      .icon-btn.grid-icon{background:#eff6ff;border-color:#93c5fd;color:#1d4ed8}
      .icon-btn.green-icon{background:#f0fdf4;border-color:#86efac;color:#15803d}
      .icon-btn.amber-icon{background:#fffbeb;border-color:#fcd34d;color:#92400e}
      .icon-btn.lock-icon{background:#fef2f2;border-color:#fecaca;color:#b91c1c}
      .progress-track{width:100%;height:7px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-bottom:6px}
      .progress-fill{height:100%;width:0%;background:linear-gradient(90deg,#16a34a,#22c55e);transition:width .25s}
      .mini-stats{display:flex;justify-content:space-between;font-size:11.5px;font-weight:700}
      .st-green{color:#15803d}.st-red{color:#dc2626}
      .question-card{background:#fff;border-radius:16px;padding:16px;border:1px solid #e2e8f0}
      .q-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:6px;flex-wrap:wrap}
      .q-pill{background:#1e3a8a;color:#fff;font-size:12px;font-weight:700;padding:5px 12px;border-radius:999px}
      .q-type-badge{background:#fef3c7;color:#92400e;border:1px solid #fcd34d;font-size:11px;font-weight:800;padding:3px 9px;border-radius:999px}
      .q-status{font-size:11.5px;font-weight:700;padding:4px 10px;border-radius:999px}
      .q-status.unanswered{background:#fee2e2;color:#dc2626}.q-status.answered{background:#dcfce7;color:#15803d}
      .q-text{font-size:15.5px;font-weight:600;line-height:1.55;margin-bottom:14px}
      .q-img-wrap{margin-bottom:14px;text-align:center;background:#f8fafc;padding:10px;border-radius:12px;border:1px solid #e2e8f0}
      .q-img-wrap img{max-width:100%;max-height:210px;border-radius:8px;object-fit:contain}
      .option-btn{width:100%;display:flex;align-items:flex-start;gap:12px;text-align:left;background:#fff;border:2px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:10px;cursor:pointer;font-size:14.5px;line-height:1.45;color:#1e293b}
      .option-letter{width:28px;height:28px;border-radius:8px;background:#f1f5f9;color:#475569;font-weight:800;font-size:13.5px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .option-btn.selected{background:#eff6ff;border-color:#2563eb;color:#1e3a8a;font-weight:600}
      .option-btn.selected .option-letter{background:#2563eb;color:#fff}
      .bs-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .bs-btn{padding:16px;border-radius:12px;border:2px solid #cbd5e1;background:#fff;font-size:15px;font-weight:800;cursor:pointer}
      .bs-btn.selected-true{background:#dcfce7;border-color:#16a34a;color:#15803d}
      .bs-btn.selected-false{background:#fee2e2;border-color:#dc2626;color:#b91c1c}
      .bottom-nav{position:fixed;bottom:0;left:0;right:0;background:#fff;border-top:1px solid #e2e8f0;padding:10px 12px;z-index:40}
      .bottom-nav-inner{max-width:700px;margin:0 auto;display:grid;grid-template-columns:1fr 1.4fr;gap:10px}
      .btn-prev{background:#f1f5f9;color:#334155;border:1.5px solid #cbd5e1;border-radius:12px;padding:12px;font-size:14px;font-weight:700;cursor:pointer}
      .btn-prev:disabled{opacity:.45;cursor:not-allowed}
      .btn-next{background:#2563eb;color:#fff;border:none;border-radius:12px;padding:12px;font-size:14px;font-weight:700;cursor:pointer}
      .btn-finish{background:#16a34a;color:#fff;border:none;border-radius:12px;padding:12px;font-size:14px;font-weight:700;cursor:pointer}
      .btn-finish:disabled,.btn-next:disabled{background:#94a3b8;cursor:not-allowed}
      .modal-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.78);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:14px;z-index:100}
      .modal-box{background:#fff;width:100%;max-width:480px;border-radius:18px;padding:18px;max-height:90vh;overflow-y:auto}
      .modal-title{font-size:16.5px;font-weight:800;margin:0 0 8px}
      .modal-desc{font-size:13.5px;color:#475569;line-height:1.5;margin:0 0 12px}
      .modal-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .num-grid{display:grid;grid-template-columns:repeat(6,1fr);gap:7px;margin:12px 0}
      .num-btn{height:38px;border-radius:9px;font-size:13.5px;font-weight:800;cursor:pointer}
      .num-unanswered{background:#fee2e2;color:#b91c1c;border:1.5px solid #ef4444}
      .num-answered{background:#dcfce7;color:#15803d;border:1.5px solid #22c55e}
      .num-current{box-shadow:0 0 0 2.5px #2563eb}
      .detail-box{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;font-size:12.5px;margin-bottom:10px;line-height:1.5}
      .score-banner{background:linear-gradient(135deg,#1e3a8a,#2563eb);color:#fff;border-radius:18px;padding:20px 16px;text-align:center;margin-bottom:14px}
      .score-num{font-size:48px;font-weight:900;line-height:1.1;margin:6px 0}
      .review-opt{padding:11px 13px;border-radius:10px;border:2px solid #e2e8f0;margin-bottom:8px;font-size:14px;display:flex;justify-content:space-between;align-items:center;gap:8px}
      .review-opt.key-correct{background:#dcfce7;border-color:#22c55e;color:#14532d;font-weight:700}
      .review-opt.user-wrong{background:#fee2e2;border-color:#ef4444;color:#7f1d1d;font-weight:700}
      .tag-pill{font-size:11px;padding:3px 8px;border-radius:999px;white-space:nowrap;font-weight:800}
      .tag-pill.ok{background:#16a34a;color:#fff}.tag-pill.err{background:#dc2626;color:#fff}
      .admin-tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:12px}
      .tab-btn{padding:9px 11px;border-radius:10px;border:1.5px solid #cbd5e1;background:#fff;font-size:11.5px;font-weight:700;color:#475569;cursor:pointer;white-space:nowrap;flex-shrink:0}
      .tab-btn.active{background:#1e3a8a;border-color:#1e3a8a;color:#fff}
      .table-wrap{overflow-x:auto}
      table{width:100%;border-collapse:collapse;font-size:12px}
      th,td{padding:8px 6px;border-bottom:1px solid #e2e8f0;text-align:left}
      th{background:#f1f5f9;font-weight:700;color:#1e293b}
      .status-chip{display:inline-block;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700}
      .chip-gray{background:#f1f5f9;color:#64748b}.chip-blue{background:#dbeafe;color:#1d4ed8}
      .chip-green{background:#dcfce7;color:#15803d}.chip-amber{background:#fef3c7;color:#b45309}
      .chip-red{background:#fee2e2;color:#b91c1c}
      .soal-editor-item{border:1.5px solid #cbd5e1;border-radius:12px;padding:12px;margin-bottom:10px;background:#f8fafc}
      .upload-zone{border:2px dashed #2563eb;background:#eff6ff;border-radius:14px;padding:12px;margin-bottom:12px;text-align:center}
      .kpi-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:12px}
      @media(min-width:500px){.kpi-grid{grid-template-columns:repeat(4,1fr)}}
      .kpi-box{background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:12px;padding:9px 7px;text-align:center}
      .kpi-box strong{display:block;font-size:19px;font-weight:900}.kpi-box span{font-size:10.5px;font-weight:700;color:#64748b}
      .chart-card{background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:14px;padding:13px;margin-bottom:12px}
      .chart-title{font-size:13px;font-weight:800;margin-bottom:9px;display:flex;justify-content:space-between;align-items:center}
      .sb-track{height:7px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-bottom:3px}
      .sb-fill{height:100%;border-radius:999px;transition:width .35s}
      .tp-check-row{display:flex;align-items:flex-start;gap:8px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:9px;margin-bottom:6px;background:#fff;font-size:12px;cursor:pointer}
      .chat-box{background:#f1f5f9;border:1.5px solid #cbd5e1;border-radius:14px;padding:12px;height:300px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;margin-bottom:10px}
      .chat-bubble{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;max-width:92%}
      .chat-bubble.mine{align-self:flex-end;background:#eff6ff;border-color:#93c5fd}
      .chat-meta{font-size:11px;font-weight:700;color:#1e3a8a;margin-bottom:4px;display:flex;justify-content:space-between;gap:8px}
      .chat-text{font-size:13px;line-height:1.45;white-space:pre-wrap}
      .chat-attachment{margin-top:8px;background:#fefce8;border:1.5px solid #facc15;border-radius:10px;padding:9px 10px;font-size:12px}
      @media print{
        body{background:#fff}.no-print,.admin-tabs,.school-header,.dev-footer{display:none!important}
        .app-wrap{max-width:100%;padding:0}.card{box-shadow:none;border:none;padding:0}
        #printHeaderLeger,#printSignLeger{display:block!important}
      }
    `;
    const st = document.createElement("style");
    st.textContent = css;
    document.head.appendChild(st);
  }

  function initBrandingAndPwa() {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 512;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, "#1e3a8a"); g.addColorStop(1, "#0f172a");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 14;
    ctx.beginPath(); ctx.arc(256, 256, 224, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#1e293b"; ctx.beginPath(); ctx.moveTo(108, 468); ctx.quadraticCurveTo(256, 370, 404, 468); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(204, 382); ctx.lineTo(256, 458); ctx.lineTo(308, 382); ctx.fill();
    ctx.fillStyle = "#dc2626"; ctx.fillRect(247, 398, 18, 56);
    ctx.fillStyle = "#f1c27d"; ctx.beginPath(); ctx.ellipse(256, 268, 92, 108, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#090d16"; ctx.beginPath(); ctx.moveTo(158, 206); ctx.quadraticCurveTo(256, 106, 354, 206); ctx.lineTo(344, 224); ctx.lineTo(168, 224); ctx.fill();
    ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(214, 256, 32, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(298, 256, 32, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(246, 256); ctx.lineTo(266, 256); ctx.stroke();
    ctx.fillStyle = "#0f172a"; ctx.beginPath(); ctx.arc(214, 256, 8, 0, Math.PI * 2); ctx.arc(298, 256, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#334155"; ctx.beginPath(); ctx.ellipse(256, 316, 44, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(226, 344); ctx.quadraticCurveTo(256, 406, 286, 344); ctx.fill();
    ctx.fillStyle = "#fbbf24"; ctx.font = "900 40px sans-serif"; ctx.textAlign = "center"; ctx.fillText("SAGAS CBT", 256, 495);

    const png = c.toDataURL("image/png");
    const addLink = (rel, type, sizes, href) => {
      const l = document.createElement("link");
      l.rel = rel; if (type) l.type = type; if (sizes) l.sizes = sizes; l.href = href;
      document.head.appendChild(l);
    };
    addLink("apple-touch-icon", null, "180x180", png);
    addLink("icon", "image/png", "512x512", png);
    const manifest = { name: "SAGAS CBT • Gugus H. Agus Salim", short_name: "SAGAS CBT", start_url: window.location.href, display: "standalone", background_color: "#0f172a", theme_color: "#0f172a", icons: [{ src: png, sizes: "512x512", type: "image/png" }] };
    addLink("manifest", null, null, "data:application/manifest+json;charset=utf-8," + encodeURIComponent(JSON.stringify(manifest)));
    return png;
  }

  function mountAppShell(logoPng) {
    const root = document.getElementById("sagasAppRoot") || document.body;
    const footerHtml = `<div class="dev-footer"><strong>Pengembang: Arif Setiawan, M.Pd.</strong>NIP 199301242024211008 • Sekbin VI Gugus H. Agus Salim Kec. Bumiayu</div>`;

    if (IS_MASTER_PORTAL) {
      root.innerHTML = `
        <div class="app-wrap">
          <div id="portalScreen">
            <div class="school-header">
              <div class="brand-row">
                <div class="brand-logo"><img src="${logoPng}" alt="SAGAS CBT"></div>
                <div class="brand-titles"><h1>SAGAS CBT</h1><div class="brand-sub">Sistem Asesmen di Gugus H. Agus Salim<br>Platform Ujian Digital Terpadu Sekbin VI Kec. Bumiayu</div></div>
              </div>
              <div class="school-pill">PORTAL UTAMA GUGUS H. AGUS SALIM</div>
            </div>
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                <strong style="font-size:14.5px">🏫 Pilih Sekolah Peserta Asesmen:</strong>
                <button type="button" class="icon-btn" id="btnRefreshPortal" style="padding:4px 8px;font-size:11px">🔄 Segarkan</button>
              </div>
              <div id="portalSchoolList"><div class="detail-box">Memuat daftar sekolah...</div></div>
            </div>
            <div class="card" style="padding:12px"><button class="btn-primary" id="btnOpenSuperModal">🔐 Masuk Panel Superadmin Pengembang</button></div>
            ${footerHtml}
          </div>

          <div id="superadminScreen" class="hidden">
            <div class="school-header" style="padding:14px">
              <div class="school-pill" style="margin-bottom:6px">SUPERADMIN PENGEMBANG • GUGUS H. AGUS SALIM</div>
              <h1 style="font-size:17px;color:#fff;margin:0">Arif Setiawan, M.Pd.</h1>
              <div class="brand-sub">Kendali Sekolah, AI Gemini & Backup Gugus</div>
            </div>
            <div style="display:flex;gap:8px;margin-bottom:12px">
              <button class="btn-secondary" style="flex:1" id="btnKeluarSuper">← Keluar Superadmin</button>
              <button class="btn-primary" style="flex:1;padding:10px" id="btnRefreshSuper">🔄 Segarkan Data</button>
            </div>
            <div class="admin-tabs">
              <button class="tab-btn active" data-supertab="sekolah">🏫 Kelola Sekolah</button>
              <button class="tab-btn" data-supertab="monitor">📊 Pantau Sekolah</button>
              <button class="tab-btn" data-supertab="ai">🤖 AI Gemini & Backup</button>
            </div>

            <div id="superTabSekolah" class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <strong style="font-size:15px">🏫 Tambah / Edit Sekolah Gugus</strong>
                <a id="linkMasterSheet" href="#" target="_blank" class="icon-btn grid-icon" style="text-decoration:none">📘 Master Sheets</a>
              </div>
              <div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:14px;padding:12px;margin-bottom:14px">
                <input type="hidden" id="sekOldId" value="">
                <div style="display:grid;grid-template-columns:1fr 1.3fr;gap:8px">
                  <div><label class="field-label">ID Folder GitHub *</label><input type="text" id="sekInputId" placeholder="sdnkaliwadas01" style="padding:8px;text-transform:lowercase"></div>
                  <div><label class="field-label">Nama Sekolah *</label><input type="text" id="sekInputNama" placeholder="SDN Kaliwadas 01" style="padding:8px"></div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                  <div><label class="field-label">Kecamatan</label><input type="text" id="sekInputKec" value="Bumiayu" style="padding:8px"></div>
                  <div><label class="field-label">Kabupaten</label><input type="text" id="sekInputKab" value="Brebes" style="padding:8px"></div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
                  <div><label class="field-label">PIN Admin SD</label><input type="text" id="sekInputPinAdmin" value="170845" style="padding:8px;text-align:center;font-weight:700"></div>
                  <div><label class="field-label">Kode Keluar</label><input type="text" id="sekInputKodeKeluar" value="80808" style="padding:8px;text-align:center;font-weight:700"></div>
                  <div><label class="field-label">Status</label><select id="sekInputStatus" style="padding:8px"><option value="AKTIF">AKTIF</option><option value="NONAKTIF">NONAKTIF</option></select></div>
                </div>
                <div style="display:flex;gap:8px">
                  <button type="button" class="btn-secondary hidden" id="btnBatalEditSekolah">Batal Edit</button>
                  <button type="button" class="btn-primary" id="btnSimpanSekolah">🏫 Simpan & Buat Database Sekolah</button>
                </div>
              </div>
              <div id="listSekolahContainer"></div>
            </div>

            <div id="superTabMonitor" class="card hidden">
              <label class="field-label">Pilih Sekolah untuk Dipantau:</label>
              <select id="superSelectSchoolMonitor" style="padding:9px"></select>
              <div id="superMonitorSummary"></div>
            </div>

            <div id="superTabAi" class="card hidden">
              <strong style="font-size:14.5px;display:block;margin-bottom:6px;color:#1e3a8a">🤖 Pengaturan API Key Gemini AI (Koreksi Isian & Essay)</strong>
              <p style="font-size:12px;color:#475569;margin-top:0">Dapatkan API Key gratis di <strong>aistudio.google.com</strong> agar koreksi soal Isian Singkat & Essay berjalan otomatis di seluruh sekolah.</p>
              <div id="lblStatusGeminiKey" class="detail-box"></div>
              <input type="password" id="inputGeminiApiKey" placeholder="Tempel AIzaSy... di sini">
              <button type="button" class="btn-primary" id="btnSimpanGeminiKey" style="margin-bottom:16px">💾 Simpan API Key Gemini</button>

              <strong style="font-size:14.5px;display:block;margin-bottom:6px;color:#15803d">💾 Backup & Restore Seluruh Gugus (.json)</strong>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px">
                <button type="button" class="icon-btn green-icon" id="btnBackupGugus" style="justify-content:center;padding:10px">⬇ Unduh Backup Gugus</button>
                <label class="icon-btn amber-icon" style="justify-content:center;padding:10px;cursor:pointer;margin:0">⬆ Restore Backup (.json)<input type="file" id="fileRestoreGugus" accept=".json" style="display:none"></label>
              </div>

              <strong style="font-size:14.5px;display:block;margin-bottom:6px;color:#b91c1c">🔐 Ubah PIN Superadmin</strong>
              <div style="display:flex;gap:8px">
                <input type="text" id="inputPinSuperBaru" class="token-input" placeholder="PIN baru" style="margin:0">
                <button type="button" class="btn-danger" id="btnUbahPinSuper" style="width:auto;padding:0 16px">Ubah</button>
              </div>
            </div>
          </div>
        </div>

        <div id="modalLoginSuper" class="modal-backdrop hidden"><div class="modal-box">
          <h3 class="modal-title">🔐 Login Superadmin Gugus</h3>
          <p class="modal-desc">Masukkan Kode Akses Superadmin (hanya berlaku di Portal Utama).</p>
          <input type="password" id="superPinInput" class="token-input" inputmode="numeric" placeholder="•••••">
          <div class="modal-actions">
            <button type="button" class="btn-secondary" data-closemodal="modalLoginSuper">Batal</button>
            <button type="button" class="btn-primary" id="btnLoginSuper">Masuk</button>
          </div>
        </div></div>

        <div id="modalKodeGithub" class="modal-backdrop hidden"><div class="modal-box">
          <h3 class="modal-title">🌐 Kode index.html Sekolah</h3>
          <p class="modal-desc" id="kodeGithubDesc"></p>
          <textarea id="textareaKodeGithub" rows="9" readonly style="font-family:monospace;font-size:11px;background:#f8fafc"></textarea>
          <div class="modal-actions">
            <button type="button" class="btn-secondary" data-closemodal="modalKodeGithub">Tutup</button>
            <button type="button" class="btn-primary" id="btnSalinGithubCode">📋 Salin Kode HTML</button>
          </div>
        </div></div>
      `;
      bindMasterEvents();
      muatPortalSekolah(false);
    } else {
      root.innerHTML = `
        <div class="app-wrap">
          <div id="startScreen">
            <div class="school-header">
              <div class="brand-row">
                <div class="brand-logo"><img src="${logoPng}" alt="SAGAS CBT"></div>
                <div class="brand-titles"><h1>SAGAS CBT</h1><div class="brand-sub">Sistem Asesmen di Gugus H. Agus Salim<br>Platform Ujian Digital Terpadu Sekbin VI Kec. Bumiayu</div></div>
              </div>
              <div class="school-pill" id="lblHeaderSekolah">${CFG.schoolName || "Memuat sekolah..."}</div>
            </div>
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                <span style="font-size:12.5px;font-weight:700;color:#475569">Ikuti 3 langkah berikut secara berurutan:</span>
                <button type="button" class="icon-btn" id="btnSegarkanPublic" style="padding:4px 8px;font-size:11px">🔄 Segarkan</button>
              </div>
              <div class="step-box active-step" id="stepBox1">
                <div class="step-header"><span class="step-title"><span class="step-num">1</span> Pilih Kelas / Rombel</span><span class="step-status" id="stepStatus1">Wajib dipilih</span></div>
                <select id="rombelSelect"><option value="">-- Memuat daftar kelas... --</option></select>
              </div>
              <div class="step-box locked-step" id="stepBox2">
                <div class="step-header"><span class="step-title"><span class="step-num">2</span> Pilih Nama Siswa</span><span class="step-status" id="stepStatus2">Terkunci</span></div>
                <select id="siswaSelect" disabled><option value="">-- Pilih kelas terlebih dahulu --</option></select>
              </div>
              <div class="step-box locked-step" id="stepBox3">
                <div class="step-header"><span class="step-title"><span class="step-num">3</span> Masukkan Token Asesmen</span><span class="step-status" id="stepStatus3">Terkunci</span></div>
                <input type="text" id="tokenInput" class="token-input" placeholder="PILIH NAMA DAHULU" autocomplete="off" disabled>
              </div>
              <button class="btn-primary" id="btnStart" disabled>Mulai Mengerjakan →</button>
            </div>
            <div class="card" style="padding:12px">
              <button class="btn-admin-entry" id="btnOpenAdminModal">🔐 Masuk Panel Guru (Kelas 1–6) / Admin Sekolah</button>
            </div>
            ${footerHtml}
          </div>

          <div id="examScreen" class="hidden no-select">
            <div class="exam-topbar">
              <div class="topbar-row1">
                <div class="student-badge"><strong id="lblStudentName">Nama Siswa</strong><span id="lblPacketInfo">Paket Soal</span></div>
                <div class="topbar-actions">
                  <span id="timerDisplay" class="timer-pill hidden">⏱ 00:00</span>
                  <button type="button" class="icon-btn" id="btnGantiNama" title="Ganti nama">👤</button>
                  <button type="button" class="icon-btn grid-icon" id="btnBukaGridNomor">📋 <span id="badgeGridCount">0/0</span></button>
                  <button type="button" class="icon-btn lock-icon" id="btnLockExit">🔒</button>
                </div>
              </div>
              <div class="progress-track"><div class="progress-fill" id="progressBar"></div></div>
              <div class="mini-stats"><span class="st-green" id="txtSudah">✔ Sudah dijawab: 0</span><span class="st-red" id="txtBelum">✖ Belum dijawab: 0</span></div>
            </div>
            <div class="question-card" id="questionCard"></div>
          </div>

          <div id="resultScreen" class="hidden">
            <div class="score-banner">
              <div style="font-size:13px;opacity:.9" id="resHeaderStudent">Hasil Asesmen</div>
              <div class="score-num" id="resFinalScore">0</div>
              <div style="font-size:14px;font-weight:700" id="resCorrectWrong">Poin: 0</div>
              <div style="font-size:12px;margin-top:8px;background:rgba(255,255,255,.18);padding:6px 10px;border-radius:8px" id="resSaveMsg">Menyimpan nilai...</div>
            </div>
            <div id="reviewWrapper">
              <div class="card">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                  <strong style="font-size:14px">Kunci Jawaban & Koreksi</strong>
                  <button type="button" class="icon-btn lock-icon" id="btnTutupHasil">🔒 Tutup</button>
                </div>
                <div class="num-grid" id="reviewNumGrid"></div>
              </div>
              <div class="question-card" id="reviewCard"></div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0 16px">
                <button type="button" class="btn-prev" id="btnRevPrev">← Sebelumnya</button>
                <button type="button" class="btn-next" id="btnRevNext">Berikutnya →</button>
              </div>
            </div>
            <div id="hiddenScoreNotice" class="card hidden" style="text-align:center">
              <p style="font-size:14px;color:#334155;margin-bottom:12px">Nilai disembunyikan sementara oleh guru. Jawaban Anda sudah tersimpan aman.</p>
              <button type="button" class="btn-danger" id="btnTutupHasilHidden">🔒 Tutup Layar Ujian</button>
            </div>
          </div>

          <div id="adminScreen" class="hidden">
            <div class="school-header" style="padding:14px">
              <div class="school-pill" id="adminRoleBadge" style="margin-bottom:6px">PANEL GURU</div>
              <h1 style="font-size:17px;color:#fff;margin:0" id="adminHeaderName">Monitoring Asesmen</h1>
              <div class="brand-sub" id="adminHeaderSub">${CFG.schoolName || ""}</div>
            </div>
            <div class="no-print" style="display:flex;gap:8px;margin-bottom:12px">
              <button class="btn-secondary" style="flex:1" id="btnKeluarAdmin">← Keluar Panel</button>
              <button class="btn-primary" style="flex:1;padding:10px" id="btnRefreshAdmin">🔄 Segarkan Data</button>
            </div>
            <div id="schoolAdminFilterBox" class="card hidden no-print" style="padding:12px">
              <label class="field-label">Filter Tingkat Kelas (Admin Sekolah):</label>
              <select id="schoolAdminKelasFilter" style="margin:0;padding:8px;font-size:13px"><option value="ALL">Semua Kelas (1–6)</option><option value="1">Kelas 1</option><option value="2">Kelas 2</option><option value="3">Kelas 3</option><option value="4">Kelas 4</option><option value="5">Kelas 5</option><option value="6">Kelas 6</option></select>
            </div>

            <div class="admin-tabs no-print">
              <button class="tab-btn active" data-admintab="progres">📊 Progres</button>
              <button class="tab-btn" data-admintab="leger">📑 Leger Nilai</button>
              <button class="tab-btn" data-admintab="analisis">📈 Analisis & TP</button>
              <button class="tab-btn" data-admintab="soal">📥 Soal & Kisi-Kisi</button>
              <button class="tab-btn" data-admintab="tplm">🎯 LM & TP</button>
              <button class="tab-btn" data-admintab="rombel">👨‍🎓 Rombel & Siswa</button>
              <button class="tab-btn" data-admintab="forum">💬 Forum KKG</button>
              <button class="tab-btn" data-admintab="pengaturan">⚙️ Pengaturan & Backup</button>
            </div>

            <div id="adminTabProgres" class="card">
              <strong style="font-size:15px;display:block;margin-bottom:8px">Monitoring Progres Live</strong>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
                <select id="filterRombelProgres" style="margin:0;padding:8px;font-size:13px"><option value="ALL">Semua Rombel</option></select>
                <select id="filterTokenProgres" style="margin:0;padding:8px;font-size:13px"></select>
              </div>
              <div id="kpiProgresBox" class="kpi-grid"></div>
              <div class="table-wrap"><table><thead><tr><th>Rombel</th><th>Abs</th><th>Nama Siswa</th><th>Status Token</th><th>Aksi</th></tr></thead><tbody id="tbodyProgres"></tbody></table></div>
            </div>

            <div id="adminTabLeger" class="card hidden">
              <div class="no-print">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                  <strong style="font-size:15px">📑 Leger Nilai Kelas</strong>
                  <a id="linkSpreadsheetLeger" href="#" target="_blank" class="icon-btn green-icon" style="text-decoration:none">📗 Google Sheets</a>
                </div>
                <div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:14px;padding:12px;margin-bottom:10px">
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                    <div><label class="field-label">Rombel:</label><select id="legerRombelSelect" style="padding:8px;font-size:13px"></select></div>
                    <div><label class="field-label">Jenis Asesmen:</label><select id="legerJenisSelect" style="padding:8px;font-size:13px"><option value="ALL">Semua Jenis</option></select></div>
                  </div>
                  <div style="display:grid;grid-template-columns:90px 1fr;gap:8px">
                    <div><label class="field-label">KKTP:</label><input type="number" id="legerKktp" value="75" style="margin:0;padding:8px;text-align:center;font-weight:800"></div>
                    <div><label class="field-label">Rumus Remidi:</label><select id="legerRumus" style="margin:0;padding:8px;font-size:13px"><option value="MAX_KKTP">Tertinggi (Maks. KKTP)</option><option value="MAX_MURNI">Tertinggi Murni</option><option value="RATA_RATA">Rata-rata</option></select></div>
                  </div>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">
                  <button type="button" class="icon-btn green-icon" id="btnUnduhCsvLeger">⬇ Unduh Leger (.csv)</button>
                  <button type="button" class="icon-btn grid-icon" id="btnSimpanLegerSheet">📗 Simpan ke Sheets</button>
                  <button type="button" class="icon-btn amber-icon" onclick="window.print()">🖨 Cetak / PDF</button>
                </div>
              </div>
              <div id="printHeaderLeger" style="display:none;text-align:center;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:12px">
                <strong style="font-size:15px" id="printLegerSekolah">LEGER NILAI</strong><br><span style="font-size:12px" id="printLegerSub"></span>
              </div>
              <div id="legerInfoBanner" class="detail-box" style="background:#eff6ff;border-color:#93c5fd"></div>
              <div class="table-wrap" id="legerTableWrap"></div>
              <div id="printSignLeger" style="display:none;margin-top:24px;font-size:12px">
                <div style="display:flex;justify-content:space-between;padding:0 20px">
                  <div>Mengetahui,<br>Kepala <span id="sigNamaSekolah"></span><br><br><br><br><strong id="sigKepalaSekolah"></strong><br>NIP. <span id="sigNipKepala"></span></div>
                  <div><span id="sigTempatTanggal"></span><br>Guru <span id="sigNamaRombel"></span><br><br><br><br><strong id="sigWaliKelas"></strong><br>NIP. <span id="sigNipWali"></span></div>
                </div>
              </div>
            </div>

            <div id="adminTabAnalisis" class="card hidden">
              <strong style="font-size:15px;display:block;margin-bottom:8px">📈 Analisis Nilai, Butir Soal & Ketercapaian TP</strong>
              <div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:14px;padding:12px;margin-bottom:12px">
                <label class="field-label">1. Rombel:</label><select id="analisisRombelSelect" style="padding:8px;font-size:13px"></select>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                  <div><label class="field-label">2. Token Utama:</label><select id="analisisTokenUtama" style="padding:8px;font-size:12.5px"></select></div>
                  <div><label class="field-label">3. Token Remidi:</label><select id="analisisTokenRemidi" style="padding:8px;font-size:12.5px"><option value="NONE">-- Tanpa Remidi --</option></select></div>
                </div>
                <div style="display:grid;grid-template-columns:90px 1fr;gap:8px">
                  <div><label class="field-label">KKTP:</label><input type="number" id="analisisKktp" value="75" style="margin:0;padding:8px;text-align:center;font-weight:800"></div>
                  <div><label class="field-label">Rumus Nilai Akhir:</label><select id="analisisRumus" style="margin:0;padding:8px;font-size:12.5px"><option value="MAX_KKTP">Tertinggi (Maks. KKTP)</option><option value="MAX_MURNI">Tertinggi Murni</option><option value="RATA_RATA">Rata-rata</option></select></div>
                </div>
              </div>
              <div class="kpi-grid" id="analisisKpiGrid"></div>
              <div class="chart-card"><div class="chart-title"><span>1. Ketercapaian per Tujuan Pembelajaran (TP)</span></div><div id="analisisTpWrap"></div></div>
              <div class="chart-card"><div class="chart-title"><span>2. Analisis Butir Soal & Kisi-Kisi</span></div><div id="analisisButirWrap" style="max-height:240px;overflow-y:auto"></div></div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">
                <button type="button" class="icon-btn green-icon" id="btnUnduhCsvAnalisis">⬇ Unduh Nilai (.csv)</button>
                <button type="button" class="icon-btn amber-icon" id="btnUnduhCsvKisiAnalisis">⬇ Unduh Analisis Kisi-Kisi (.csv)</button>
                <button type="button" class="icon-btn grid-icon" id="btnSimpanAnalisisSheet">📗 Simpan ke Sheets</button>
              </div>
              <div class="table-wrap"><table><thead><tr><th>Abs</th><th>Nama Siswa</th><th>Asli</th><th>Remidi</th><th>Akhir</th><th>Status</th></tr></thead><tbody id="tbodyAnalisis"></tbody></table></div>
            </div>

            <div id="adminTabSoal" class="card hidden">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                <strong style="font-size:15px">Paket Soal (6 Tipe) & Kisi-Kisi</strong>
                <button class="btn-primary" id="btnBuatPaketBaru" style="width:auto;padding:8px 12px;font-size:12.5px">+ Buat Soal & Token</button>
              </div>
              <div id="listPaketContainer"></div>

              <div id="editorPaketBox" class="hidden" style="margin-top:16px;border-top:2px solid #e2e8f0;padding-top:16px">
                <strong style="font-size:15px;display:block;margin-bottom:10px" id="editorTitle">Buat Paket Soal</strong>
                <input type="hidden" id="editRowIndex" value="0">
                <div class="upload-zone">
                  <div style="font-weight:800;font-size:13px;color:#1e3a8a;margin-bottom:6px">📥 Impor Cepat Template Soal (6 Tipe) & Kisi-Kisi (.csv)</div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-bottom:6px">
                    <button type="button" class="icon-btn" id="btnUnduhTplSoal" style="background:#fff;border-color:#2563eb;color:#1d4ed8">⬇ Template Soal</button>
                    <label class="icon-btn" style="background:#16a34a;border-color:#16a34a;color:#fff;cursor:pointer;margin:0">📂 Upload Soal<input type="file" id="fileUploadSoal" accept=".csv,.txt" style="display:none"></label>
                  </div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center">
                    <button type="button" class="icon-btn amber-icon" id="btnUnduhTplKisi">⬇ Template Kisi-Kisi</button>
                    <label class="icon-btn" style="background:#d97706;border-color:#d97706;color:#fff;cursor:pointer;margin:0">📑 Upload Kisi-Kisi<input type="file" id="fileUploadKisi" accept=".csv,.txt" style="display:none"></label>
                  </div>
                </div>
                <div id="editorPilihTingkatWrap"><label class="field-label">Tingkat Kelas *</label><select id="editPaketTingkat"><option value="1">Kelas 1</option><option value="2">Kelas 2</option><option value="3">Kelas 3</option><option value="4">Kelas 4</option><option value="5">Kelas 5</option><option value="6">Kelas 6</option></select></div>
                <label class="field-label">Target Rombel *</label><select id="editPaketRombel"></select>
                <label class="field-label">Jenis Asesmen *</label>
                <div style="display:flex;gap:6px;margin-bottom:10px"><select id="editJenisAsesmen" style="margin:0;flex:1"></select><button type="button" class="icon-btn grid-icon" id="btnTambahJenis">+ Jenis</button></div>
                <label class="field-label">Mata Pelajaran *</label>
                <div style="display:flex;gap:6px;margin-bottom:4px"><select id="editMapelDasar" style="margin:0;flex:1"></select><button type="button" class="icon-btn grid-icon" id="btnTambahMapel">+ Mapel</button></div>
                <div style="font-size:11.5px;color:#15803d;font-weight:700;margin-bottom:10px">Label Mapel: <span id="lblPreviewMapelKelas">Matematika 1</span></div>

                <label class="field-label">🎯 Pilih Lingkup Materi & Tujuan Pembelajaran (Bisa Pilih Lebih dari Satu):</label>
                <div id="editorTpSelectorBox" class="detail-box" style="max-height:160px;overflow-y:auto;background:#f8fafc"></div>

                <label class="field-label">Token Ujian *</label><input type="text" id="editToken" class="token-input" placeholder="MISAL: ASTS_IPAS6">
                <label class="field-label">Judul Paket *</label><input type="text" id="editNamaPaket" placeholder="Misal: ASTS IPAS Kelas 6">
                <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
                  <div><label class="field-label">Durasi (Mnt)</label><input type="number" id="editDurasiMenit" value="0" min="0" style="padding:8px"></div>
                  <div><label class="field-label">Acak Soal</label><select id="editAcakSoal" style="padding:8px"><option value="TIDAK">Tidak</option><option value="YA">Ya</option></select></div>
                  <div><label class="field-label">Tampil Nilai</label><select id="editTampilNilai" style="padding:8px"><option value="YA">Ya</option><option value="TIDAK">Sembunyi</option></select></div>
                </div>
                <label class="field-label">Status Token</label><select id="editStatus"><option value="AKTIF">AKTIF</option><option value="NONAKTIF">NONAKTIF</option></select>
                <div id="previewKisiBox" class="detail-box hidden" style="background:#fffbeb;border-color:#fcd34d">
                  <div style="display:flex;justify-content:space-between;align-items:center"><strong>📑 Kisi-Kisi Terpilih (<span id="countKisi">0</span>)</strong><button type="button" class="icon-btn lock-icon" id="btnHapusKisi" style="padding:3px 7px;font-size:11px">Reset</button></div>
                  <div id="previewKisiList" style="font-size:11.5px;margin-top:6px;max-height:100px;overflow-y:auto"></div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0 8px">
                  <strong style="font-size:14px">Butir Soal (<span id="editTotalSoal">0</span>)</strong>
                  <button type="button" class="icon-btn grid-icon" id="btnTambahSoal">+ 1 Soal</button>
                </div>
                <div id="editorSoalList" style="max-height:420px;overflow-y:auto"></div>
                <div class="modal-actions" style="margin-top:12px">
                  <button type="button" class="btn-secondary" id="btnBatalEditor">Batal</button>
                  <button type="button" class="btn-primary" id="btnSimpanPaket">💾 Simpan Paket</button>
                </div>
              </div>
            </div>

            <div id="adminTabTplm" class="card hidden">
              <strong style="font-size:15px;display:block;margin-bottom:6px">🎯 Lingkup Materi (LM) & Tujuan Pembelajaran (TP)</strong>
              <p style="font-size:12px;color:#475569;margin-top:0">Kode TP otomatis dibangkitkan (contoh: <code>IPAS6.1.1</code>).</p>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">
                <button type="button" class="icon-btn grid-icon" id="btnUnduhTplTpLm">⬇ Template TP/LM (.csv)</button>
                <label class="icon-btn green-icon" style="cursor:pointer;margin:0">📂 Upload TP/LM (.csv)<input type="file" id="fileUploadTpLm" accept=".csv,.txt" style="display:none"></label>
                <button type="button" class="icon-btn amber-icon" id="btnEksporTpLm">⬇ Unduh Bank TP (.csv)</button>
              </div>
              <div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:14px;padding:12px;margin-bottom:12px">
                <div style="display:grid;grid-template-columns:1fr 1.5fr;gap:8px">
                  <div><label class="field-label">Kelas:</label><select id="tpInputTingkat" style="padding:8px"><option value="1">Kelas 1</option><option value="2">Kelas 2</option><option value="3">Kelas 3</option><option value="4">Kelas 4</option><option value="5">Kelas 5</option><option value="6">Kelas 6</option></select></div>
                  <div><label class="field-label">Mata Pelajaran:</label><select id="tpInputMapel" style="padding:8px"></select></div>
                </div>
                <div style="display:grid;grid-template-columns:80px 1fr;gap:8px">
                  <div><label class="field-label">No. LM:</label><input type="number" id="tpInputNoLm" value="1" min="1" style="padding:8px;text-align:center"></div>
                  <div><label class="field-label">Nama Lingkup Materi:</label><input type="text" id="tpInputNamaLm" placeholder="Misal: Bagaimana Tubuh Kita Bergerak?" style="padding:8px"></div>
                </div>
                <div style="display:grid;grid-template-columns:80px 1fr;gap:8px">
                  <div><label class="field-label">No. TP:</label><input type="number" id="tpInputNoTp" value="1" min="1" style="padding:8px;text-align:center"></div>
                  <div><label class="field-label">Kode TP Otomatis:</label><input type="text" id="tpPreviewKode" readonly style="padding:8px;background:#e0f2fe;font-weight:800;color:#1e3a8a"></div>
                </div>
                <label class="field-label">Deskripsi Tujuan Pembelajaran (TP):</label>
                <textarea id="tpInputDeskripsi" rows="2" placeholder="Misal: Peserta didik dapat mengidentifikasi organ gerak manusia..."></textarea>
                <button type="button" class="btn-primary" id="btnSimpanTpLm">💾 Simpan Tujuan Pembelajaran</button>
              </div>
              <div id="listTpLmContainer"></div>
            </div>

            <div id="adminTabRombel" class="card hidden">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                <strong style="font-size:15px">Rombel & Daftar Siswa</strong>
                <button type="button" class="btn-primary" id="btnBukaModalRombel" style="width:auto;padding:8px 12px;font-size:12.5px">+ Buat Rombel</button>
              </div>
              <select id="selectKelolaRombel" style="padding:10px"></select>
              <div id="boxKelolaSiswaRombel" class="hidden">
                <div style="display:flex;gap:8px;align-items:flex-end;margin-bottom:10px">
                  <div style="flex:1"><label class="field-label">Nama Rombel:</label><input type="text" id="inputEditNamaRombel" style="margin:0;padding:9px"></div>
                  <button type="button" class="icon-btn lock-icon" id="btnHapusRombel" style="padding:10px 12px">🗑 Hapus</button>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;margin:10px 0 8px">
                  <strong style="font-size:13.5px">Daftar Siswa (<span id="countSiswaRombel">0</span>)</strong>
                  <div style="display:flex;flex-wrap:wrap;gap:5px">
                    <button type="button" class="icon-btn grid-icon" id="btnPasteSiswa">📋 Copas Nama</button>
                    <button type="button" class="icon-btn amber-icon" id="btnUnduhTplSiswa">⬇ Template CSV</button>
                    <label class="icon-btn green-icon" style="cursor:pointer;margin:0">📂 Upload CSV<input type="file" id="fileUploadSiswa" accept=".csv,.txt" style="display:none"></label>
                  </div>
                </div>
                <div id="listInputSiswa" style="max-height:300px;overflow-y:auto;margin-bottom:10px"></div>
                <button type="button" class="icon-btn" id="btnTambahBarisSiswa" style="width:100%;justify-content:center;margin-bottom:10px">+ Tambah 1 Baris</button>
                <button type="button" class="btn-primary" id="btnSimpanSiswa">💾 Simpan Daftar Siswa</button>
              </div>
            </div>

            <div id="adminTabForum" class="card hidden">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <div><strong style="font-size:15px">💬 Forum KKG Gugus H. Agus Salim</strong><div style="font-size:11.5px;color:#64748b">Diskusi & berbagi soal se-jenjang kelas</div></div>
                <button type="button" class="icon-btn" id="btnMuatForum">🔄 Muat</button>
              </div>
              <div id="forumPilihJenjangWrap" class="hidden" style="margin-bottom:8px">
                <select id="forumTingkatSelect" style="margin:0;padding:8px"><option value="1">Forum Kelas 1</option><option value="2">Forum Kelas 2</option><option value="3">Forum Kelas 3</option><option value="4">Forum Kelas 4</option><option value="5">Forum Kelas 5</option><option value="6">Forum Kelas 6</option></select>
              </div>
              <div class="chat-box" id="forumChatBox"></div>
              <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:10px">
                <select id="forumSharePaketSelect" style="padding:7px;font-size:12px;margin-bottom:8px"><option value="0">-- Tidak melampirkan paket soal --</option></select>
                <div style="display:flex;gap:6px">
                  <input type="text" id="forumInputPesan" placeholder="Tulis pesan untuk rekan guru..." style="margin:0;padding:10px;font-size:13px">
                  <button type="button" class="btn-primary" id="btnKirimForum" style="width:auto;padding:0 16px">Kirim</button>
                </div>
              </div>
            </div>

            <div id="adminTabPengaturan" class="card hidden">
              <div style="margin-bottom:16px;padding-bottom:14px;border-bottom:2px solid #e2e8f0">
                <strong style="font-size:15px;display:block;margin-bottom:6px;color:#15803d">💾 Backup & Restore Data (.json)</strong>
                <p style="font-size:12px;color:#475569;margin-top:0">Unduh arsip cadangan berkala agar data siswa, TP/LM, paket soal, dan nilai Anda selalu aman.</p>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                  <button type="button" class="icon-btn green-icon" id="btnExportBackupPanel" style="justify-content:center;padding:10px">⬇ Unduh Backup Data</button>
                  <label class="icon-btn amber-icon" style="justify-content:center;padding:10px;cursor:pointer;margin:0">⬆ Restore Backup (.json)<input type="file" id="fileRestoreBackupPanel" accept=".json" style="display:none"></label>
                </div>
              </div>

              <div id="boxPengaturanSekolah" class="hidden" style="margin-bottom:16px;padding-bottom:14px;border-bottom:2px solid #e2e8f0">
                <strong style="font-size:15px;display:block;margin-bottom:6px;color:#1e3a8a">🏫 Pengaturan Sekolah, Kode Keluar & Kop Leger</strong>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                  <div><label class="field-label">Kode Keluar:</label><input type="text" id="setKodeKeluar" class="token-input" style="padding:8px"></div>
                  <div><label class="field-label">Tahun Ajaran:</label><input type="text" id="setTahunAjaran" style="padding:8px"></div>
                </div>
                <label class="field-label">Semester:</label><select id="setSemester" style="padding:8px"><option value="1 (Ganjil)">1 (Ganjil)</option><option value="2 (Genap)">2 (Genap)</option></select>
                <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:8px">
                  <div><label class="field-label">Kepala Sekolah:</label><input type="text" id="setKepalaSekolah" style="padding:8px"></div>
                  <div><label class="field-label">NIP Kepsek:</label><input type="text" id="setNipKepala" style="padding:8px"></div>
                </div>
                <button type="button" class="btn-primary" id="btnSimpanSetSekolah" style="padding:10px">💾 Simpan Pengaturan</button>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <strong style="font-size:15px">🔑 Akun & Kode Akses Guru</strong>
                <button type="button" id="btnTambahGuru" class="icon-btn grid-icon hidden">+ Tambah Guru</button>
              </div>
              <div id="listAkunContainer"></div>
            </div>
          </div>
        </div>

        <div class="bottom-nav hidden" id="bottomNav">
          <div class="bottom-nav-inner">
            <button type="button" class="btn-prev" id="btnPrev">← Sebelumnya</button>
            <button type="button" class="btn-next" id="btnNext">Lanjutkan →</button>
          </div>
        </div>

        <div id="modalKonfirmasiNama" class="modal-backdrop hidden"><div class="modal-box">
          <h3 class="modal-title">Konfirmasi Identitas Peserta</h3>
          <p class="modal-desc" id="konfResumeBanner"></p>
          <div class="detail-box" style="background:#eff6ff;border-color:#93c5fd;text-align:center">
            <div style="font-size:11.5px;color:#1d4ed8;font-weight:700" id="konfPaket"></div>
            <div style="font-size:18px;font-weight:800;margin:4px 0" id="konfNama"></div>
            <div style="font-size:12.5px;color:#334155" id="konfAbsen"></div>
          </div>
          <div class="modal-actions"><button type="button" class="btn-secondary" data-closemodal="modalKonfirmasiNama">Pilih Ulang</button><button type="button" class="btn-primary" id="btnKonfMulai">Ya, Benar Nama Saya</button></div>
        </div></div>

        <div id="modalDetailNomor" class="modal-backdrop hidden"><div class="modal-box">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><h3 class="modal-title" style="margin:0">Detail Nomor Soal</h3><button type="button" class="icon-btn" data-closemodal="modalDetailNomor">✖ Tutup</button></div>
          <div class="detail-box"><div class="st-green" id="detailSudahText"></div><div class="st-red" id="detailBelumText" style="margin-top:4px"></div></div>
          <div class="num-grid" id="modalNumGrid"></div>
        </div></div>

        <div id="modalGantiNama" class="modal-backdrop hidden"><div class="modal-box">
          <h3 class="modal-title">Kembali ke Layar Utama?</h3>
          <p class="modal-desc">Progres jawaban Anda tersimpan sementara.</p>
          <div class="modal-actions"><button type="button" class="btn-secondary" data-closemodal="modalGantiNama">Batal</button><button type="button" class="btn-danger" id="btnYaGantiNama">Ya, Kembali</button></div>
        </div></div>

        <div id="modalLockScreen" class="modal-backdrop hidden" style="z-index:999"><div class="modal-box" style="border:3px solid #dc2626">
          <div style="text-align:center;font-size:32px;margin-bottom:4px">🔒</div>
          <h3 class="modal-title" style="text-align:center;color:#b91c1c" id="lockTitle">Layar Ujian Terkunci</h3>
          <p class="modal-desc" style="text-align:center" id="lockDesc">Masukkan Kode Keluar untuk membuka kunci.</p>
          <input type="password" id="lockPinInput" class="token-input" inputmode="numeric" placeholder="•••••" maxlength="16">
          <div class="modal-actions" id="lockActionsGrid"><button type="button" class="btn-secondary" id="btnLockResume">Batal (Lanjut)</button><button type="button" class="btn-danger" id="btnLockVerify">Keluar Ujian</button></div>
        </div></div>

        <div id="modalLoginAdmin" class="modal-backdrop hidden"><div class="modal-box">
          <h3 class="modal-title">🔐 Masuk Panel Sekolah</h3>
          <p class="modal-desc">Masukkan <strong>Kode Guru (Kelas 1–6)</strong> atau <strong>Kode Admin Sekolah</strong>.</p>
          <input type="password" id="adminPinInput" class="token-input" inputmode="numeric" placeholder="••••••">
          <div class="modal-actions"><button type="button" class="btn-secondary" data-closemodal="modalLoginAdmin">Batal</button><button type="button" class="btn-primary" id="btnLoginAdmin">Masuk</button></div>
        </div></div>

        <div id="modalBuatRombel" class="modal-backdrop hidden"><div class="modal-box">
          <h3 class="modal-title">➕ Buat Rombel Baru</h3>
          <div id="wrapTingkatRombelBaru"><label class="field-label">Tingkat:</label><select id="selectTingkatRombelBaru"><option value="1">Kelas 1</option><option value="2">Kelas 2</option><option value="3">Kelas 3</option><option value="4">Kelas 4</option><option value="5">Kelas 5</option><option value="6">Kelas 6</option></select></div>
          <label class="field-label">Nama Rombel:</label><input type="text" id="inputNamaRombelBaru" placeholder="Misal: Kelas 6">
          <div class="modal-actions"><button type="button" class="btn-secondary" data-closemodal="modalBuatRombel">Batal</button><button type="button" class="btn-primary" id="btnProsesBuatRombel">Buat</button></div>
        </div></div>

        <div id="modalPasteSiswa" class="modal-backdrop hidden"><div class="modal-box">
          <h3 class="modal-title">📋 Tempel Daftar Nama Siswa</h3>
          <textarea id="textareaPasteSiswa" rows="8" placeholder="Satu nama per baris..."></textarea>
          <div class="modal-actions"><button type="button" class="btn-secondary" data-closemodal="modalPasteSiswa">Batal</button><button type="button" class="btn-primary" id="btnProsesPasteSiswa">Terapkan</button></div>
        </div></div>

        <div id="modalSalinForum" class="modal-backdrop hidden"><div class="modal-box">
          <h3 class="modal-title">📥 Salin Soal dari Forum KKG</h3>
          <p class="modal-desc" id="salinForumDesc"></p>
          <input type="hidden" id="salinForumIdShare">
          <label class="field-label">Target Rombel:</label><select id="salinForumRombel"></select>
          <label class="field-label">Buat Token Baru *</label><input type="text" id="salinForumToken" class="token-input" placeholder="MISAL: IPAS6_GUGUS">
          <div class="modal-actions"><button type="button" class="btn-secondary" data-closemodal="modalSalinForum">Batal</button><button type="button" class="btn-primary" id="btnEksekusiSalinForum">Salin</button></div>
        </div></div>
      `;
      bindSchoolEvents();
      muatPublicData(false);
    }

    document.querySelectorAll("[data-closemodal]").forEach(btn => {
      btn.onclick = () => document.getElementById(btn.getAttribute("data-closemodal")).classList.add("hidden");
    });
  }

  function bindMasterEvents() {
    document.getElementById("btnRefreshPortal").onclick = () => muatPortalSekolah(true);
    document.getElementById("btnOpenSuperModal").onclick = () => {
      document.getElementById("superPinInput").value = "";
      document.getElementById("modalLoginSuper").classList.remove("hidden");
      setTimeout(() => document.getElementById("superPinInput").focus(), 100);
    };
    document.getElementById("superPinInput").onkeydown = (e) => { if (e.key === "Enter") prosesLoginSuperadmin(); };
    document.getElementById("btnLoginSuper").onclick = prosesLoginSuperadmin;
    document.getElementById("btnKeluarSuper").onclick = () => {
      adminPinCache = ""; adminState = null;
      document.getElementById("superadminScreen").classList.add("hidden");
      document.getElementById("portalScreen").classList.remove("hidden");
      muatPortalSekolah(false);
    };
    document.getElementById("btnRefreshSuper").onclick = refreshSuperadmin;

    document.querySelectorAll("[data-supertab]").forEach(btn => {
      btn.onclick = () => {
        const tab = btn.getAttribute("data-supertab");
        ["sekolah", "monitor", "ai"].forEach(t => {
          const cap = t.charAt(0).toUpperCase() + t.slice(1);
          document.getElementById("superTab" + cap).classList.toggle("hidden", t !== tab);
        });
        document.querySelectorAll("[data-supertab]").forEach(b => b.classList.toggle("active", b === btn));
        if (tab === "monitor") muatDetailSekolahSuper();
      };
    });

    document.getElementById("btnBatalEditSekolah").onclick = resetFormSekolah;
    document.getElementById("btnSimpanSekolah").onclick = simpanProfilSekolahBtn;
    document.getElementById("superSelectSchoolMonitor").onchange = muatDetailSekolahSuper;
    document.getElementById("btnSalinGithubCode").onclick = () => {
      const ta = document.getElementById("textareaKodeGithub");
      ta.select(); document.execCommand("copy");
      alert("Kode index.html sekolah berhasil disalin!");
    };

    document.getElementById("btnSimpanGeminiKey").onclick = async () => {
      const key = document.getElementById("inputGeminiApiKey").value.trim();
      const res = await callApi("simpanApiKeyGemini", { pin: adminPinCache, apiKey: key });
      alert(res.pesan);
      if (res.ok) {
        document.getElementById("lblStatusGeminiKey").textContent = res.hasGeminiKey ? "Status API Key: ✔ AKTIF" : "Status API Key: Belum diatur";
        document.getElementById("inputGeminiApiKey").value = "";
      }
    };

    document.getElementById("btnBackupGugus").onclick = () => jalankanExportBackup();
    document.getElementById("fileRestoreGugus").onchange = (ev) => jalankanRestoreBackup(ev);
    document.getElementById("btnUbahPinSuper").onclick = async () => {
      const baru = document.getElementById("inputPinSuperBaru").value.trim();
      const res = await callApi("ubahPinSuperadmin", { pinLama: adminPinCache, pinBaru: baru });
      alert(res.pesan);
      if (res.ok) { adminPinCache = res.pinBaru; document.getElementById("inputPinSuperBaru").value = ""; }
    };
  }

  function renderKartuSekolahPortal(list) {
    const box = document.getElementById("portalSchoolList");
    const aktifList = (list || []).filter(s => s.status === "AKTIF");
    if (!aktifList.length) {
      box.innerHTML = '<div class="detail-box">Belum ada sekolah aktif. Silakan masuk sebagai Superadmin untuk menambahkan sekolah.</div>';
      return;
    }
    box.innerHTML = aktifList.map(s => `
      <a href="./${s.schoolId}/" class="school-link-card">
        <div>
          <strong style="font-size:14.5px;color:#1e3a8a">${s.namaSekolah}</strong>
          <div style="font-size:11.5px;color:#64748b">Kec. ${s.kecamatan} • Kab. ${s.kabupaten}</div>
        </div>
        <span style="font-weight:800;color:#2563eb;font-size:13px">Masuk →</span>
      </a>
    `).join("");
  }

  async function muatPortalSekolah(forceFresh) {
    const box = document.getElementById("portalSchoolList");
    const CACHE_KEY = "SAGAS_PORTAL_SCHOOLS_V4";
    const cachedRaw = !forceFresh ? localStorage.getItem(CACHE_KEY) : null;
    if (cachedRaw) {
      try { renderKartuSekolahPortal(JSON.parse(cachedRaw)); } catch (e) {}
    } else {
      box.innerHTML = '<div class="detail-box">Memuat daftar sekolah...</div>';
    }
    try {
      const resp = await fetch(API_URL + "?action=getPortalSchools");
      const res = await resp.json();
      if (res.ok && Array.isArray(res.daftarSekolah)) {
        localStorage.setItem(CACHE_KEY, JSON.stringify(res.daftarSekolah));
        renderKartuSekolahPortal(res.daftarSekolah);
      }
    } catch (e) {
      if (!cachedRaw) box.innerHTML = '<div class="detail-box">Gagal memuat daftar sekolah. Klik Segarkan.</div>';
    }
  }

  async function prosesLoginSuperadmin() {
    const p = document.getElementById("superPinInput").value.trim();
    if (!p) return;
    const btn = document.getElementById("btnLoginSuper");
    btn.disabled = true; btn.textContent = "Memeriksa...";
    try {
      const res = await callApi("loginPanelDenganPin", { pin: p, schoolId: "" });
      btn.disabled = false; btn.textContent = "Masuk";
      if (!res.ok || res.akun.role !== "SUPERADMIN") {
        alert(res.pesan || "Hanya PIN Superadmin yang dapat masuk di Portal Utama.");
        return;
      }
      adminPinCache = p; adminState = res;
      localStorage.setItem("SAGAS_PORTAL_SCHOOLS_V4", JSON.stringify(res.daftarSekolah || []));
      document.getElementById("modalLoginSuper").classList.add("hidden");
      document.getElementById("portalScreen").classList.add("hidden");
      document.getElementById("superadminScreen").classList.remove("hidden");
      renderSuperadminDashboard();
    } catch (e) {
      btn.disabled = false; btn.textContent = "Masuk";
      alert("Gagal terhubung ke server.");
    }
  }

  async function refreshSuperadmin() {
    const res = await callApi("loginPanelDenganPin", { pin: adminPinCache, schoolId: "" });
    if (res.ok) {
      adminState = res;
      localStorage.setItem("SAGAS_PORTAL_SCHOOLS_V4", JSON.stringify(res.daftarSekolah || []));
      renderSuperadminDashboard();
    }
  }

  function buildSchoolThinHtml(schoolId, namaSekolah) {
    return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no">
  <title>SAGAS CBT • ${namaSekolah}</title>
  <meta name="theme-color" content="#0f172a">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <link rel="preconnect" href="https://script.google.com">
  <link rel="preconnect" href="https://script.googleusercontent.com">
</head>
<body>
  <div id="sagasAppRoot"></div>
  <script>
    window.SAGAS_CONFIG = {
      apiUrl: "${API_URL}",
      isMasterPortal: false,
      schoolId: "${schoolId}",
      schoolName: "${namaSekolah}"
    };
  <\/script>
  <script src="../sagas-core.js"><\/script>
</body>
</html>`;
  }

  function renderSuperadminDashboard() {
    document.getElementById("linkMasterSheet").href = adminState.masterUrl || "#";
    document.getElementById("lblStatusGeminiKey").textContent = adminState.hasGeminiKey
      ? "Status API Key: ✔ AKTIF (Koreksi Essay Otomatis Siap)"
      : "Status API Key: ⚠ Belum diatur (Masukkan API Key Gemini di bawah)";

    const c = document.getElementById("listSekolahContainer");
    const selMon = document.getElementById("superSelectSchoolMonitor");
    c.innerHTML = ""; selMon.innerHTML = "";

    const list = adminState.daftarSekolah || [];
    if (!list.length) {
      c.innerHTML = '<div class="detail-box">Belum ada sekolah terdaftar.</div>';
      return;
    }

    list.forEach(s => {
      selMon.innerHTML += `<option value="${s.schoolId}">${s.namaSekolah} (${s.schoolId})</option>`;
      const div = document.createElement("div");
      div.className = "detail-box";
      div.style.background = "#fff";
      div.innerHTML = `
        <div>
          <span class="status-chip ${s.status === "AKTIF" ? "chip-green" : "chip-red"}">${s.status}</span>
          <strong style="font-size:14.5px;margin-left:4px">${s.namaSekolah}</strong>
          <div style="font-size:11.5px;color:#64748b;margin-top:3px">
            Folder GitHub: <code>/${s.schoolId}/index.html</code> • Kec. ${s.kecamatan}<br>
            PIN Admin SD: <strong>${s.pinAdmin}</strong> • Kode Keluar: <strong>${s.kodeKeluar}</strong>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:9px">
          <button type="button" class="icon-btn green-icon btn-dl-html">⬇ Unduh index.html</button>
          <button type="button" class="icon-btn grid-icon btn-cp-html">📋 Kode HTML</button>
          <button type="button" class="icon-btn amber-icon btn-ed-sek">✏️ Edit</button>
          <a href="${s.spreadsheetUrl}" target="_blank" class="icon-btn" style="text-decoration:none">📗 Sheets</a>
          <button type="button" class="icon-btn lock-icon btn-del-sek">🗑 Hapus</button>
        </div>
      `;
      div.querySelector(".btn-dl-html").onclick = () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([buildSchoolThinHtml(s.schoolId, s.namaSekolah)], { type: "text/html;charset=utf-8;" }));
        a.download = "index.html"; a.click();
      };
      div.querySelector(".btn-cp-html").onclick = () => {
        document.getElementById("kodeGithubDesc").innerHTML = `Tempel kode ringan (22 baris) ini ke file <code>${s.schoolId}/index.html</code> di GitHub:`;
        document.getElementById("textareaKodeGithub").value = buildSchoolThinHtml(s.schoolId, s.namaSekolah);
        document.getElementById("modalKodeGithub").classList.remove("hidden");
      };
      div.querySelector(".btn-ed-sek").onclick = () => {
        document.getElementById("sekOldId").value = s.schoolId;
        document.getElementById("sekInputId").value = s.schoolId;
        document.getElementById("sekInputNama").value = s.namaSekolah;
        document.getElementById("sekInputKec").value = s.kecamatan;
        document.getElementById("sekInputKab").value = s.kabupaten;
        document.getElementById("sekInputPinAdmin").value = s.pinAdmin;
        document.getElementById("sekInputKodeKeluar").value = s.kodeKeluar;
        document.getElementById("sekInputStatus").value = s.status;
        document.getElementById("btnBatalEditSekolah").classList.remove("hidden");
        document.getElementById("btnSimpanSekolah").textContent = "💾 Simpan Perubahan Sekolah";
        document.getElementById("sekInputId").scrollIntoView({ behavior: "smooth" });
      };
      div.querySelector(".btn-del-sek").onclick = async () => {
        if (!confirm(`Hapus "${s.namaSekolah}" (${s.schoolId}) dari daftar sekolah?`)) return;
        const hapusDrive = confirm("Pindahkan juga file Google Sheets sekolah ini ke Sampah Google Drive?");
        const res = await callApi("hapusProfilSekolah", { pin: adminPinCache, schoolIdTarget: s.schoolId, hapusFileDrive: hapusDrive });
        alert(res.pesan);
        if (res.ok) refreshSuperadmin();
      };
      c.appendChild(div);
    });
  }

  function resetFormSekolah() {
    document.getElementById("sekOldId").value = "";
    document.getElementById("sekInputId").value = "";
    document.getElementById("sekInputNama").value = "";
    document.getElementById("sekInputKec").value = "Bumiayu";
    document.getElementById("sekInputKab").value = "Brebes";
    document.getElementById("sekInputPinAdmin").value = "170845";
    document.getElementById("sekInputKodeKeluar").value = "80808";
    document.getElementById("sekInputStatus").value = "AKTIF";
    document.getElementById("btnBatalEditSekolah").classList.add("hidden");
    document.getElementById("btnSimpanSekolah").textContent = "🏫 Simpan & Buat Database Sekolah";
  }

  async function simpanProfilSekolahBtn() {
    const btn = document.getElementById("btnSimpanSekolah");
    btn.disabled = true; btn.textContent = "Memproses...";
    const res = await callApi("simpanProfilSekolah", {
      pin: adminPinCache,
      payload: {
        oldSchoolId: document.getElementById("sekOldId").value.trim(),
        schoolId: document.getElementById("sekInputId").value.trim().toLowerCase(),
        namaSekolah: document.getElementById("sekInputNama").value.trim(),
        kecamatan: document.getElementById("sekInputKec").value.trim(),
        kabupaten: document.getElementById("sekInputKab").value.trim(),
        pinAdmin: document.getElementById("sekInputPinAdmin").value.trim(),
        kodeKeluar: document.getElementById("sekInputKodeKeluar").value.trim(),
        status: document.getElementById("sekInputStatus").value
      }
    });
    btn.disabled = false;
    alert(res.pesan);
    if (res.ok) { resetFormSekolah(); refreshSuperadmin(); }
  }

  async function muatDetailSekolahSuper() {
    const sId = document.getElementById("superSelectSchoolMonitor").value;
    const box = document.getElementById("superMonitorSummary");
    if (!sId) return;
    box.innerHTML = '<div class="detail-box">Memuat statistik sekolah...</div>';
    const res = await callApi("loginPanelDenganPin", { pin: adminPinCache, schoolId: sId });
    if (!res.ok) return;
    box.innerHTML = `
      <div class="detail-box" style="background:#eff6ff;border-color:#93c5fd">
        <strong>${res.sekolahAktif.namaSekolah}</strong> (<code>/${sId}/</code>)<br>
        Rombel: <strong>${res.rombelList.length}</strong> • Siswa: <strong>${res.siswaList.length}</strong> • TP/LM: <strong>${(res.tpLmList || []).length}</strong> • Paket Soal: <strong>${res.paketList.length}</strong> • Nilai Masuk: <strong>${res.nilaiList.length}</strong>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Peran / Kelas</th><th>Nama Guru / Admin</th><th>PIN Akses</th></tr></thead>
          <tbody>${res.akunList.map(a => `<tr><td>${a.role === "ADMIN_SEKOLAH" ? "Admin Sekolah" : "Guru Kelas " + a.tingkat}</td><td>${a.namaGuru}</td><td><strong>${a.pin}</strong></td></tr>`).join("")}</tbody>
        </table>
      </div>
    `;
  }

  function bindSchoolEvents() {
    document.getElementById("btnSegarkanPublic").onclick = () => muatPublicData(true);
    document.getElementById("rombelSelect").onchange = onRombelChange;
    document.getElementById("siswaSelect").onchange = onSiswaChange;
    document.getElementById("tokenInput").oninput = onTokenInput;
    document.getElementById("btnStart").onclick = cekSebelumMulai;

    document.getElementById("btnOpenAdminModal").onclick = () => {
      document.getElementById("adminPinInput").value = "";
      document.getElementById("modalLoginAdmin").classList.remove("hidden");
      setTimeout(() => document.getElementById("adminPinInput").focus(), 100);
    };
    document.getElementById("adminPinInput").onkeydown = (e) => { if (e.key === "Enter") prosesLoginAdmin(); };
    document.getElementById("btnLoginAdmin").onclick = prosesLoginAdmin;

    document.getElementById("btnKonfMulai").onclick = konfirmasiMulaiUjian;
    document.getElementById("btnGantiNama").onclick = () => document.getElementById("modalGantiNama").classList.remove("hidden");
    document.getElementById("btnYaGantiNama").onclick = kembaliKeLayarUtama;
    document.getElementById("btnBukaGridNomor").onclick = bukaModalNomor;
    document.getElementById("btnLockExit").onclick = () => bukaModalKunci("Keluar dari Ujian", "tutup");
    document.getElementById("btnTutupHasil").onclick = () => bukaModalKunci("Tutup Layar Hasil", "tutup");
    document.getElementById("btnTutupHasilHidden").onclick = () => bukaModalKunci("Tutup Layar Ujian", "tutup");
    document.getElementById("btnPrev").onclick = () => { if (currentIdx > 0) renderSoal(currentIdx - 1); };
    document.getElementById("btnRevPrev").onclick = () => { if (reviewIdx > 0) renderReviewSoal(reviewIdx - 1); };
    document.getElementById("btnRevNext").onclick = () => { if (reviewIdx < activeSoalList.length - 1) renderReviewSoal(reviewIdx + 1); };

    document.getElementById("btnKeluarAdmin").onclick = () => {
      if (forumInterval) clearInterval(forumInterval);
      document.getElementById("adminScreen").classList.add("hidden");
      document.getElementById("startScreen").classList.remove("hidden");
      muatPublicData(false);
    };
    document.getElementById("btnRefreshAdmin").onclick = refreshAdminData;
    document.getElementById("schoolAdminKelasFilter").onchange = renderSemuaTabAdmin;

    document.querySelectorAll("[data-admintab]").forEach(btn => {
      btn.onclick = () => pilihTabAdmin(btn.getAttribute("data-admintab"));
    });

    document.getElementById("filterRombelProgres").onchange = renderAdminProgres;
    document.getElementById("filterTokenProgres").onchange = renderAdminProgres;

    document.getElementById("legerRombelSelect").onchange = muatDataLeger;
    document.getElementById("legerJenisSelect").onchange = muatDataLeger;
    document.getElementById("legerKktp").onchange = muatDataLeger;
    document.getElementById("legerRumus").onchange = muatDataLeger;
    document.getElementById("btnUnduhCsvLeger").onclick = unduhCsvLeger;
    document.getElementById("btnSimpanLegerSheet").onclick = simpanLegerKeSheets;

    document.getElementById("analisisRombelSelect").onchange = onAnalisisRombelChange;
    document.getElementById("analisisTokenUtama").onchange = onAnalisisTokenUtamaChange;
    document.getElementById("analisisTokenRemidi").onchange = renderAnalisisDanGrafik;
    document.getElementById("analisisKktp").onchange = renderAnalisisDanGrafik;
    document.getElementById("analisisRumus").onchange = renderAnalisisDanGrafik;
    document.getElementById("btnUnduhCsvAnalisis").onclick = unduhCsvAnalisis;
    document.getElementById("btnUnduhCsvKisiAnalisis").onclick = unduhCsvAnalisisKisiTp;
    document.getElementById("btnSimpanAnalisisSheet").onclick = simpanAnalisisKeGoogleSheets;

    document.getElementById("btnBuatPaketBaru").onclick = () => bukaEditorPaket(null);
    document.getElementById("btnUnduhTplSoal").onclick = unduhTemplateSoalCsv;
    document.getElementById("fileUploadSoal").onchange = handleUploadTemplateSoal;
    document.getElementById("btnUnduhTplKisi").onclick = unduhTemplateKisiCsv;
    document.getElementById("fileUploadKisi").onchange = handleUploadKisiCsv;
    document.getElementById("editPaketTingkat").onchange = () => {
      isiDropdownReferensiPaket(document.getElementById("editJenisAsesmen").value, document.getElementById("editMapelDasar").value, null);
      renderSelectorTpEditor();
    };
    document.getElementById("editMapelDasar").onchange = () => {
      updatePreviewMapelKelas();
      renderSelectorTpEditor();
    };
    document.getElementById("btnTambahJenis").onclick = tambahJenisAsesmenPrompt;
    document.getElementById("btnTambahMapel").onclick = tambahMapelPrompt;
    document.getElementById("btnHapusKisi").onclick = () => { editorKisiTemp = []; editorSelectedTpSet.clear(); renderPreviewKisi(); renderSelectorTpEditor(); };
    document.getElementById("btnTambahSoal").onclick = () => {
      editorSoalTemp.push({ type: "PG", q: "", img: "", opts: ["", "", "", ""], ans: 0, bobot: 1, rubric: "", kodeTp: "" });
      renderEditorSoalList();
    };
    document.getElementById("btnBatalEditor").onclick = () => document.getElementById("editorPaketBox").classList.add("hidden");
    document.getElementById("btnSimpanPaket").onclick = simpanPaketKeServer;

    ["tpInputTingkat", "tpInputMapel", "tpInputNoLm", "tpInputNoTp"].forEach(id => {
      document.getElementById(id).onchange = updatePreviewKodeTp;
      document.getElementById(id).oninput = updatePreviewKodeTp;
    });
    document.getElementById("btnSimpanTpLm").onclick = simpanTpLmBtn;
    document.getElementById("btnUnduhTplTpLm").onclick = unduhTemplateTpLmCsv;
    document.getElementById("fileUploadTpLm").onchange = handleUploadTpLmCsv;
    document.getElementById("btnEksporTpLm").onclick = eksporBankTpLmCsv;

    document.getElementById("btnBukaModalRombel").onclick = () => document.getElementById("modalBuatRombel").classList.remove("hidden");
    document.getElementById("btnProsesBuatRombel").onclick = prosesBuatRombel;
    document.getElementById("selectKelolaRombel").onchange = muatFormSiswaRombel;
    document.getElementById("btnHapusRombel").onclick = konfirmasiHapusRombel;
    document.getElementById("btnPasteSiswa").onclick = () => {
      document.getElementById("textareaPasteSiswa").value = "";
      document.getElementById("modalPasteSiswa").classList.remove("hidden");
    };
    document.getElementById("btnProsesPasteSiswa").onclick = prosesPasteSiswa;
    document.getElementById("btnUnduhTplSiswa").onclick = unduhTemplateSiswaCsv;
    document.getElementById("fileUploadSiswa").onchange = handleUploadSiswaCsv;
    document.getElementById("btnTambahBarisSiswa").onclick = () => {
      siswaTempList.push({ absen: siswaTempList.length + 1, nama: "" });
      renderListInputSiswa();
    };
    document.getElementById("btnSimpanSiswa").onclick = simpanSiswaKeServer;

    document.getElementById("btnMuatForum").onclick = muatPesanForum;
    document.getElementById("forumTingkatSelect").onchange = muatPesanForum;
    document.getElementById("btnKirimForum").onclick = kirimChatForum;
    document.getElementById("forumInputPesan").onkeydown = (e) => { if (e.key === "Enter") kirimChatForum(); };
    document.getElementById("btnEksekusiSalinForum").onclick = eksekusiSalinForum;

    document.getElementById("btnExportBackupPanel").onclick = () => jalankanExportBackup();
    document.getElementById("fileRestoreBackupPanel").onchange = (ev) => jalankanRestoreBackup(ev);
    document.getElementById("btnSimpanSetSekolah").onclick = simpanPengaturanSekolahBtn;
    document.getElementById("btnTambahGuru").onclick = tambahAkunGuruPrompt;
  }

  async function muatPublicData(forceFresh) {
    const selRombel = document.getElementById("rombelSelect");
    const CACHE_KEY = "SAGAS_PUBLIC_INIT_" + currentSchoolId;
    const cachedRaw = !forceFresh ? localStorage.getItem(CACHE_KEY) : null;

    const applyData = (res) => {
      if (!res.ok) {
        document.getElementById("lblHeaderSekolah").textContent = "Sekolah Tidak Aktif";
        selRombel.innerHTML = `<option value="">${res.pesan}</option>`;
        return;
      }
      publicData = res;
      document.getElementById("lblHeaderSekolah").textContent = `${res.sekolah.namaSekolah} • Kec. ${res.sekolah.kecamatan}`;
      selRombel.innerHTML = res.rombelList.length ? '<option value="">-- Ketuk untuk memilih kelas --</option>' : '<option value="">Belum ada kelas terdaftar</option>';
      res.rombelList.forEach(r => selRombel.innerHTML += `<option value="${r.idRombel}">${r.namaRombel}</option>`);
    };

    if (cachedRaw) {
      try { applyData(JSON.parse(cachedRaw)); } catch (e) {}
    } else {
      selRombel.innerHTML = '<option value="">-- Memuat daftar kelas... --</option>';
      resetLangkah2Dan3();
    }

    try {
      const resp = await fetch(`${API_URL}?action=getPublicInitData&schoolId=${encodeURIComponent(currentSchoolId)}`);
      const res = await resp.json();
      if (res.ok) {
        localStorage.setItem(CACHE_KEY, JSON.stringify(res));
        if (!document.getElementById("rombelSelect").value) applyData(res);
      } else if (!cachedRaw) {
        applyData(res);
      }
    } catch (e) {
      if (!cachedRaw) selRombel.innerHTML = '<option value="">Gagal terhubung ke server</option>';
    }
  }

  function resetLangkah2Dan3() {
    document.getElementById("stepBox1").className = "step-box active-step";
    document.getElementById("stepStatus1").textContent = "Wajib dipilih";
    document.getElementById("stepBox2").className = "step-box locked-step";
    document.getElementById("stepStatus2").textContent = "Terkunci";
    const s = document.getElementById("siswaSelect");
    s.disabled = true; s.innerHTML = '<option value="">-- Pilih kelas dahulu --</option>';
    document.getElementById("stepBox3").className = "step-box locked-step";
    document.getElementById("stepStatus3").textContent = "Terkunci";
    const t = document.getElementById("tokenInput");
    t.disabled = true; t.value = ""; t.placeholder = "PILIH NAMA DAHULU";
    document.getElementById("btnStart").disabled = true;
  }

  function onRombelChange() {
    const idR = document.getElementById("rombelSelect").value;
    if (!idR) { resetLangkah2Dan3(); return; }
    document.getElementById("stepBox1").className = "step-box completed-step";
    document.getElementById("stepStatus1").textContent = "✔ Selesai";
    document.getElementById("stepBox2").className = "step-box active-step";
    document.getElementById("stepStatus2").textContent = "Pilih nama Anda";
    const s = document.getElementById("siswaSelect");
    s.disabled = false;
    const list = publicData.siswaByRombel[idR] || [];
    s.innerHTML = list.length ? '<option value="">-- Ketuk untuk memilih nama --</option>' : '<option value="">Belum ada siswa</option>';
    list.forEach(x => s.innerHTML += `<option value="${x.absen}|${x.nama}">${x.absen}. ${x.nama}</option>`);
    document.getElementById("stepBox3").className = "step-box locked-step";
    document.getElementById("stepStatus3").textContent = "Terkunci";
    const t = document.getElementById("tokenInput");
    t.disabled = true; t.value = ""; document.getElementById("btnStart").disabled = true;
  }

  function onSiswaChange() {
    const val = document.getElementById("siswaSelect").value, t = document.getElementById("tokenInput");
    if (!val) {
      document.getElementById("stepBox2").className = "step-box active-step";
      document.getElementById("stepBox3").className = "step-box locked-step";
      t.disabled = true; t.value = ""; document.getElementById("btnStart").disabled = true; return;
    }
    document.getElementById("stepBox2").className = "step-box completed-step";
    document.getElementById("stepStatus2").textContent = "✔ Selesai";
    document.getElementById("stepBox3").className = "step-box active-step";
    document.getElementById("stepStatus3").textContent = "Isi token";
    t.disabled = false; t.placeholder = "KETIK TOKEN DI SINI"; t.focus(); onTokenInput();
  }

  function onTokenInput() {
    const tok = document.getElementById("tokenInput").value.trim();
    document.getElementById("stepBox3").className = tok ? "step-box completed-step" : "step-box active-step";
    document.getElementById("stepStatus3").textContent = tok ? "✔ Siap mulai" : "Isi token";
    document.getElementById("btnStart").disabled = !tok;
  }

  function getLocalDraftKey(tok) {
    return `SAGAS_DRAFT_${currentSchoolId}_${studentInfo.idRombel}_${studentInfo.absen}_${tok}`;
  }

  async function cekSebelumMulai() {
    const idR = document.getElementById("rombelSelect").value;
    const sVal = document.getElementById("siswaSelect").value;
    const tok = document.getElementById("tokenInput").value.trim().toUpperCase();
    if (!idR || !sVal || !tok) return;
    const rObj = publicData.rombelList.find(x => x.idRombel === idR);
    const [absen, nama] = sVal.split("|");
    studentInfo = { idRombel: idR, tingkat: rObj ? rObj.tingkat : "", namaRombel: rObj ? rObj.namaRombel : "", absen, nama };
    isPreviewMode = false;

    const btn = document.getElementById("btnStart");
    btn.disabled = true; btn.textContent = "Memeriksa Token...";
    try {
      const res = await callApi("mulaiUjianSiswa", { idRombel: idR, tingkat: studentInfo.tingkat, namaRombel: studentInfo.namaRombel, absen, nama, token: tok });
      btn.disabled = false; btn.textContent = "Mulai Mengerjakan →";
      if (!res.ok) { alert(res.pesan); return; }

      activePaket = res.paket;
      validUnlockPins = res.validPins || ["80808"];
      pendingResumeData = res.resumeState || null;

      const localRaw = localStorage.getItem(getLocalDraftKey(tok));
      if (localRaw) {
        try {
          const parsedLoc = JSON.parse(localRaw);
          if (parsedLoc && Array.isArray(parsedLoc.answersByOrig)) {
            pendingResumeData = {
              draftAnswers: parsedLoc.answersByOrig,
              sisaDetik: parsedLoc.sisaDetik || (pendingResumeData ? pendingResumeData.sisaDetik : null)
            };
          }
        } catch (e) {}
      }

      document.getElementById("konfPaket").textContent = `${activePaket.jenisAsesmen} • ${activePaket.mapel} (${activePaket.token})`;
      document.getElementById("konfNama").textContent = nama;
      document.getElementById("konfAbsen").textContent = `${studentInfo.namaRombel} • Absen ${absen}`;
      document.getElementById("konfResumeBanner").innerHTML = pendingResumeData
        ? '<span style="color:#15803d;font-weight:700">🔄 Ditemukan sesi sebelumnya yang belum selesai! Jawaban Anda akan dilanjutkan otomatis.</span>'
        : 'Apakah Anda yakin nama di bawah ini adalah <strong>benar-benar nama Anda</strong>?';
      document.getElementById("btnKonfMulai").textContent = pendingResumeData ? "Lanjutkan Mengerjakan →" : "Ya, Mulai Ujian";
      document.getElementById("modalKonfirmasiNama").classList.remove("hidden");
    } catch (e) {
      btn.disabled = false; btn.textContent = "Mulai Mengerjakan →";
      alert("Gagal terhubung ke server.");
    }
  }

  function mulaiPreviewPaketGuru(idx) {
    const p = adminState.paketList[idx];
    if (!p || !p.soal || !p.soal.length) { alert("Paket soal masih kosong."); return; }
    isPreviewMode = true;
    activePaket = p;
    pendingResumeData = null;
    studentInfo = { idRombel: "PREVIEW", tingkat: p.tingkat, namaRombel: "Mode Pratinjau Guru", absen: "0", nama: adminState.akun.namaGuru };
    document.getElementById("adminScreen").classList.add("hidden");
    konfirmasiMulaiUjian();
  }

  function konfirmasiMulaiUjian() {
    document.getElementById("modalKonfirmasiNama").classList.add("hidden");
    activeSoalList = activePaket.soal.map((item, idx) => Object.assign({}, item, { origIndex: idx }));
    if (activePaket.acakSoal === "YA" && !pendingResumeData && !isPreviewMode) {
      for (let i = activeSoalList.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [activeSoalList[i], activeSoalList[j]] = [activeSoalList[j], activeSoalList[i]];
      }
    }

    userAnswers = new Array(activeSoalList.length).fill(null);
    let firstUnanswered = 0;

    if (pendingResumeData && Array.isArray(pendingResumeData.draftAnswers)) {
      activeSoalList.forEach((item, idx) => {
        const savedVal = pendingResumeData.draftAnswers[item.origIndex];
        if (savedVal !== undefined && savedVal !== null) userAnswers[idx] = savedVal;
      });
      const idxUn = userAnswers.findIndex(v => !isQuestionAnswered(v));
      if (idxUn >= 0) firstUnanswered = idxUn;
    }

    currentIdx = firstUnanswered;
    reviewIdx = 0;
    violationCount = 0;
    examLockActive = !isPreviewMode;
    intentionalExit = false;

    const durasiDetik = (pendingResumeData && pendingResumeData.sisaDetik > 0)
      ? pendingResumeData.sisaDetik
      : Number(activePaket.durasiMenit || 0) * 60;
    mulaiTimerUjian(durasiDetik);

    if (!isPreviewMode) {
      const el = document.documentElement;
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      history.pushState({ ujian: true }, "", location.href);
    }

    document.getElementById("lblStudentName").textContent = isPreviewMode ? "👁 PRATINJAU GURU" : `${studentInfo.absen}. ${studentInfo.nama}`;
    document.getElementById("lblPacketInfo").textContent = `${studentInfo.namaRombel} • ${activePaket.mapel} (${activePaket.token})`;
    document.getElementById("startScreen").classList.add("hidden");
    document.getElementById("resultScreen").classList.add("hidden");
    document.getElementById("examScreen").classList.remove("hidden");
    document.getElementById("bottomNav").classList.remove("hidden");
    renderSoal(currentIdx);
  }

  function mulaiTimerUjian(totalDetik) {
    if (examTimerInterval) clearInterval(examTimerInterval);
    const pill = document.getElementById("timerDisplay");
    if (!totalDetik || totalDetik <= 0) { pill.classList.add("hidden"); sisaDetikUjian = 0; return; }
    sisaDetikUjian = totalDetik;
    pill.classList.remove("hidden", "danger");
    const tick = () => {
      const m = Math.floor(Math.max(0, sisaDetikUjian) / 60), s = Math.max(0, sisaDetikUjian) % 60;
      pill.textContent = `⏱ ${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      if (sisaDetikUjian <= 120) pill.classList.add("danger");
    };
    tick();
    examTimerInterval = setInterval(() => {
      sisaDetikUjian--; tick();
      if (sisaDetikUjian <= 0) {
        clearInterval(examTimerInterval);
        if (!isPreviewMode) {
          alert("Waktu habis! Jawaban otomatis dikirim.");
          kirimJawabanSiswa(true);
        }
      }
    }, 1000);
  }

  function kembaliKeLayarUtama() {
    intentionalExit = true; examLockActive = false;
    if (examTimerInterval) clearInterval(examTimerInterval);
    document.getElementById("modalGantiNama").classList.add("hidden");
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    document.getElementById("examScreen").classList.add("hidden");
    document.getElementById("bottomNav").classList.add("hidden");
    if (isPreviewMode) {
      isPreviewMode = false;
      document.getElementById("adminScreen").classList.remove("hidden");
    } else {
      document.getElementById("startScreen").classList.remove("hidden");
      document.getElementById("siswaSelect").value = "";
      onSiswaChange();
    }
  }

  document.addEventListener("fullscreenchange", () => {
    if (examLockActive && !intentionalExit && !document.fullscreenElement) {
      violationCount++; scheduleProgresSync(true);
      bukaModalKunci("Peringatan: Layar Penuh Ditutup!", "peringatan");
    }
  });
  window.addEventListener("beforeunload", e => { if (examLockActive && !intentionalExit) { e.preventDefault(); e.returnValue = ""; } });
  window.addEventListener("popstate", () => {
    if (examLockActive && !intentionalExit) {
      history.pushState({ ujian: true }, "", location.href);
      bukaModalKunci("Tombol Kembali Dikunci", "peringatan");
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (examLockActive && !intentionalExit && document.hidden) {
      violationCount++; scheduleProgresSync(true);
      bukaModalKunci("Peringatan: Terdeteksi Pindah Tab!", "peringatan");
    }
  });

  function bukaModalKunci(judul, mode) {
    if (isPreviewMode) { kembaliKeLayarUtama(); return; }
    document.getElementById("lockTitle").textContent = judul;
    document.getElementById("lockPinInput").value = "";
    const r = document.getElementById("btnLockResume"), v = document.getElementById("btnLockVerify");
    if (mode === "peringatan") {
      document.getElementById("lockDesc").textContent = "Siswa dilarang pindah tab atau keluar sebelum mengirim jawaban! Minta guru memasukkan Kode Keluar.";
      r.classList.add("hidden");
      document.getElementById("lockActionsGrid").style.gridTemplateColumns = "1fr";
      v.textContent = "Buka Kunci dengan Kode Guru";
      v.onclick = () => {
        if (!validUnlockPins.includes(document.getElementById("lockPinInput").value.trim())) { alert("Kode salah!"); return; }
        document.getElementById("modalLockScreen").classList.add("hidden");
        if (examLockActive && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      };
    } else {
      document.getElementById("lockDesc").textContent = "Masukkan Kode Keluar untuk menutup layar ujian.";
      r.classList.remove("hidden");
      document.getElementById("lockActionsGrid").style.gridTemplateColumns = "1fr 1fr";
      v.textContent = "Keluar Ujian";
      v.onclick = () => {
        if (!validUnlockPins.includes(document.getElementById("lockPinInput").value.trim())) { alert("Kode salah!"); return; }
        intentionalExit = true; examLockActive = false;
        if (examTimerInterval) clearInterval(examTimerInterval);
        document.getElementById("modalLockScreen").classList.add("hidden");
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        document.getElementById("examScreen").classList.add("hidden");
        document.getElementById("resultScreen").classList.add("hidden");
        document.getElementById("bottomNav").classList.add("hidden");
        document.getElementById("startScreen").classList.remove("hidden");
        document.getElementById("rombelSelect").value = "";
        resetLangkah2Dan3();
      };
    }
    document.getElementById("modalLockScreen").classList.remove("hidden");
  }

  document.addEventListener("DOMContentLoaded", () => {
    const btnRes = document.getElementById("btnLockResume");
    if (btnRes) btnRes.onclick = () => {
      document.getElementById("modalLockScreen").classList.add("hidden");
      if (examLockActive && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    };
  });

  function isQuestionAnswered(ans) {
    if (ans === null || ans === undefined) return false;
    if (Array.isArray(ans)) return ans.length > 0;
    if (typeof ans === "string") return ans.trim().length > 0;
    return true;
  }

  function getAnswersByOrigArray() {
    const arr = new Array(activeSoalList.length).fill(null);
    activeSoalList.forEach((it, idx) => { arr[it.origIndex] = userAnswers[idx]; });
    return arr;
  }

  function scheduleProgresSync(immediate) {
    if (isPreviewMode || !activePaket || !studentInfo.absen) return;
    const answersByOrig = getAnswersByOrigArray();
    try {
      localStorage.setItem(getLocalDraftKey(activePaket.token), JSON.stringify({
        answersByOrig,
        sisaDetik: sisaDetikUjian
      }));
    } catch (e) {}

    if (progresDebounceTimer) clearTimeout(progresDebounceTimer);
    const run = () => {
      const terjawab = userAnswers.filter(isQuestionAnswered).length;
      callApi("updateProgresSiswa", {
        info: {
          idRombel: studentInfo.idRombel,
          tingkat: studentInfo.tingkat,
          namaRombel: studentInfo.namaRombel,
          absen: studentInfo.absen,
          nama: studentInfo.nama,
          token: activePaket.token,
          jenisAsesmen: activePaket.jenisAsesmen,
          namaPaket: activePaket.namaPaket,
          status: `Mengerjakan (${currentIdx + 1}/${activeSoalList.length})`,
          terjawab,
          totalSoal: activeSoalList.length,
          pelanggaran: violationCount,
          draftAnswers: answersByOrig,
          sisaDetik: sisaDetikUjian
        }
      }).catch(() => {});
    };

    if (immediate) run();
    else progresDebounceTimer = setTimeout(run, 3000);
  }

  function updateExamProgressHeader() {
    const total = activeSoalList.length;
    const terjawab = userAnswers.filter(isQuestionAnswered).length;
    document.getElementById("badgeGridCount").textContent = `${terjawab}/${total}`;
    document.getElementById("txtSudah").textContent = `✔ Sudah dijawab: ${terjawab}`;
    document.getElementById("txtBelum").textContent = `✖ Belum dijawab: ${total - terjawab}`;
    document.getElementById("progressBar").style.width = `${(terjawab / total) * 100}%`;
  }

  function renderSoal(idx) {
    currentIdx = idx;
    const total = activeSoalList.length;
    const item = activeSoalList[idx];
    const tipe = item.type || "PG";
    const uAns = userAnswers[idx];
    const sudah = isQuestionAnswered(uAns);

    let html = `
      <div class="q-header">
        <div>
          <span class="q-pill">Soal ${idx + 1} / ${total}</span>
          <span class="q-type-badge">${TIPE_LABELS[tipe] || tipe}</span>
        </div>
        <span class="q-status ${sudah ? "answered" : "unanswered"}">${sudah ? "✔ Sudah Dijawab" : "✖ Belum Dijawab"}</span>
      </div>
      <div class="q-text">${item.q}</div>
    `;

    if (item.img) {
      html += `<div class="q-img-wrap"><img src="${item.img}" onerror="this.parentElement.style.display='none'"></div>`;
    }

    if (tipe === "PG") {
      (item.opts || []).forEach((opt, j) => {
        if (!opt && j > 3) return;
        html += `<button type="button" class="option-btn ${uAns === j ? "selected" : ""}" data-pgopt="${j}">
          <span class="option-letter">${HURUF[j]}</span><span>${opt}</span>
        </button>`;
      });
    } else if (tipe === "MCMA") {
      const selArr = Array.isArray(uAns) ? uAns : [];
      html += `<div style="font-size:12px;font-weight:700;color:#1d4ed8;margin-bottom:8px">☑ Pilih lebih dari satu jawaban yang benar (hati-hati, jika ada 1 pilihan salah maka skor 0):</div>`;
      (item.opts || []).forEach((opt, j) => {
        if (!opt && j > 3) return;
        const checked = selArr.includes(j);
        html += `<button type="button" class="option-btn ${checked ? "selected" : ""}" data-mcmaopt="${j}">
          <span class="option-letter">${checked ? "☑" : "☐"}</span><span><strong>${HURUF[j]}.</strong> ${opt}</span>
        </button>`;
      });
    } else if (tipe === "BS") {
      html += `
        <div class="bs-grid">
          <button type="button" class="bs-btn ${uAns === 0 ? "selected-true" : ""}" data-bsopt="0">✔ BENAR</button>
          <button type="button" class="bs-btn ${uAns === 1 ? "selected-false" : ""}" data-bsopt="1">✖ SALAH</button>
        </div>
      `;
    } else if (tipe === "ISIAN") {
      html += `
        <label class="field-label">Ketik Jawaban Singkat Anda (1–3 kata):</label>
        <input type="text" id="inputJawabanTeks" value="${String(uAns || "").replace(/"/g, "&quot;")}" placeholder="Tulis jawaban singkat di sini...">
      `;
    } else if (tipe === "ESSAY" || tipe === "POLL") {
      const lbl = tipe === "POLL" ? "Tulis Pendapat / Refleksi Anda (Tanpa Skor):" : "Tulis Jawaban Uraian Anda Secara Lengkap:";
      html += `
        <label class="field-label">${lbl}</label>
        <textarea id="inputJawabanTeks" rows="5" placeholder="Ketik jawaban Anda di sini...">${String(uAns || "")}</textarea>
      `;
    }

    const card = document.getElementById("questionCard");
    card.innerHTML = html;

    card.querySelectorAll("[data-pgopt]").forEach(b => {
      b.onclick = () => {
        userAnswers[currentIdx] = Number(b.getAttribute("data-pgopt"));
        renderSoal(currentIdx);
        scheduleProgresSync(false);
      };
    });
    card.querySelectorAll("[data-mcmaopt]").forEach(b => {
      b.onclick = () => {
        const optIdx = Number(b.getAttribute("data-mcmaopt"));
        let arr = Array.isArray(userAnswers[currentIdx]) ? [...userAnswers[currentIdx]] : [];
        if (arr.includes(optIdx)) arr = arr.filter(x => x !== optIdx);
        else arr.push(optIdx);
        userAnswers[currentIdx] = arr.sort();
        renderSoal(currentIdx);
        scheduleProgresSync(false);
      };
    });
    card.querySelectorAll("[data-bsopt]").forEach(b => {
      b.onclick = () => {
        userAnswers[currentIdx] = Number(b.getAttribute("data-bsopt"));
        renderSoal(currentIdx);
        scheduleProgresSync(false);
      };
    });
    const txtEl = document.getElementById("inputJawabanTeks");
    if (txtEl) {
      txtEl.oninput = () => {
        userAnswers[currentIdx] = txtEl.value;
        updateExamProgressHeader();
        scheduleProgresSync(false);
      };
    }

    document.getElementById("btnPrev").disabled = (idx === 0);
    const btnNext = document.getElementById("btnNext");
    btnNext.disabled = false;
    if (idx === total - 1) {
      btnNext.textContent = isPreviewMode ? "Selesai Pratinjau ✓" : "Kirim Jawaban ✓";
      btnNext.className = "btn-finish";
      btnNext.onclick = () => kirimJawabanSiswa(false);
    } else {
      btnNext.textContent = "Lanjutkan →";
      btnNext.className = "btn-next";
      btnNext.onclick = () => renderSoal(currentIdx + 1);
    }

    updateExamProgressHeader();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function bukaModalNomor() {
    const sList = [], bList = [], g = document.getElementById("modalNumGrid");
    g.innerHTML = "";
    userAnswers.forEach((a, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = i + 1;
      if (isQuestionAnswered(a)) {
        sList.push(i + 1);
        b.className = "num-btn num-answered" + (i === currentIdx ? " num-current" : "");
      } else {
        bList.push(i + 1);
        b.className = "num-btn num-unanswered" + (i === currentIdx ? " num-current" : "");
      }
      b.onclick = () => { document.getElementById("modalDetailNomor").classList.add("hidden"); renderSoal(i); };
      g.appendChild(b);
    });
    document.getElementById("detailSudahText").textContent = `✔ Sudah dijawab (${sList.length}): ${sList.join(", ") || "-"}`;
    document.getElementById("detailBelumText").textContent = `✖ Belum dijawab (${bList.length}): ${bList.join(", ") || "Semua selesai!"}`;
    document.getElementById("modalDetailNomor").classList.remove("hidden");
  }

  async function kirimJawabanSiswa(force) {
    if (isPreviewMode) {
      alert("Pratinjau selesai! Kembali ke panel guru.");
      kembaliKeLayarUtama();
      return;
    }
    if (!force) {
      const belum = [];
      userAnswers.forEach((a, i) => { if (!isQuestionAnswered(a)) belum.push(i + 1); });
      if (belum.length) {
        alert(`Masih ada ${belum.length} soal belum dijawab (Nomor: ${belum.join(", ")}).`);
        bukaModalNomor();
        return;
      }
    }
    if (examTimerInterval) clearInterval(examTimerInterval);
    if (progresDebounceTimer) clearTimeout(progresDebounceTimer);

    const btnNext = document.getElementById("btnNext");
    btnNext.disabled = true;
    btnNext.textContent = "Mengoreksi & Mengirim...";
    examLockActive = false;

    const answersByOrig = getAnswersByOrigArray();

    document.getElementById("examScreen").classList.add("hidden");
    document.getElementById("bottomNav").classList.add("hidden");
    document.getElementById("resultScreen").classList.remove("hidden");
    document.getElementById("resHeaderStudent").textContent = `${studentInfo.namaRombel} • ${studentInfo.absen}. ${studentInfo.nama}`;
    document.getElementById("resFinalScore").textContent = "⏳";
    document.getElementById("resCorrectWrong").textContent = "Sedang mengoreksi (termasuk AI)...";
    document.getElementById("resSaveMsg").textContent = "Mohon tunggu sebentar, jangan tutup layar...";

    try {
      const res = await callApi("simpanNilai", {
        data: {
          idRombel: studentInfo.idRombel,
          tingkat: studentInfo.tingkat,
          namaRombel: studentInfo.namaRombel,
          token: activePaket.token,
          jenisAsesmen: activePaket.jenisAsesmen,
          mapel: activePaket.mapel,
          namaPaket: activePaket.namaPaket,
          absen: studentInfo.absen,
          nama: studentInfo.nama,
          totalSoal: activeSoalList.length,
          pelanggaran: violationCount,
          answersByOrig
        }
      });

      localStorage.removeItem(getLocalDraftKey(activePaket.token));
      lastEvaluations = res.evaluations || [];

      if (activePaket.tampilNilai === "TIDAK") {
        document.getElementById("resFinalScore").textContent = "✔";
        document.getElementById("resCorrectWrong").textContent = "Jawaban Terkirim";
        document.getElementById("reviewWrapper").classList.add("hidden");
        document.getElementById("hiddenScoreNotice").classList.remove("hidden");
      } else {
        document.getElementById("resFinalScore").textContent = res.nilai ?? 0;
        document.getElementById("resCorrectWrong").textContent = `Poin Diperoleh: ${res.totalEarned ?? 0} dari ${res.totalMaxPoints ?? 0}`;
        document.getElementById("reviewWrapper").classList.remove("hidden");
        document.getElementById("hiddenScoreNotice").classList.add("hidden");
        renderReviewSoal(0);
      }
      document.getElementById("resSaveMsg").textContent = "✔ Nilai & hasil koreksi berhasil tersimpan ke server guru.";
    } catch (e) {
      document.getElementById("resSaveMsg").textContent = "⚠ Gagal tersimpan otomatis. Tunjukkan layar ini ke guru.";
    }
  }

  function renderReviewSoal(idx) {
    reviewIdx = idx;
    const total = activeSoalList.length;
    const item = activeSoalList[idx];
    const tipe = item.type || "PG";
    const ev = lastEvaluations[item.origIndex] || { earned: 0, maxPoints: item.bobot, ratio: 0, feedback: "" };
    const isOk = tipe === "POLL" || ev.ratio >= 0.75;

    const g = document.getElementById("reviewNumGrid");
    g.innerHTML = "";
    activeSoalList.forEach((it, i) => {
      const eItem = lastEvaluations[it.origIndex] || { ratio: 0 };
      const b = document.createElement("button");
      b.type = "button"; b.textContent = i + 1;
      const okClass = (it.type === "POLL" || eItem.ratio >= 0.75) ? "num-answered" : "num-unanswered";
      b.className = `num-btn ${okClass}` + (i === idx ? " num-current" : "");
      b.onclick = () => renderReviewSoal(i);
      g.appendChild(b);
    });

    let html = `
      <div class="q-header">
        <div><span class="q-pill">Soal ${idx + 1} / ${total}</span> <span class="q-type-badge">${TIPE_LABELS[tipe]}</span></div>
        <span class="q-status ${isOk ? "answered" : "unanswered"}">${tipe === "POLL" ? "Refleksi" : `Poin: ${ev.earned}/${ev.maxPoints}`}</span>
      </div>
      <div class="q-text">${item.q}</div>
    `;

    if (tipe === "PG") {
      const uAns = userAnswers[idx];
      (item.opts || []).forEach((o, j) => {
        if (!o && j > 3) return;
        let cls = "review-opt", bdg = "";
        if (j === Number(item.ans)) { cls += " key-correct"; bdg = `<span class="tag-pill ok">${j === uAns ? "✔ Jawabanmu" : "✔ Kunci"}</span>`; }
        else if (j === uAns) { cls += " user-wrong"; bdg = `<span class="tag-pill err">✖ Jawabanmu</span>`; }
        html += `<div class="${cls}"><span><strong>${HURUF[j]}.</strong> ${o}</span>${bdg}</div>`;
      });
    } else if (tipe === "MCMA") {
      const keyArr = Array.isArray(item.ans) ? item.ans.map(Number) : [];
      const uArr = Array.isArray(userAnswers[idx]) ? userAnswers[idx].map(Number) : [];
      (item.opts || []).forEach((o, j) => {
        if (!o && j > 3) return;
        const inKey = keyArr.includes(j), inUser = uArr.includes(j);
        let cls = "review-opt", bdg = "";
        if (inKey) { cls += " key-correct"; bdg = `<span class="tag-pill ok">${inUser ? "✔ Dipilih & Benar" : "✔ Kunci"}</span>`; }
        else if (inUser) { cls += " user-wrong"; bdg = `<span class="tag-pill err">✖ Salah (Pengecoh)</span>`; }
        html += `<div class="${cls}"><span><strong>${HURUF[j]}.</strong> ${o}</span>${bdg}</div>`;
      });
    } else if (tipe === "BS") {
      const labels = ["BENAR", "SALAH"];
      const uAns = userAnswers[idx];
      labels.forEach((lbl, j) => {
        let cls = "review-opt", bdg = "";
        if (j === Number(item.ans)) { cls += " key-correct"; bdg = `<span class="tag-pill ok">✔ Kunci</span>`; }
        else if (j === uAns) { cls += " user-wrong"; bdg = `<span class="tag-pill err">✖ Jawabanmu</span>`; }
        html += `<div class="${cls}"><span><strong>${lbl}</strong></span>${bdg}</div>`;
      });
    } else {
      html += `
        <div class="detail-box"><strong>Jawabanmu:</strong><br>${String(userAnswers[idx] || "-")}</div>
        ${tipe !== "POLL" ? `<div class="detail-box" style="background:#dcfce7;border-color:#86efac"><strong>Kunci / Pedoman Guru:</strong><br>${item.ans || "-"}</div>` : ""}
      `;
    }

    if (ev.feedback) {
      html += `<div class="detail-box" style="background:#eff6ff;border-color:#93c5fd;margin-top:8px"><strong>Catatan Koreksi:</strong> ${ev.feedback}</div>`;
    }

    document.getElementById("reviewCard").innerHTML = html;
    document.getElementById("btnRevPrev").disabled = idx === 0;
    document.getElementById("btnRevNext").disabled = idx === total - 1;
  }

  // ==================== PANEL GURU & ADMIN SEKOLAH ====================
  async function prosesLoginAdmin() {
    const p = document.getElementById("adminPinInput").value.trim();
    if (!p) return;
    adminPinCache = p;
    const btn = document.getElementById("btnLoginAdmin");
    btn.disabled = true; btn.textContent = "Memeriksa...";
    try {
      const res = await callApi("loginPanelDenganPin", { pin: p });
      btn.disabled = false; btn.textContent = "Masuk";
      if (!res.ok) { alert(res.pesan); return; }
      document.getElementById("modalLoginAdmin").classList.add("hidden");
      adminState = res;
      bukaDashboardAdmin();
    } catch (e) {
      btn.disabled = false; btn.textContent = "Masuk";
      alert("Gagal terhubung ke server.");
    }
  }

  async function refreshAdminData() {
    const res = await callApi("loginPanelDenganPin", { pin: adminPinCache });
    if (res.ok) { adminState = res; renderSemuaTabAdmin(); muatPublicData(false); }
  }

  function bukaDashboardAdmin() {
    const a = adminState.akun, isAdm = a.role === "ADMIN_SEKOLAH";
    document.getElementById("startScreen").classList.add("hidden");
    document.getElementById("adminScreen").classList.remove("hidden");
    document.getElementById("adminRoleBadge").textContent = isAdm ? "ADMIN SEKOLAH (KELAS 1–6)" : `PANEL GURU KELAS ${a.tingkat}`;
    document.getElementById("schoolAdminFilterBox").classList.toggle("hidden", !isAdm);
    document.getElementById("boxPengaturanSekolah").classList.toggle("hidden", !isAdm);
    document.getElementById("btnTambahGuru").classList.toggle("hidden", !isAdm);
    document.getElementById("forumPilihJenjangWrap").classList.toggle("hidden", !isAdm);
    document.getElementById("wrapTingkatRombelBaru").classList.toggle("hidden", !isAdm);
    document.getElementById("editorPilihTingkatWrap").classList.toggle("hidden", !isAdm);

    document.getElementById("adminHeaderName").textContent = a.namaGuru;
    document.getElementById("adminHeaderSub").textContent = `${adminState.sekolahAktif.namaSekolah} • Kec. ${adminState.sekolahAktif.kecamatan}`;
    renderSemuaTabAdmin();
  }

  function pilihTabAdmin(tab) {
    if (forumInterval) clearInterval(forumInterval);
    ["progres", "leger", "analisis", "soal", "tplm", "rombel", "forum", "pengaturan"].forEach(t => {
      const c = t.charAt(0).toUpperCase() + t.slice(1);
      document.getElementById("adminTab" + c).classList.add("hidden");
    });
    document.querySelectorAll("[data-admintab]").forEach(b => b.classList.toggle("active", b.getAttribute("data-admintab") === tab));
    const cA = tab.charAt(0).toUpperCase() + tab.slice(1);
    document.getElementById("adminTab" + cA).classList.remove("hidden");
    if (tab === "leger") muatDataLeger();
    if (tab === "analisis") renderAnalisisDanGrafik();
    if (tab === "forum") { muatPesanForum(); forumInterval = setInterval(muatPesanForum, 12000); }
  }

  function getTingkatFilterAdmin() {
    if (adminState.akun.role === "ADMIN_SEKOLAH") return document.getElementById("schoolAdminKelasFilter").value;
    return adminState.akun.tingkat;
  }

  function renderSemuaTabAdmin() {
    document.getElementById("linkSpreadsheetLeger").href = adminState.sekolahAktif.sheetUrl;
    isiFilterProgres(); renderAdminProgres(); siapkanFilterLeger(); siapkanFilterAnalisis();
    renderDaftarPaketSoal(); renderTabTpLm(); renderDropdownKelolaRombel();
    isiDropdownShareForum(); renderPengaturanSekolahDanAkun();
  }

  function isiFilterProgres() {
    const tgk = getTingkatFilterAdmin();
    const sR = document.getElementById("filterRombelProgres");
    sR.innerHTML = '<option value="ALL">Semua Rombel</option>';
    adminState.rombelList.filter(r => tgk === "ALL" || r.tingkat === tgk).forEach(r => sR.innerHTML += `<option value="${r.idRombel}">${r.namaRombel}</option>`);

    const sT = document.getElementById("filterTokenProgres");
    const pkts = adminState.paketList.filter(p => tgk === "ALL" || p.tingkat === tgk);
    sT.innerHTML = "";
    pkts.forEach(p => sT.innerHTML += `<option value="${p.token}">${p.token} (${p.mapel})</option>`);
    sT.innerHTML += '<option value="ALL">-- Tampilkan Semua Token --</option>';

    const activePkts = pkts.filter(p => p.status === "AKTIF");
    if (activePkts.length > 0) {
      sT.value = activePkts[activePkts.length - 1].token;
    } else if (pkts.length > 0) {
      sT.value = pkts[pkts.length - 1].token;
    } else {
      sT.value = "ALL";
    }
  }

  function renderAdminProgres() {
    const tgk = getTingkatFilterAdmin();
    const rmb = document.getElementById("filterRombelProgres").value;
    const tok = document.getElementById("filterTokenProgres").value;
    const tbody = document.getElementById("tbodyProgres");
    tbody.innerHTML = "";

    const list = adminState.siswaList.filter(s => (tgk === "ALL" || s.tingkat === tgk) && (rmb === "ALL" || s.idRombel === rmb));
    let b = 0, m = 0, sl = 0;

    list.forEach(s => {
      const rObj = adminState.rombelList.find(r => r.idRombel === s.idRombel);
      const nR = rObj ? rObj.namaRombel : `Kls ${s.tingkat}`;
      const mt = adminState.progresList.filter(p => p.idRombel === s.idRombel && Number(p.absen) === Number(s.absen) && (tok === "ALL" || p.token === tok));

      if (!mt.length) {
        b++;
        tbody.innerHTML += `<tr><td><strong>${nR}</strong></td><td>${s.absen}</td><td>${s.nama}</td><td><span class="status-chip chip-gray">Belum Mulai</span></td><td>-</td></tr>`;
      } else {
        if (mt.some(x => x.status.startsWith("SELESAI"))) sl++; else m++;
        const stH = mt.map(x => `<div><span class="status-chip ${x.status.startsWith("SELESAI") ? "chip-green" : "chip-blue"}">[${x.token}] ${x.status}</span>${x.pelanggaran > 0 ? ` <span class="status-chip chip-red">⚠ ${x.pelanggaran}x</span>` : ""}</div>`).join("");
        const akH = mt.map(x => `<button type="button" class="icon-btn lock-icon" style="padding:3px 6px;font-size:10px" data-resetrow="${x.rowIndex}" data-resetnama="${s.nama}" data-resettok="${x.token}">Reset ${x.token}</button>`).join("<br>");
        tbody.innerHTML += `<tr><td><strong>${nR}</strong></td><td>${s.absen}</td><td>${s.nama}</td><td>${stH}</td><td>${akH}</td></tr>`;
      }
    });

    tbody.querySelectorAll("[data-resetrow]").forEach(btn => {
      btn.onclick = async () => {
        const rIdx = Number(btn.getAttribute("data-resetrow"));
        const nm = btn.getAttribute("data-resetnama");
        const tk = btn.getAttribute("data-resettok");
        if (!confirm(`Reset status "${nm}" pada token ${tk}?`)) return;
        const res = await callApi("resetProgresSiswaAdmin", { pin: adminPinCache, rowIndex: rIdx });
        alert(res.pesan); refreshAdminData();
      };
    });

    document.getElementById("kpiProgresBox").innerHTML = `
      <div class="kpi-box"><strong>${list.length}</strong><span>Total</span></div>
      <div class="kpi-box"><strong style="color:#15803d">${sl}</strong><span>Selesai</span></div>
      <div class="kpi-box"><strong style="color:#1d4ed8">${m}</strong><span>Mengerjakan</span></div>
      <div class="kpi-box"><strong style="color:#64748b">${b}</strong><span>Belum</span></div>
    `;
  }

  function siapkanFilterLeger() {
    const tgk = getTingkatFilterAdmin(), sR = document.getElementById("legerRombelSelect");
    sR.innerHTML = "";
    adminState.rombelList.filter(r => tgk === "ALL" || r.tingkat === tgk).forEach(r => sR.innerHTML += `<option value="${r.idRombel}">${r.namaRombel}</option>`);
    const sJ = document.getElementById("legerJenisSelect");
    sJ.innerHTML = '<option value="ALL">Semua Jenis Asesmen</option>';
    (adminState.jenisAsesmenList || []).forEach(j => sJ.innerHTML += `<option value="${j.nama}">${j.nama}</option>`);
  }

  async function muatDataLeger() {
    const idRombel = document.getElementById("legerRombelSelect").value;
    if (!idRombel) return;
    document.getElementById("legerInfoBanner").textContent = "Menyusun leger...";
    const res = await callApi("getLegerNilaiRombel", {
      pin: adminPinCache,
      params: {
        idRombel,
        jenisAsesmen: document.getElementById("legerJenisSelect").value,
        kktp: Number(document.getElementById("legerKktp").value) || 75,
        rumus: document.getElementById("legerRumus").value
      }
    });
    if (!res.ok) return;
    lastLegerComputed = res;
    const l = res.leger, sek = res.sekolah;
    document.getElementById("legerInfoBanner").innerHTML = `<strong>${sek.namaSekolah}</strong> • <strong>${l.namaRombel}</strong> • ${l.jenisAsesmen} • KKTP: ${l.kktp}`;
    document.getElementById("printLegerSekolah").textContent = `LEGER NILAI — ${sek.namaSekolah.toUpperCase()}`;
    document.getElementById("printLegerSub").textContent = `${l.namaRombel} • ${l.jenisAsesmen} • Sem ${sek.semester} • TA ${sek.tahunAjaran}`;
    document.getElementById("sigNamaSekolah").textContent = sek.namaSekolah;
    document.getElementById("sigKepalaSekolah").textContent = sek.kepalaSekolah || "........................";
    document.getElementById("sigNipKepala").textContent = sek.nipKepalaSekolah || "....................";
    document.getElementById("sigNamaRombel").textContent = l.namaRombel;
    document.getElementById("sigWaliKelas").textContent = res.waliKelas.nama;
    document.getElementById("sigNipWali").textContent = res.waliKelas.nip || "....................";

    if (!l.mapelColumns.length) {
      document.getElementById("legerTableWrap").innerHTML = '<div class="detail-box">Belum ada nilai pada jenis asesmen ini.</div>';
      return;
    }
    const thM = l.mapelColumns.map(m => `<th style="text-align:center">${m}</th>`).join("");
    const tb = l.rows.map(r => {
      const tds = l.mapelColumns.map(m => {
        const v = r.nilaiPerMapel[m];
        return v === null ? '<td style="text-align:center;color:#94a3b8">-</td>' : `<td style="text-align:center;font-weight:700;color:${v >= l.kktp ? "#15803d" : "#dc2626"}">${v}</td>`;
      }).join("");
      return `<tr><td style="text-align:center">${r.absen}</td><td><strong>${r.nama}</strong></td>${tds}<td style="text-align:center;font-weight:800">${r.jumlahMapelTerisi ? r.jumlahNilai : "-"}</td><td style="text-align:center;font-weight:800;color:#1d4ed8">${r.jumlahMapelTerisi ? r.rataRata : "-"}</td><td style="text-align:center;font-weight:800">${r.peringkat}</td><td style="text-align:center">${r.tuntasCount}/${l.mapelColumns.length}</td></tr>`;
    }).join("");
    document.getElementById("legerTableWrap").innerHTML = `<table><thead><tr><th>Abs</th><th>Nama Siswa</th>${thM}<th>Jumlah</th><th>Rata2</th><th>Rank</th><th>Tuntas</th></tr></thead><tbody>${tb}</tbody></table>`;
  }

  function unduhCsvLeger() {
    if (!lastLegerComputed) return;
    const l = lastLegerComputed.leger, sek = lastLegerComputed.sekolah;
    const rows = [[`LEGER NILAI - ${sek.namaSekolah}`], [`Rombel: ${l.namaRombel}`, `Jenis: ${l.jenisAsesmen}`, `KKTP: ${l.kktp}`], [], ["Absen", "Nama Siswa", ...l.mapelColumns, "Jumlah", "Rata-Rata", "Peringkat", "Tuntas"]];
    l.rows.forEach(r => rows.push([r.absen, r.nama, ...l.mapelColumns.map(m => r.nilaiPerMapel[m] ?? "-"), r.jumlahNilai, r.rataRata, r.peringkat, `${r.tuntasCount}/${l.mapelColumns.length}`]));
    downloadCsvFile(`Leger_${l.namaRombel}.csv`, rows);
  }

  async function simpanLegerKeSheets() {
    const b = document.getElementById("btnSimpanLegerSheet");
    b.disabled = true; b.textContent = "Menyimpan...";
    const res = await callApi("simpanLegerKeSheet", {
      pin: adminPinCache,
      params: {
        idRombel: document.getElementById("legerRombelSelect").value,
        jenisAsesmen: document.getElementById("legerJenisSelect").value,
        kktp: Number(document.getElementById("legerKktp").value) || 75,
        rumus: document.getElementById("legerRumus").value
      }
    });
    b.disabled = false; b.textContent = "📗 Simpan ke Sheets";
    alert(res.pesan);
  }

  function siapkanFilterAnalisis() {
    const tgk = getTingkatFilterAdmin(), sR = document.getElementById("analisisRombelSelect");
    sR.innerHTML = "";
    adminState.rombelList.filter(r => tgk === "ALL" || r.tingkat === tgk).forEach(r => sR.innerHTML += `<option value="${r.idRombel}">${r.namaRombel}</option>`);
    onAnalisisRombelChange();
  }

  function onAnalisisRombelChange() {
    const idR = document.getElementById("analisisRombelSelect").value;
    const rObj = adminState.rombelList.find(r => r.idRombel === idR);
    const tgk = rObj ? rObj.tingkat : getTingkatFilterAdmin();
    const pkts = adminState.paketList.filter(p => (p.tingkat === tgk || tgk === "ALL") && (p.idRombel === "ALL" || p.idRombel === idR));
    const sU = document.getElementById("analisisTokenUtama"), sRem = document.getElementById("analisisTokenRemidi");
    sU.innerHTML = ""; sRem.innerHTML = '<option value="NONE">-- Tanpa Remidi --</option>';
    pkts.forEach(p => {
      sU.innerHTML += `<option value="${p.token}">${p.token} (${p.mapel})</option>`;
      sRem.innerHTML += `<option value="${p.token}">${p.token}</option>`;
    });
    onAnalisisTokenUtamaChange();
  }

  function onAnalisisTokenUtamaChange() {
    const tU = document.getElementById("analisisTokenUtama").value, sR = document.getElementById("analisisTokenRemidi");
    sR.value = Array.from(sR.options).some(o => o.value === tU + "_REMIDI") ? tU + "_REMIDI" : "NONE";
    renderAnalisisDanGrafik();
  }

  function renderAnalisisDanGrafik() {
    const idR = document.getElementById("analisisRombelSelect").value;
    const tU = document.getElementById("analisisTokenUtama").value;
    const tR = document.getElementById("analisisTokenRemidi").value;
    const kktp = Number(document.getElementById("analisisKktp").value) || 75;
    const rumus = document.getElementById("analisisRumus").value;
    const rObj = adminState.rombelList.find(r => r.idRombel === idR);
    const nRmb = rObj ? rObj.namaRombel : "-";
    const sis = adminState.siswaList.filter(s => s.idRombel === idR);
    const nil = adminState.nilaiList.filter(n => n.idRombel === idR);
    let tUt = 0, tRm = 0, bTn = 0;

    const hasil = sis.map(s => {
      const rU = nil.filter(n => Number(n.absen) === Number(s.absen) && n.token === tU), sA = rU.length ? Number(rU[rU.length - 1].nilai) : null;
      const rM = (tR && tR !== "NONE") ? nil.filter(n => Number(n.absen) === Number(s.absen) && n.token === tR) : [];
      const sR = rM.length ? Number(rM[rM.length - 1].nilai) : null;
      let sF = null, st = "Belum Ujian", cl = "chip-gray";
      if (sA === null && sR === null) {}
      else if (sR === null) { sF = sA; if (sF >= kktp) { tUt++; st = "Tuntas Utama"; cl = "chip-green"; } else { bTn++; st = "Belum Tuntas"; cl = "chip-red"; } }
      else {
        const d = sA ?? 0;
        sF = rumus === "MAX_KKTP" ? (Math.max(d, sR) >= kktp ? Math.max(d, kktp) : Math.max(d, sR)) : (rumus === "MAX_MURNI" ? Math.max(d, sR) : Math.round((d + sR) / 2));
        if (sF >= kktp) { tRm++; st = "Tuntas Remidi"; cl = "chip-blue"; } else { bTn++; st = "Belum Tuntas"; cl = "chip-red"; }
      }
      return { absen: s.absen, nama: s.nama, skorAsli: sA, skorRemidi: sR, skorAkhir: sF, statusLabel: st, cl };
    });

    const vSc = hasil.filter(x => x.skorAkhir !== null).map(x => x.skorAkhir);
    const avg = vSc.length ? (vSc.reduce((a, b) => a + b, 0) / vSc.length).toFixed(1) : "0";
    document.getElementById("analisisKpiGrid").innerHTML = `
      <div class="kpi-box"><strong>${avg}</strong><span>Rata-Rata</span></div>
      <div class="kpi-box"><strong style="color:#15803d">${tUt}</strong><span>Tuntas Utama</span></div>
      <div class="kpi-box"><strong style="color:#1d4ed8">${tRm}</strong><span>Tuntas Remidi</span></div>
      <div class="kpi-box"><strong style="color:#dc2626">${bTn}</strong><span>Belum Tuntas</span></div>
    `;

    const pkt = adminState.paketList.find(p => p.token === tU);
    const recs = nil.filter(n => n.token === tU && Array.isArray(n.detailJawaban) && n.detailJawaban.length);
    const butirRows = [];
    const tpAgg = {};

    if (pkt && recs.length) {
      document.getElementById("analisisButirWrap").innerHTML = pkt.soal.map((soalItem, i) => {
        if (soalItem.type === "POLL") return "";
        let sumRatio = 0;
        recs.forEach(r => { sumRatio += Number(r.detailJawaban[i] || 0); });
        const pB = Math.round((sumRatio / recs.length) * 100);
        const col = pB >= 75 ? "#16a34a" : (pB >= 50 ? "#f59e0b" : "#dc2626");
        const ks = (pkt.kisiKisi || []).find(k => Number(k.no) === i + 1);
        const kodeTp = soalItem.kodeTp || (ks ? ks.kodeTp : "") || "UMUM";

        if (!tpAgg[kodeTp]) tpAgg[kodeTp] = { sumPct: 0, count: 0 };
        tpAgg[kodeTp].sumPct += pB;
        tpAgg[kodeTp].count++;

        butirRows.push({
          no: i + 1,
          tipe: soalItem.type,
          kodeTp,
          indikator: ks ? ks.indikator : soalItem.q.slice(0, 60),
          persen: pB,
          status: pB >= kktp ? "Tuntas" : "Perlu Remidi"
        });

        return `<div style="margin-bottom:7px;font-size:11.5px">
          <div style="display:flex;justify-content:space-between;font-weight:700">
            <span>No.${i + 1} [${soalItem.type}] • <code>${kodeTp}</code></span>
            <span style="color:${col}">${pB}%</span>
          </div>
          <div class="sb-track"><div class="sb-fill" style="width:${pB}%;background:${col}"></div></div>
        </div>`;
      }).join("");

      const tpKeys = Object.keys(tpAgg);
      document.getElementById("analisisTpWrap").innerHTML = tpKeys.length ? tpKeys.map(kTp => {
        const avgTp = Math.round(tpAgg[kTp].sumPct / tpAgg[kTp].count);
        const tpInfo = (adminState.tpLmList || []).find(t => t.kodeTp === kTp);
        const col = avgTp >= kktp ? "#16a34a" : "#dc2626";
        return `<div style="margin-bottom:8px;font-size:12px">
          <div style="display:flex;justify-content:space-between;font-weight:700">
            <span><strong>${kTp}</strong>${tpInfo ? ` — ${tpInfo.deskripsiTp.slice(0, 55)}...` : ""}</span>
            <span style="color:${col}">${avgTp}% (${avgTp >= kktp ? "Tuntas" : "Remidi"})</span>
          </div>
          <div class="sb-track"><div class="sb-fill" style="width:${avgTp}%;background:${col}"></div></div>
        </div>`;
      }).join("") : '<div style="font-size:12px;color:#64748b">Belum ada TP yang ditautkan pada paket soal ini.</div>';
    } else {
      document.getElementById("analisisButirWrap").innerHTML = '<div style="font-size:12px;color:#64748b">Belum ada data jawaban siswa pada token ini.</div>';
      document.getElementById("analisisTpWrap").innerHTML = '<div style="font-size:12px;color:#64748b">Belum ada data ketercapaian TP.</div>';
    }

    lastAnalisisComputed = { namaRombel: nRmb, tokenUtama: tU, tokenRemidi: tR === "NONE" ? "-" : tR, kktp, rumusLabel: rumus, hasilSiswa: hasil, butirRows };
    document.getElementById("tbodyAnalisis").innerHTML = hasil.map(h => `<tr><td>${h.absen}</td><td><strong>${h.nama}</strong></td><td>${h.skorAsli ?? "-"}</td><td>${h.skorRemidi ?? "-"}</td><td><strong>${h.skorAkhir ?? "-"}</strong></td><td><span class="status-chip ${h.cl}">${h.statusLabel}</span></td></tr>`).join("");
  }

  function unduhCsvAnalisis() {
    if (!lastAnalisisComputed) return;
    const d = lastAnalisisComputed;
    const rows = [["ANALISIS NILAI AKHIR - SAGAS CBT"], [`Rombel: ${d.namaRombel}`, `Utama: ${d.tokenUtama}`, `Remidi: ${d.tokenRemidi}`, `KKTP: ${d.kktp}`], [], ["Absen", "Nama Siswa", "Nilai Asli", "Nilai Remidi", "Nilai Akhir", "Keterangan"]];
    d.hasilSiswa.forEach(h => rows.push([h.absen, h.nama, h.skorAsli ?? "-", h.skorRemidi ?? "-", h.skorAkhir ?? "-", h.statusLabel]));
    downloadCsvFile(`Analisis_Nilai_${d.namaRombel}_${d.tokenUtama}.csv`, rows);
  }

  function unduhCsvAnalisisKisiTp() {
    if (!lastAnalisisComputed || !lastAnalisisComputed.butirRows.length) {
      alert("Belum ada data analisis butir soal pada token ini.");
      return;
    }
    const d = lastAnalisisComputed;
    const rows = [["ANALISIS BUTIR SOAL & KETERCAPAIAN TP"], [`Rombel: ${d.namaRombel}`, `Token: ${d.tokenUtama}`, `KKTP: ${d.kktp}`], [], ["No_Soal", "Tipe_Soal", "Kode_TP", "Indikator_Kisi_Kisi", "Ketuntasan_Persen", "Rekomendasi"]];
    d.butirRows.forEach(b => rows.push([b.no, b.tipe, b.kodeTp, b.indikator, b.persen + "%", b.status]));
    downloadCsvFile(`Analisis_Kisi_TP_${d.namaRombel}_${d.tokenUtama}.csv`, rows);
  }

  async function simpanAnalisisKeGoogleSheets() {
    if (!lastAnalisisComputed) return;
    const b = document.getElementById("btnSimpanAnalisisSheet");
    b.disabled = true;
    const res = await callApi("simpanAnalisisKeSheet", {
      pin: adminPinCache,
      headerInfo: lastAnalisisComputed,
      rowsAnalisis: lastAnalisisComputed.hasilSiswa.map(h => [h.absen, h.nama, h.skorAsli ?? "-", h.skorRemidi ?? "-", h.skorAkhir ?? "-", h.statusLabel])
    });
    b.disabled = false; alert(res.pesan);
  }

  function updatePreviewKodeTp() {
    const tgk = adminState.akun.role === "GURU" ? adminState.akun.tingkat : document.getElementById("tpInputTingkat").value;
    const mpl = document.getElementById("tpInputMapel").value;
    const noLm = document.getElementById("tpInputNoLm").value || 1;
    const noTp = document.getElementById("tpInputNoTp").value || 1;
    const mObj = (adminState.mapelList || []).find(m => m.nama === mpl);
    const kodeM = mObj ? mObj.kode : mpl.slice(0, 4).toUpperCase();
    document.getElementById("tpPreviewKode").value = `${kodeM}${tgk}.${noLm}.${noTp}`;
  }

  function renderTabTpLm() {
    const isGuru = adminState.akun.role === "GURU";
    const tgkSel = document.getElementById("tpInputTingkat");
    if (isGuru) { tgkSel.value = adminState.akun.tingkat; tgkSel.disabled = true; }
    else { tgkSel.disabled = false; }

    const mSel = document.getElementById("tpInputMapel");
    mSel.innerHTML = "";
    (adminState.mapelList || []).forEach(m => mSel.innerHTML += `<option value="${m.nama}">${m.nama} (${m.kode})</option>`);
    updatePreviewKodeTp();

    const tgkFilter = getTingkatFilterAdmin();
    const list = (adminState.tpLmList || []).filter(t => tgkFilter === "ALL" || t.tingkat === tgkFilter);
    const box = document.getElementById("listTpLmContainer");
    if (!list.length) {
      box.innerHTML = '<div class="detail-box">Belum ada Tujuan Pembelajaran (TP) tersimpan.</div>';
      return;
    }

    box.innerHTML = list.map(t => `
      <div class="detail-box" style="background:#fff">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div><span class="status-chip chip-blue">${t.kodeTp}</span> <strong>${t.mapelDasar} Kelas ${t.tingkat}</strong></div>
          <button type="button" class="icon-btn lock-icon" data-deltp="${t.kodeTp}" style="padding:3px 7px;font-size:10.5px">🗑 Hapus</button>
        </div>
        <div style="font-size:11.5px;color:#1d4ed8;font-weight:700;margin-top:4px">LM ${t.noLm}: ${t.namaLm}</div>
        <div style="font-size:12.5px;margin-top:2px">TP ${t.noTp}: ${t.deskripsiTp}</div>
      </div>
    `).join("");

    box.querySelectorAll("[data-deltp]").forEach(btn => {
      btn.onclick = async () => {
        const k = btn.getAttribute("data-deltp");
        if (!confirm(`Hapus TP "${k}"?`)) return;
        const r = await callApi("hapusTpLm", { pin: adminPinCache, kodeTp: k });
        alert(r.pesan);
        if (r.ok) { adminState.tpLmList = r.tpLmList; renderTabTpLm(); }
      };
    });
  }

  async function simpanTpLmBtn() {
    const tgk = adminState.akun.role === "GURU" ? adminState.akun.tingkat : document.getElementById("tpInputTingkat").value;
    const res = await callApi("simpanTpLm", {
      pin: adminPinCache,
      payload: {
        tingkat: tgk,
        mapelDasar: document.getElementById("tpInputMapel").value,
        noLm: Number(document.getElementById("tpInputNoLm").value) || 1,
        namaLm: document.getElementById("tpInputNamaLm").value.trim(),
        noTp: Number(document.getElementById("tpInputNoTp").value) || 1,
        deskripsiTp: document.getElementById("tpInputDeskripsi").value.trim()
      }
    });
    alert(res.pesan);
    if (res.ok) {
      adminState.tpLmList = res.tpLmList;
      document.getElementById("tpInputNoTp").value = (Number(document.getElementById("tpInputNoTp").value) || 1) + 1;
      document.getElementById("tpInputDeskripsi").value = "";
      renderTabTpLm();
    }
  }

  function unduhTemplateTpLmCsv() {
    const rows = [
      ["Tingkat_Kelas", "Mapel_Dasar", "No_LM", "Nama_Lingkup_Materi", "No_TP", "Deskripsi_TP"],
      ["6", "IPAS", "1", "Bagaimana Tubuh Kita Bergerak?", "1", "Mengidentifikasi rangka, sendi, dan otot manusia."],
      ["6", "IPAS", "1", "Bagaimana Tubuh Kita Bergerak?", "2", "Menjelaskan cara menjaga kesehatan sistem gerak."]
    ];
    downloadCsvFile("Template_TP_LM_SAGAS_CBT.csv", rows);
  }

  function handleUploadTpLmCsv(ev) {
    const f = ev.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = async e => {
      const raw = e.target.result.replace(/^\uFEFF/, "").trim();
      const d = raw.includes(";") ? ";" : ",";
      const items = [];
      parseCsvMultiLine(raw, d).forEach((c, i) => {
        if (c.length < 6 || (i === 0 && c[0].toLowerCase().includes("tingkat"))) return;
        items.push({ tingkat: c[0], mapelDasar: c[1], noLm: Number(c[2]) || 1, namaLm: c[3], noTp: Number(c[4]) || 1, deskripsiTp: c[5] });
      });
      ev.target.value = "";
      if (!items.length) { alert("Format CSV TP/LM tidak terbaca."); return; }
      const res = await callApi("imporTpLmMassal", { pin: adminPinCache, items });
      alert(res.pesan);
      if (res.ok) { adminState.tpLmList = res.tpLmList; renderTabTpLm(); }
    };
    r.readAsText(f);
  }

  function eksporBankTpLmCsv() {
    const list = adminState.tpLmList || [];
    if (!list.length) { alert("Belum ada data TP/LM."); return; }
    const rows = [["Kode_TP", "Tingkat_Kelas", "Mapel_Dasar", "No_LM", "Nama_Lingkup_Materi", "No_TP", "Deskripsi_TP"]];
    list.forEach(t => rows.push([t.kodeTp, t.tingkat, t.mapelDasar, t.noLm, t.namaLm, t.noTp, t.deskripsiTp]));
    downloadCsvFile("Bank_TP_LM_SAGAS_CBT.csv", rows);
  }

  function renderDaftarPaketSoal() {
    const tgk = getTingkatFilterAdmin(), c = document.getElementById("listPaketContainer");
    c.innerHTML = "";
    const list = adminState.paketList.filter(p => tgk === "ALL" || p.tingkat === tgk);
    if (!list.length) { c.innerHTML = '<div class="detail-box">Belum ada paket soal.</div>'; return; }

    list.forEach(p => {
      const idx = adminState.paketList.indexOf(p), akt = p.status === "AKTIF";
      const div = document.createElement("div");
      div.className = "detail-box";
      div.style.background = "#fff";
      div.innerHTML = `
        <div>
          <span class="status-chip chip-blue">Kelas ${p.tingkat}</span>
          <span class="status-chip ${akt ? "chip-green" : "chip-red"}">${p.status}</span>
          <strong>Token: ${p.token}</strong>
          <div style="font-weight:700;margin-top:4px">${p.namaPaket}</div>
          <div style="font-size:11.5px;color:#64748b">${p.jenisAsesmen} • <strong>${p.mapel}</strong> • ${p.jumlahSoal} Soal</div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:8px">
          <button type="button" class="icon-btn grid-icon btn-ed-pkt">✏️ Edit</button>
          <button type="button" class="icon-btn amber-icon btn-prv-pkt">👁 Pratinjau</button>
          <button type="button" class="icon-btn btn-dup-pkt">📋 Duplikasi</button>
          <button type="button" class="icon-btn green-icon btn-csv-pkt">⬇ CSV</button>
          <button type="button" class="icon-btn btn-tog-pkt">${akt ? "⏸ Nonaktif" : "▶ Aktif"}</button>
          <button type="button" class="icon-btn lock-icon btn-del-pkt">🗑 Hapus</button>
        </div>
      `;
      div.querySelector(".btn-ed-pkt").onclick = () => bukaEditorPaket(idx);
      div.querySelector(".btn-prv-pkt").onclick = () => mulaiPreviewPaketGuru(idx);
      div.querySelector(".btn-dup-pkt").onclick = () => {
        bukaEditorPaket(idx);
        document.getElementById("editorTitle").textContent = `Duplikasi (${p.token}) — Ubah Token`;
        document.getElementById("editRowIndex").value = 0;
        document.getElementById("editToken").value = p.token + "_REMIDI";
        document.getElementById("editNamaPaket").value = p.namaPaket + " (Remidi)";
      };
      div.querySelector(".btn-csv-pkt").onclick = () => unduhPaketCsv(idx);
      div.querySelector(".btn-tog-pkt").onclick = async () => {
        await callApi("toggleStatusToken", { pin: adminPinCache, rowIndex: p.rowIndex, statusBaru: akt ? "NONAKTIF" : "AKTIF" });
        refreshAdminData();
      };
      div.querySelector(".btn-del-pkt").onclick = async () => {
        if (!confirm(`Hapus paket soal "${p.token}"?`)) return;
        const r = await callApi("hapusPaketSoal", { pin: adminPinCache, rowIndex: p.rowIndex });
        alert(r.pesan); refreshAdminData();
      };
      c.appendChild(div);
    });
  }

  function isiDropdownReferensiPaket(selJ, selM, selR) {
    const tgk = adminState.akun.role === "GURU" ? adminState.akun.tingkat : document.getElementById("editPaketTingkat").value;
    const rEl = document.getElementById("editPaketRombel");
    rEl.innerHTML = `<option value="ALL">Semua Rombel Kelas ${tgk}</option>`;
    adminState.rombelList.filter(r => r.tingkat === tgk).forEach(r => rEl.innerHTML += `<option value="${r.idRombel}">${r.namaRombel}</option>`);
    if (selR) rEl.value = selR;

    const jEl = document.getElementById("editJenisAsesmen");
    jEl.innerHTML = "";
    (adminState.jenisAsesmenList || []).forEach(j => jEl.innerHTML += `<option value="${j.nama}">${j.nama}</option>`);
    if (selJ) jEl.value = selJ;

    const mEl = document.getElementById("editMapelDasar");
    mEl.innerHTML = "";
    (adminState.mapelList || []).forEach(m => mEl.innerHTML += `<option value="${m.nama}">${m.nama}</option>`);
    if (selM) {
      const b = String(selM).replace(/\s+[1-6]$/, "").trim();
      if (Array.from(mEl.options).some(o => o.value === b)) mEl.value = b;
    }
    updatePreviewMapelKelas();
  }

  function updatePreviewMapelKelas() {
    const tgk = adminState.akun.role === "GURU" ? adminState.akun.tingkat : document.getElementById("editPaketTingkat").value;
    document.getElementById("lblPreviewMapelKelas").textContent = `${document.getElementById("editMapelDasar").value} ${tgk}`;
  }

  async function tambahMapelPrompt() {
    const n = prompt("Nama mata pelajaran baru (misal: BTA, Informatika):"); if (!n) return;
    const k = prompt("Singkatan kode mapel (maks. 4 huruf, misal: BTA, INF):", n.slice(0, 4).toUpperCase());
    const r = await callApi("tambahMapelBaru", { pin: adminPinCache, namaMapelDasar: n, kodeMapel: k || "" });
    alert(r.pesan);
    if (r.ok) {
      adminState.mapelList = r.mapelList;
      isiDropdownReferensiPaket(document.getElementById("editJenisAsesmen").value, r.namaMapel, document.getElementById("editPaketRombel").value);
    }
  }

  async function tambahJenisAsesmenPrompt() {
    const n = prompt("Nama jenis asesmen baru:"); if (!n) return;
    const r = await callApi("tambahJenisAsesmenBaru", { pin: adminPinCache, namaJenis: n, singkatan: "" });
    alert(r.pesan);
    if (r.ok) {
      adminState.jenisAsesmenList = r.jenisAsesmenList;
      isiDropdownReferensiPaket(r.namaJenis, document.getElementById("editMapelDasar").value, document.getElementById("editPaketRombel").value);
    }
  }

  function renderSelectorTpEditor() {
    const tgk = adminState.akun.role === "GURU" ? adminState.akun.tingkat : document.getElementById("editPaketTingkat").value;
    const mpl = document.getElementById("editMapelDasar").value;
    const box = document.getElementById("editorTpSelectorBox");
    const list = (adminState.tpLmList || []).filter(t => t.tingkat === tgk && t.mapelDasar.toLowerCase() === mpl.toLowerCase());

    if (!list.length) {
      box.innerHTML = `<div style="font-size:11.5px;color:#64748b">Belum ada TP/LM untuk ${mpl} Kelas ${tgk}. Tambahkan di tab <strong>🎯 LM & TP</strong> atau isi kisi-kisi manual.</div>`;
      return;
    }

    box.innerHTML = list.map(t => {
      const checked = editorSelectedTpSet.has(t.kodeTp);
      return `<label class="tp-check-row">
        <input type="checkbox" data-tpchk="${t.kodeTp}" ${checked ? "checked" : ""} style="width:auto;margin:2px 0 0">
        <span><strong>${t.kodeTp}</strong> (LM ${t.noLm}: ${t.namaLm}) — ${t.deskripsiTp}</span>
      </label>`;
    }).join("");

    box.querySelectorAll("[data-tpchk]").forEach(chk => {
      chk.onchange = () => {
        const kode = chk.getAttribute("data-tpchk");
        if (chk.checked) {
          editorSelectedTpSet.add(kode);
          const tpObj = list.find(x => x.kodeTp === kode);
          if (tpObj && !editorKisiTemp.some(k => k.kodeTp === kode)) {
            editorKisiTemp.push({
              no: editorKisiTemp.length + 1,
              kodeTp: tpObj.kodeTp,
              tp: tpObj.deskripsiTp,
              materi: tpObj.namaLm,
              indikator: tpObj.deskripsiTp,
              level: "L1",
              kunci: ""
            });
          }
        } else {
          editorSelectedTpSet.delete(kode);
          editorKisiTemp = editorKisiTemp.filter(k => k.kodeTp !== kode);
        }
        renderPreviewKisi();
        renderEditorSoalList();
      };
    });
  }

  function bukaEditorPaket(idx) {
    const box = document.getElementById("editorPaketBox");
    box.classList.remove("hidden");
    editorSelectedTpSet.clear();

    if (idx === null) {
      document.getElementById("editorTitle").textContent = "Buat Paket Soal Baru";
      document.getElementById("editRowIndex").value = 0;
      document.getElementById("editPaketTingkat").value = adminState.akun.role === "GURU" ? adminState.akun.tingkat : "6";
      isiDropdownReferensiPaket(null, null, null);
      document.getElementById("editToken").value = "";
      document.getElementById("editNamaPaket").value = "";
      editorKisiTemp = [];
      editorSoalTemp = [{ type: "PG", q: "", img: "", opts: ["", "", "", ""], ans: 0, bobot: 1, rubric: "", kodeTp: "" }];
    } else {
      const p = adminState.paketList[idx];
      document.getElementById("editorTitle").textContent = "Edit Paket: " + p.token;
      document.getElementById("editRowIndex").value = p.rowIndex;
      document.getElementById("editPaketTingkat").value = p.tingkat;
      isiDropdownReferensiPaket(p.jenisAsesmen, p.mapel, p.idRombel);
      document.getElementById("editToken").value = p.token;
      document.getElementById("editNamaPaket").value = p.namaPaket;
      document.getElementById("editDurasiMenit").value = p.durasiMenit || 0;
      document.getElementById("editAcakSoal").value = p.acakSoal;
      document.getElementById("editTampilNilai").value = p.tampilNilai;
      document.getElementById("editStatus").value = p.status;
      editorKisiTemp = JSON.parse(JSON.stringify(p.kisiKisi || []));
      editorKisiTemp.forEach(k => { if (k.kodeTp) editorSelectedTpSet.add(k.kodeTp); });
      editorSoalTemp = JSON.parse(JSON.stringify(p.soal));
    }
    renderSelectorTpEditor();
    renderPreviewKisi();
    renderEditorSoalList();
    box.scrollIntoView({ behavior: "smooth" });
  }

  function renderPreviewKisi() {
    const b = document.getElementById("previewKisiBox");
    if (!editorKisiTemp.length) { b.classList.add("hidden"); return; }
    b.classList.remove("hidden");
    document.getElementById("countKisi").textContent = editorKisiTemp.length;
    document.getElementById("previewKisiList").innerHTML = editorKisiTemp.map((k, i) => `<div><strong>${i + 1}. [${k.kodeTp || k.materi}]</strong>: ${k.indikator || k.tp}</div>`).join("");
  }

  function renderEditorSoalList() {
    const l = document.getElementById("editorSoalList");
    l.innerHTML = "";
    document.getElementById("editTotalSoal").textContent = editorSoalTemp.length;

    const tpOptions = ['<option value="">-- Pilih Kode TP (Opsional) --</option>']
      .concat(Array.from(editorSelectedTpSet).map(k => `<option value="${k}">${k}</option>`))
      .join("");

    editorSoalTemp.forEach((s, i) => {
      const tipe = s.type || "PG";
      const itemDiv = document.createElement("div");
      itemDiv.className = "soal-editor-item";

      let answerUi = "";
      if (tipe === "PG") {
        answerUi = `
          ${[0, 1, 2, 3].map(j => `<input type="text" placeholder="Pilihan ${HURUF[j]}" value="${(s.opts[j] || "").replace(/"/g, "&quot;")}" data-opt="${j}" style="margin-bottom:4px;padding:7px">`).join("")}
          <div style="display:grid;grid-template-columns:1fr 90px;gap:6px">
            <select data-pgans style="margin:0;padding:7px">
              ${[0, 1, 2, 3].map(j => `<option value="${j}" ${Number(s.ans) === j ? "selected" : ""}>Kunci: ${HURUF[j]}</option>`).join("")}
            </select>
            <input type="number" data-bobot value="${s.bobot || 1}" min="1" title="Bobot" style="margin:0;padding:7px;text-align:center">
          </div>
        `;
      } else if (tipe === "MCMA") {
        const ansArr = Array.isArray(s.ans) ? s.ans.map(Number) : [];
        answerUi = `
          ${[0, 1, 2, 3].map(j => `<input type="text" placeholder="Pilihan ${HURUF[j]}" value="${(s.opts[j] || "").replace(/"/g, "&quot;")}" data-opt="${j}" style="margin-bottom:4px;padding:7px">`).join("")}
          <div style="font-size:11.5px;font-weight:700;margin:4px 0">Centang Semua Kunci Benar (Benar 1=1, Benar 2=2, Salah 1=0):</div>
          <div style="display:flex;gap:12px;margin-bottom:4px">
            ${[0, 1, 2, 3].map(j => `<label style="font-size:12.5px;font-weight:700"><input type="checkbox" data-mcmaans="${j}" ${ansArr.includes(j) ? "checked" : ""} style="width:auto;margin:0 4px 0 0">${HURUF[j]}</label>`).join("")}
          </div>
        `;
      } else if (tipe === "BS") {
        answerUi = `
          <div style="display:grid;grid-template-columns:1fr 90px;gap:6px">
            <select data-bsans style="margin:0;padding:7px">
              <option value="0" ${Number(s.ans) === 0 ? "selected" : ""}>Kunci: BENAR</option>
              <option value="1" ${Number(s.ans) === 1 ? "selected" : ""}>Kunci: SALAH</option>
            </select>
            <input type="number" data-bobot value="${s.bobot || 1}" min="1" style="margin:0;padding:7px;text-align:center">
          </div>
        `;
      } else if (tipe === "ISIAN" || tipe === "ESSAY") {
        answerUi = `
          <div style="display:grid;grid-template-columns:1fr 90px;gap:6px;margin-bottom:4px">
            <input type="text" data-txtans value="${String(s.ans || "").replace(/"/g, "&quot;")}" placeholder="${tipe === "ISIAN" ? "Kunci jawaban singkat..." : "Inti jawaban benar..."}" style="margin:0;padding:7px">
            <input type="number" data-bobot value="${s.bobot || (tipe === "ESSAY" ? 5 : 2)}" min="1" title="Poin Maksimal" style="margin:0;padding:7px;text-align:center">
          </div>
          <input type="text" data-rubric value="${String(s.rubric || "").replace(/"/g, "&quot;")}" placeholder="Rubrik / catatan penilaian AI (opsional)..." style="margin:0;padding:7px;font-size:12px">
        `;
      } else if (tipe === "POLL") {
        answerUi = `<div style="font-size:11.5px;color:#15803d;font-weight:700">Jajak pendapat tanpa skor (bobot = 0).</div>`;
      }

      itemDiv.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px">
          <strong>Soal ${i + 1}</strong>
          <select data-tipe style="width:auto;margin:0;padding:5px 8px;font-size:12px;font-weight:700">
            <option value="PG" ${tipe === "PG" ? "selected" : ""}>PG Standar</option>
            <option value="MCMA" ${tipe === "MCMA" ? "selected" : ""}>PG Kompleks (MCMA)</option>
            <option value="BS" ${tipe === "BS" ? "selected" : ""}>Benar / Salah</option>
            <option value="ISIAN" ${tipe === "ISIAN" ? "selected" : ""}>Isian Singkat (AI)</option>
            <option value="ESSAY" ${tipe === "ESSAY" ? "selected" : ""}>Uraian (AI)</option>
            <option value="POLL" ${tipe === "POLL" ? "selected" : ""}>Jajak Pendapat</option>
          </select>
          <button type="button" class="icon-btn lock-icon btn-del-item" style="padding:4px 8px">Hapus</button>
        </div>
        <select data-kodetp style="margin-bottom:6px;padding:6px;font-size:12px">${tpOptions}</select>
        <textarea rows="2" data-q placeholder="Tulis pertanyaan soal..." style="margin-bottom:6px">${s.q || ""}</textarea>
        <input type="text" data-img placeholder="URL Gambar (opsional)" value="${s.img || ""}" style="margin-bottom:6px;padding:7px">
        ${answerUi}
      `;

      const selTp = itemDiv.querySelector("[data-kodetp]");
      if (s.kodeTp) selTp.value = s.kodeTp;
      selTp.onchange = () => { editorSoalTemp[i].kodeTp = selTp.value; };

      itemDiv.querySelector("[data-tipe]").onchange = (e) => {
        const newTipe = e.target.value;
        editorSoalTemp[i].type = newTipe;
        if (newTipe === "MCMA") editorSoalTemp[i].ans = [];
        else if (newTipe === "PG" || newTipe === "BS") editorSoalTemp[i].ans = 0;
        else editorSoalTemp[i].ans = "";
        renderEditorSoalList();
      };
      itemDiv.querySelector(".btn-del-item").onclick = () => { editorSoalTemp.splice(i, 1); renderEditorSoalList(); };
      itemDiv.querySelector("[data-q]").oninput = (e) => { editorSoalTemp[i].q = e.target.value; };
      itemDiv.querySelector("[data-img]").oninput = (e) => { editorSoalTemp[i].img = e.target.value; };

      itemDiv.querySelectorAll("[data-opt]").forEach(inp => {
        inp.oninput = () => { editorSoalTemp[i].opts[Number(inp.getAttribute("data-opt"))] = inp.value; };
      });
      const pgAns = itemDiv.querySelector("[data-pgans]");
      if (pgAns) pgAns.onchange = () => { editorSoalTemp[i].ans = Number(pgAns.value); };
      const bsAns = itemDiv.querySelector("[data-bsans]");
      if (bsAns) bsAns.onchange = () => { editorSoalTemp[i].ans = Number(bsAns.value); };
      itemDiv.querySelectorAll("[data-mcmaans]").forEach(chk => {
        chk.onchange = () => {
          const val = Number(chk.getAttribute("data-mcmaans"));
          let arr = Array.isArray(editorSoalTemp[i].ans) ? [...editorSoalTemp[i].ans] : [];
          if (chk.checked) { if (!arr.includes(val)) arr.push(val); }
          else arr = arr.filter(x => x !== val);
          editorSoalTemp[i].ans = arr.sort();
        };
      });
      const txtAns = itemDiv.querySelector("[data-txtans]");
      if (txtAns) txtAns.oninput = () => { editorSoalTemp[i].ans = txtAns.value; };
      const rub = itemDiv.querySelector("[data-rubric]");
      if (rub) rub.oninput = () => { editorSoalTemp[i].rubric = rub.value; };
      const bob = itemDiv.querySelector("[data-bobot]");
      if (bob) bob.oninput = () => { editorSoalTemp[i].bobot = Number(bob.value) || 1; };

      l.appendChild(itemDiv);
    });
  }

  function unduhTemplateSoalCsv() {
    const rows = [
      ["Tipe (PG/MCMA/BS/ISIAN/ESSAY/POLL)", "Pertanyaan", "Pilihan A", "Pilihan B", "Pilihan C", "Pilihan D", "Kunci", "Bobot", "Rubrik_AI", "Kode_TP", "Link_Gambar"],
      ["PG", "Hasil dari 15 + 20 adalah...", "25", "30", "35", "40", "C", "1", "", "MTK6.1.1", ""],
      ["MCMA", "Pilihlah 2 sumber energi terbarukan berikut!", "Matahari", "Batu bara", "Angin", "Minyak bumi", "A,C", "2", "", "IPAS6.1.1", ""],
      ["BS", "Semua makhluk hidup membutuhkan oksigen untuk bernapas.", "", "", "", "", "BENAR", "1", "", "IPAS6.1.2", ""],
      ["ISIAN", "Perubahan wujud benda dari cair menjadi gas disebut ....", "", "", "", "", "menguap", "2", "Terima sinonim evaporasi", "IPAS6.1.2", ""],
      ["ESSAY", "Jelaskan mengapa es batu yang diletakkan di bawah sinar matahari dapat mencair!", "", "", "", "", "Karena es batu menyerap energi panas (kalor) dari sinar matahari sehingga berubah wujud menjadi air.", "5", "Skor 5 jika menyebut menyerap panas/kalor matahari", "IPAS6.1.2", ""],
      ["POLL", "Bagian materi hari ini mana yang menurutmu paling mudah dipahami?", "", "", "", "", "-", "0", "", "", ""]
    ];
    downloadCsvFile("Template_Soal_6_Tipe_SAGAS_CBT.csv", rows);
  }

  function unduhPaketCsv(idx) {
    const p = adminState.paketList[idx];
    const rows = [["Tipe", "Pertanyaan", "Pilihan A", "Pilihan B", "Pilihan C", "Pilihan D", "Kunci", "Bobot", "Rubrik_AI", "Kode_TP", "Link_Gambar"]];
    p.soal.forEach(s => {
      let kStr = "";
      if (s.type === "PG") kStr = HURUF[s.ans] || "A";
      else if (s.type === "MCMA") kStr = (Array.isArray(s.ans) ? s.ans : []).map(i => HURUF[i]).join(",");
      else if (s.type === "BS") kStr = Number(s.ans) === 0 ? "BENAR" : "SALAH";
      else kStr = String(s.ans || "-");
      rows.push([s.type, s.q, s.opts[0] || "", s.opts[1] || "", s.opts[2] || "", s.opts[3] || "", kStr, s.bobot || 1, s.rubric || "", s.kodeTp || "", s.img || ""]);
    });
    downloadCsvFile(`Soal_${p.token}.csv`, rows);
  }

  function handleUploadTemplateSoal(ev) {
    const f = ev.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = e => {
      const raw = e.target.result.replace(/^\uFEFF/, "").trim();
      const d = raw.includes(";") ? ";" : (raw.includes("\t") ? "\t" : ",");
      const out = [];
      parseCsvMultiLine(raw, d).forEach((c, i) => {
        if (c.length < 7 || (i === 0 && (c[0].toLowerCase().includes("tipe") || c[0].toLowerCase().includes("pertanyaan")))) return;
        const isNewFmt = ["PG", "MCMA", "BS", "ISIAN", "ESSAY", "POLL"].includes(String(c[0]).trim().toUpperCase());
        if (isNewFmt) {
          const tipe = String(c[0]).trim().toUpperCase();
          const kRaw = String(c[6] || "").trim();
          let ansVal = 0;
          if (tipe === "PG") ansVal = Math.max(0, HURUF.indexOf(kRaw.toUpperCase()));
          else if (tipe === "MCMA") ansVal = kRaw.split(",").map(x => HURUF.indexOf(x.trim().toUpperCase())).filter(x => x >= 0);
          else if (tipe === "BS") ansVal = (kRaw.toUpperCase() === "SALAH" || kRaw === "1") ? 1 : 0;
          else ansVal = kRaw;
          out.push({
            type: tipe, q: c[1], opts: [c[2] || "", c[3] || "", c[4] || "", c[5] || ""],
            ans: ansVal, bobot: Number(c[7]) || 1, rubric: c[8] || "", kodeTp: c[9] || "", img: c[10] || ""
          });
        } else {
          out.push({
            type: "PG", q: c[0], opts: [c[1], c[2], c[3], c[4]],
            ans: Math.max(0, HURUF.indexOf(String(c[5]).trim().toUpperCase())), bobot: 1, rubric: "", kodeTp: "", img: c[6] || ""
          });
        }
      });
      ev.target.value = "";
      if (!out.length) { alert("Format CSV soal tidak terbaca."); return; }
      editorSoalTemp = out;
      renderEditorSoalList();
      alert(`Berhasil mengimpor ${out.length} butir soal!`);
    };
    r.readAsText(f);
  }

  function unduhTemplateKisiCsv() {
    const rows = [
      ["No_Soal", "Kode_TP", "Lingkup_Materi", "Tujuan_Pembelajaran", "Indikator_Soal", "Level", "Tipe_Soal", "Kunci"],
      ["1", "IPAS6.1.1", "Bagaimana Tubuh Kita Bergerak?", "Mengidentifikasi organ gerak", "Menentukan fungsi sendi engsel", "L1", "PG", "B"]
    ];
    downloadCsvFile("Template_Kisi_Kisi_SAGAS_CBT.csv", rows);
  }

  function handleUploadKisiCsv(ev) {
    const f = ev.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = e => {
      const raw = e.target.result.replace(/^\uFEFF/, "").trim(), list = [];
      parseCsvMultiLine(raw, raw.includes(";") ? ";" : ",").forEach((c, i) => {
        if ((i === 0 && c[0].toLowerCase().includes("no")) || c.length < 5) return;
        list.push({ no: Number(c[0]) || i, kodeTp: c[1], materi: c[2], tp: c[3], indikator: c[4], level: c[5] || "L1", tipe: c[6] || "PG", kunci: c[7] || "" });
      });
      ev.target.value = "";
      editorKisiTemp = list;
      renderPreviewKisi();
      alert(`Berhasil mengimpor ${list.length} baris kisi-kisi!`);
    };
    r.readAsText(f);
  }

  async function simpanPaketKeServer() {
    const btn = document.getElementById("btnSimpanPaket");
    btn.disabled = true;
    const res = await callApi("simpanPaketSoal", {
      pin: adminPinCache,
      payload: {
        rowIndex: Number(document.getElementById("editRowIndex").value),
        tingkat: adminState.akun.role === "GURU" ? adminState.akun.tingkat : document.getElementById("editPaketTingkat").value,
        idRombel: document.getElementById("editPaketRombel").value,
        jenisAsesmen: document.getElementById("editJenisAsesmen").value,
        mapelDasar: document.getElementById("editMapelDasar").value,
        token: document.getElementById("editToken").value.trim().toUpperCase(),
        namaPaket: document.getElementById("editNamaPaket").value.trim(),
        durasiMenit: Number(document.getElementById("editDurasiMenit").value || 0),
        acakSoal: document.getElementById("editAcakSoal").value,
        tampilNilai: document.getElementById("editTampilNilai").value,
        status: document.getElementById("editStatus").value,
        kisiKisi: editorKisiTemp,
        soal: editorSoalTemp.filter(s => s.q.trim())
      }
    });
    btn.disabled = false; alert(res.pesan);
    if (res.ok) { document.getElementById("editorPaketBox").classList.add("hidden"); refreshAdminData(); }
  }

  function renderDropdownKelolaRombel() {
    const tgk = getTingkatFilterAdmin(), s = document.getElementById("selectKelolaRombel");
    const list = adminState.rombelList.filter(r => tgk === "ALL" || r.tingkat === tgk);
    if (!list.length) {
      s.innerHTML = '<option value="">-- Belum ada rombel --</option>';
      document.getElementById("boxKelolaSiswaRombel").classList.add("hidden");
      return;
    }
    s.innerHTML = "";
    list.forEach(r => s.innerHTML += `<option value="${r.idRombel}">${r.namaRombel} (Kelas ${r.tingkat})</option>`);
    muatFormSiswaRombel();
  }

  function muatFormSiswaRombel() {
    const idR = document.getElementById("selectKelolaRombel").value, box = document.getElementById("boxKelolaSiswaRombel");
    if (!idR) { box.classList.add("hidden"); return; }
    box.classList.remove("hidden");
    const rObj = adminState.rombelList.find(r => r.idRombel === idR);
    document.getElementById("inputEditNamaRombel").value = rObj ? rObj.namaRombel : "";
    siswaTempList = adminState.siswaList.filter(s => s.idRombel === idR).map(s => ({ absen: s.absen, nama: s.nama }));
    renderListInputSiswa();
  }

  function renderListInputSiswa() {
    const w = document.getElementById("listInputSiswa");
    w.innerHTML = "";
    document.getElementById("countSiswaRombel").textContent = siswaTempList.length;
    siswaTempList.forEach((s, i) => {
      const row = document.createElement("div");
      row.style.cssText = "display:grid;grid-template-columns:54px 1fr 36px;gap:6px;margin-bottom:6px";
      row.innerHTML = `<input type="number" value="${s.absen}" style="margin:0;padding:7px;text-align:center"><input type="text" value="${s.nama.replace(/"/g, "&quot;")}" style="margin:0;padding:7px"><button type="button" class="icon-btn lock-icon">✖</button>`;
      const inps = row.querySelectorAll("input");
      inps[0].onchange = () => { siswaTempList[i].absen = Number(inps[0].value); };
      inps[1].onchange = () => { siswaTempList[i].nama = inps[1].value; };
      row.querySelector("button").onclick = () => { siswaTempList.splice(i, 1); renderListInputSiswa(); };
      w.appendChild(row);
    });
  }

  function unduhTemplateSiswaCsv() {
    const rows = [["No_Absen", "Nama_Siswa"], ["1", "Adrian Alvaro"], ["2", "Aisyah Ayudia Inara"]];
    downloadCsvFile("Template_Daftar_Siswa_SAGAS_CBT.csv", rows);
  }

  function handleUploadSiswaCsv(ev) {
    const f = ev.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = e => {
      const raw = e.target.result.replace(/^\uFEFF/, "").trim();
      const d = raw.includes(";") ? ";" : ",";
      const out = [];
      parseCsvMultiLine(raw, d).forEach((c, i) => {
        if (i === 0 && (c[0].toLowerCase().includes("absen") || c[0].toLowerCase().includes("no"))) return;
        if (c.length >= 2 && c[1].trim()) out.push({ absen: Number(c[0]) || (out.length + 1), nama: c[1].trim() });
        else if (c.length === 1 && c[0].trim()) out.push({ absen: out.length + 1, nama: c[0].trim() });
      });
      ev.target.value = "";
      if (!out.length) { alert("File daftar siswa kosong atau tidak terbaca."); return; }
      siswaTempList = out;
      renderListInputSiswa();
      alert(`Berhasil memuat ${out.length} nama siswa dari template! Klik Simpan Daftar Siswa.`);
    };
    r.readAsText(f);
  }

  async function prosesBuatRombel() {
    const tgk = adminState.akun.role === "GURU" ? adminState.akun.tingkat : document.getElementById("selectTingkatRombelBaru").value;
    const r = await callApi("buatRombelBaru", { pin: adminPinCache, tingkatTarget: tgk, namaRombel: document.getElementById("inputNamaRombelBaru").value.trim() });
    alert(r.pesan);
    if (r.ok) { document.getElementById("modalBuatRombel").classList.add("hidden"); refreshAdminData(); }
  }

  async function konfirmasiHapusRombel() {
    if (!confirm("Hapus rombel beserta seluruh siswanya?")) return;
    const r = await callApi("hapusRombel", { pin: adminPinCache, idRombelTarget: document.getElementById("selectKelolaRombel").value });
    alert(r.pesan); if (r.ok) refreshAdminData();
  }

  function prosesPasteSiswa() {
    const lines = document.getElementById("textareaPasteSiswa").value.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    siswaTempList = lines.map((l, i) => ({ absen: i + 1, nama: l.replace(/^\d+[\.\)\-\s]+/, "").trim() }));
    document.getElementById("modalPasteSiswa").classList.add("hidden");
    renderListInputSiswa();
  }

  async function simpanSiswaKeServer() {
    const b = document.getElementById("btnSimpanSiswa");
    b.disabled = true;
    const r = await callApi("simpanDaftarSiswaRombel", {
      pin: adminPinCache,
      idRombelTarget: document.getElementById("selectKelolaRombel").value,
      namaRombelBaru: document.getElementById("inputEditNamaRombel").value.trim(),
      daftarSiswa: siswaTempList
    });
    b.disabled = false; alert(r.pesan);
    if (r.ok) refreshAdminData();
  }

  function isiDropdownShareForum() {
    const s = document.getElementById("forumSharePaketSelect");
    s.innerHTML = '<option value="0">-- Tidak melampirkan paket soal --</option>';
    adminState.paketList.forEach(p => s.innerHTML += `<option value="${p.rowIndex}">[${p.token}] ${p.mapel} — ${p.namaPaket}</option>`);
  }

  async function muatPesanForum() {
    const tgk = adminState.akun.role === "GURU" ? adminState.akun.tingkat : document.getElementById("forumTingkatSelect").value;
    const res = await callApi("getForumData", { pin: adminPinCache, tingkatKelas: tgk });
    if (!res.ok) return;
    const box = document.getElementById("forumChatBox");
    if (!res.messages.length) {
      box.innerHTML = `<div style="text-align:center;color:#64748b;margin:auto">Belum ada diskusi di Forum Kelas ${tgk}.</div>`;
      return;
    }
    box.innerHTML = "";
    res.messages.forEach(m => {
      const mine = m.namaGuru === adminState.akun.namaGuru && m.schoolId === currentSchoolId;
      const bDiv = document.createElement("div");
      bDiv.className = "chat-bubble " + (mine ? "mine" : "");
      bDiv.innerHTML = `<div class="chat-meta"><span>${m.namaGuru} (${m.namaSekolah})</span><span>${m.waktu}</span></div><div class="chat-text">${m.isiPesan}</div>`;
      if (m.lampiranPaket) {
        const att = document.createElement("div");
        att.className = "chat-attachment";
        att.innerHTML = `<strong>📦 ${m.lampiranPaket.judulPaket}</strong> (${m.lampiranPaket.jumlahSoal} soal)<br><button type="button" class="icon-btn grid-icon" style="margin-top:4px">📥 Salin Soal</button>`;
        att.querySelector("button").onclick = () => {
          document.getElementById("salinForumIdShare").value = m.lampiranPaket.idShare;
          document.getElementById("salinForumDesc").textContent = `Salin "${m.lampiranPaket.judulPaket}":`;
          const s = document.getElementById("salinForumRombel");
          s.innerHTML = `<option value="ALL">Semua Rombel Kelas ${tgk}</option>`;
          adminState.rombelList.filter(r => r.tingkat === tgk).forEach(r => s.innerHTML += `<option value="${r.idRombel}">${r.namaRombel}</option>`);
          document.getElementById("modalSalinForum").classList.remove("hidden");
        };
        bDiv.appendChild(att);
      }
      box.appendChild(bDiv);
    });
    box.scrollTop = box.scrollHeight;
  }

  async function kirimChatForum() {
    const teks = document.getElementById("forumInputPesan").value.trim();
    const sh = Number(document.getElementById("forumSharePaketSelect").value || 0);
    if (!teks && !sh) return;
    const tgk = adminState.akun.role === "GURU" ? adminState.akun.tingkat : document.getElementById("forumTingkatSelect").value;
    document.getElementById("forumInputPesan").value = "";
    document.getElementById("forumSharePaketSelect").value = "0";
    await callApi("kirimPesanForum", { pin: adminPinCache, tingkatKelas: tgk, isiPesan: teks, sharePaketRowIndex: sh });
    muatPesanForum();
  }

  async function eksekusiSalinForum() {
    const tgk = adminState.akun.role === "GURU" ? adminState.akun.tingkat : document.getElementById("forumTingkatSelect").value;
    const r = await callApi("salinSoalDariForum", {
      pin: adminPinCache,
      targetSchoolId: currentSchoolId,
      idShare: document.getElementById("salinForumIdShare").value,
      targetTingkat: tgk,
      targetRombel: document.getElementById("salinForumRombel").value,
      tokenBaru: document.getElementById("salinForumToken").value.trim().toUpperCase()
    });
    alert(r.pesan);
    if (r.ok) { document.getElementById("modalSalinForum").classList.add("hidden"); refreshAdminData(); }
  }

  function renderPengaturanSekolahDanAkun() {
    const sek = adminState.sekolahAktif;
    if (sek) {
      document.getElementById("setKodeKeluar").value = adminState.kodeKeluar;
      document.getElementById("setTahunAjaran").value = sek.tahunAjaran || "2026/2027";
      document.getElementById("setSemester").value = sek.semester || "1 (Ganjil)";
      document.getElementById("setKepalaSekolah").value = sek.kepalaSekolah || "";
      document.getElementById("setNipKepala").value = sek.nipKepalaSekolah || "";
    }
    const c = document.getElementById("listAkunContainer");
    c.innerHTML = "";
    adminState.akunList.forEach(a => {
      const box = document.createElement("div");
      box.className = "detail-box";
      box.style.background = "#fff";
      box.innerHTML = `
        <span class="status-chip ${a.role === "ADMIN_SEKOLAH" ? "chip-red" : "chip-blue"}">${a.role === "ADMIN_SEKOLAH" ? "ADMIN SEKOLAH" : "GURU KELAS " + a.tingkat}</span>
        <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:6px;margin-top:6px">
          <input type="text" value="${a.namaGuru}" style="margin:0;padding:7px">
          <input type="text" value="${a.pin}" style="margin:0;padding:7px;text-align:center;font-weight:800">
        </div>
        <input type="text" value="${a.nipGuru || ""}" placeholder="NIP Guru" style="margin:6px 0;padding:7px">
        <button type="button" class="btn-primary" style="padding:8px;font-size:12.5px">💾 Simpan Akun</button>
      `;
      const inps = box.querySelectorAll("input");
      box.querySelector("button").onclick = async () => {
        const r = await callApi("simpanAkunGuruSekolah", {
          pinLogin: adminPinCache,
          payload: { rowIndex: a.rowIndex, tingkat: a.tingkat, namaGuru: inps[0].value.trim(), pin: inps[1].value.trim(), nipGuru: inps[2].value.trim() }
        });
        alert(r.pesan);
        if (r.ok) { if (r.isSelf) adminPinCache = r.pinBaru; refreshAdminData(); }
      };
      c.appendChild(box);
    });
  }

  async function simpanPengaturanSekolahBtn() {
    const r = await callApi("simpanPengaturanSekolah", {
      pinLogin: adminPinCache,
      payload: {
        kodeKeluar: document.getElementById("setKodeKeluar").value.trim(),
        tahunAjaran: document.getElementById("setTahunAjaran").value.trim(),
        semester: document.getElementById("setSemester").value,
        kepalaSekolah: document.getElementById("setKepalaSekolah").value.trim(),
        nipKepalaSekolah: document.getElementById("setNipKepala").value.trim()
      }
    });
    alert(r.pesan); if (r.ok) refreshAdminData();
  }

  async function tambahAkunGuruPrompt() {
    const tgk = prompt("Tingkat kelas (1-6):", "1"); if (!tgk) return;
    const nama = prompt("Nama Guru:"); if (!nama) return;
    const pin = prompt("Kode PIN:"); if (!pin) return;
    const r = await callApi("simpanAkunGuruSekolah", { pinLogin: adminPinCache, payload: { rowIndex: 0, tingkat: tgk.trim(), namaGuru: nama.trim(), pin: pin.trim(), nipGuru: "" } });
    alert(r.pesan); if (r.ok) refreshAdminData();
  }

  async function jalankanExportBackup() {
    const res = await callApi("exportBackupData", { pin: adminPinCache });
    if (!res.ok) { alert(res.pesan); return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(res.backup, null, 2)], { type: "application/json;charset=utf-8;" }));
    a.download = res.fileName || "BACKUP_SAGAS_CBT.json";
    a.click();
  }

  function jalankanRestoreBackup(ev) {
    const f = ev.target.files[0]; if (!f) return;
    if (!confirm("Yakin ingin memulihkan data dari file backup ini? Data pada cakupan akun Anda akan disesuaikan dengan isi file backup.")) {
      ev.target.value = ""; return;
    }
    const r = new FileReader();
    r.onload = async e => {
      try {
        const backupObj = JSON.parse(e.target.result);
        const res = await callApi("restoreBackupData", { pin: adminPinCache, backupObj });
        alert(res.pesan);
        if (res.ok) {
          if (IS_MASTER_PORTAL) refreshSuperadmin();
          else refreshAdminData();
        }
      } catch (err) {
        alert("File backup JSON rusak atau tidak valid.");
      }
      ev.target.value = "";
    };
    r.readAsText(f);
  }

  function parseCsvMultiLine(text, d) {
    const rows = []; let row = [], cur = "", inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i], nx = text[i + 1];
      if (ch === '"') { if (inQ && nx === '"') { cur += '"'; i++; } else inQ = !inQ; }
      else if (ch === d && !inQ) { row.push(cur.trim()); cur = ""; }
      else if ((ch === "\r" || ch === "\n") && !inQ) { if (ch === "\r" && nx === "\n") i++; row.push(cur.trim()); if (row.some(c => c)) rows.push(row); row = []; cur = ""; }
      else cur += ch;
    }
    if (cur || row.length) { row.push(cur.trim()); if (row.some(c => c)) rows.push(row); }
    return rows;
  }

  function downloadCsvFile(filename, rows) {
    const csvContent = "\uFEFF" + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csvContent], { type: "text/csv;charset=utf-8;" }));
    a.download = filename;
    a.click();
  }

  injectStyles();
  const logoPng = initBrandingAndPwa();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => mountAppShell(logoPng));
  } else {
    mountAppShell(logoPng);
  }
})();
