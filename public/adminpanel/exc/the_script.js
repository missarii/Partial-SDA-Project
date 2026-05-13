const API_BASE = "/therapy";
let token = localStorage.getItem("token");
let currentFilter = "all";
let currentPage = 1;
const PAGE_LIMIT = 20;
let totalPages = 1;
let searchTerm = "";
let searchTimer = null;

// Caching Constants
const CACHE_KEY = "therapy_admin_data";
const CACHE_TS_KEY = "therapy_admin_ts";
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

function clearAdminCache() {
  localStorage.removeItem(CACHE_KEY);
  localStorage.removeItem(CACHE_TS_KEY);
}

// Debounced search
function debouncedSearch(val) {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    searchTerm = val.trim();
    loadPosts(true);
  }, 350);
}

// ========== LOAD POSTS ==========
async function loadPosts(resetPage = true) {
  if (!token) {
    alert("Please log in as admin");
    window.location.href = "/login.html";
    return;
  }

  if (resetPage) currentPage = 1;

  document.getElementById("postsContainer").innerHTML =
    '<div class="loading"><i class="fas fa-spinner fa-spin"></i><br><br>Loading posts...</div>';

  try {
    const statusParam = currentFilter !== "all" ? `&status=${currentFilter}` : "";
    const searchParam = searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : "";
    const url = `${API_BASE}/admin/all?page=${currentPage}&limit=${PAGE_LIMIT}${statusParam}${searchParam}`;

    // CHECK CACHE
    const canCache = currentPage === 1 && currentFilter === "all" && !searchTerm;
    if (canCache) {
      const cached = localStorage.getItem(CACHE_KEY);
      const cachedTs = localStorage.getItem(CACHE_TS_KEY);
      if (cached && cachedTs && (Date.now() - Number(cachedTs)) < SEVEN_DAYS) {
        try {
          const tsRes = await fetch(`${API_BASE}/last-update`);
          const tsData = await tsRes.json();
          if (tsData.success && tsData.timestamp <= Number(cachedTs)) {
            const data = JSON.parse(cached);
            renderFromData(data);
            return;
          }
        } catch (e) { console.warn("Cache check failed"); }
      }
    }

    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      if (res.status === 403) {
        document.getElementById("postsContainer").innerHTML =
          '<div class="card" style="background:#fee2e2;color:#dc2626;padding:20px;">Access denied. Admin only.</div>';
        return;
      }
      throw new Error(`HTTP ${res.status}`);
    }

    const json = await res.json();
    if (!json.success) throw new Error(json.message || "Failed");

    if (canCache) {
      localStorage.setItem(CACHE_KEY, JSON.stringify(json));
      localStorage.setItem(CACHE_TS_KEY, Date.now().toString());
    }

    renderFromData(json);

  } catch (err) {
    console.error(err);
    document.getElementById("postsContainer").innerHTML =
      `<div class="card" style="background:#fee2e2;color:#dc2626;padding:20px;">
        Failed to load posts. Please check your login or try refreshing.
        <br><small style="opacity:0.7">${err.message}</small>
      </div>`;
  }
}

function renderFromData(json) {
    const posts = json.data || [];
    totalPages = json.pages || 1;

    document.getElementById("totalCount").textContent = json.total || 0;
    renderPaginationControls(json.total || 0, json.page, totalPages);
    fetchStatusCounts();

    if (posts.length === 0) {
      document.getElementById("postsContainer").innerHTML = `
        <div class="empty">
          <i class="fas fa-inbox"></i>
          No ${currentFilter === "all" ? "" : currentFilter} posts found
        </div>`;
      return;
    }

    document.getElementById("postsContainer").innerHTML =
      posts.map(post => renderPostCard(post)).join("");
}

function renderPostCard(p) {
  const isApproved = p.status === "approved";
  const isRejected = p.status === "rejected";

  return `
    <div class="card" id="card-${p._id}">
      <div class="post-header" style="display:flex; justify-content:space-between; align-items:start; margin-bottom:15px;">
        <div style="display:flex; gap:15px; align-items:center;">
          ${p.photo ? `<img src="${p.photo}" style="width:60px; height:60px; border-radius:50%; object-fit:cover;" />` : `<div style="width:60px;height:60px;border-radius:50%;background:#e2e8f0;display:grid;place-items:center;"><i class="fa-solid fa-${p.postType==='organisation'?'building-ngo':'user-doctor'}" style="color:#94a3b8"></i></div>`}
          <div>
            <div style="font-size:0.75rem; font-weight:800; color:var(--primary); text-transform:uppercase; margin-bottom:2px;">${p.postType || 'therapist'}</div>
            <div class="post-title" style="font-size:1.2rem; font-weight:700;">${esc(p.postType === 'organisation' ? p.organisationName : p.fullName)}</div>
            <div style="color:var(--muted); font-size:0.9rem;">
              <i class="fas fa-envelope"></i> ${esc(p.posterEmail)}
              &bull; <i class="fas fa-calendar-alt"></i> ${new Date(p.createdAt).toLocaleDateString()}
              &bull; <i class="fas fa-map-marker-alt"></i> ${esc(p.postType === 'organisation' ? p.businessAddress : p.serviceLocation)} ${p.state ? `(${esc(p.state)})` : ""}
            </div>
          </div>
        </div>
        <div class="status-badge status-${p.status}" style="padding:6px 12px; border-radius:50px; font-size:0.85rem; font-weight:600; text-transform:uppercase; background:${p.status==='approved'?'#dcfce7':'#fee2e2'}; color:${p.status==='approved'?'#166534':'#991b1b'};">
          ${p.status}
        </div>
      </div>

      <div style="margin:16px 0; line-height:1.7;">
        ${p.postType === 'organisation' ? `
          <strong>ABN:</strong> ${esc(p.abn)}<br>
          <strong>Contact Person:</strong> ${esc(p.fullName)} (${esc(p.contactRole)})<br>
          <strong>NDIS:</strong> ${esc(p.ndisStatus)} ${p.ndisProviderNumber ? `(${esc(p.ndisProviderNumber)})` : ''}<br>
          <strong>States:</strong> ${p.statesServiced?.join(", ") || 'N/A'}<br>
          <strong>Delivery:</strong> ${p.serviceDeliveryMethod?.join(", ") || 'N/A'}<br>
        ` : `
          <strong>Qualifications:</strong> ${esc(p.qualifications)}<br>
        `}
        <strong>Contact:</strong> ${esc(p.contactNumber)} &bull; ${esc(p.email)}<br>
        <strong>About:</strong> ${esc(p.aboutYou)}
      </div>

      <div style="background:rgba(0,0,0,0.03); border-radius:10px; padding:14px; margin-bottom:14px; border:1px solid rgba(0,0,0,0.06);">
        <strong style="display:block; margin-bottom:6px;">Description / Additional Info:</strong>
        <div style="white-space:pre-wrap; font-size:0.95rem; color:var(--muted); max-height:80px; overflow:hidden;">
          ${esc(p.description || 'No additional description provided.')}
        </div>
      </div>

      <div class="services" style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:15px;">
        ${p.services?.map(s => `<span class="badge" style="background:rgba(79,70,229,0.1); color:var(--primary); padding:4px 10px; border-radius:20px; font-size:0.8rem; font-weight:600;">${esc(s)}</span>`).join("")}
      </div>

      ${isRejected && p.rejectionNote ? `<div class="rejection-note" style="padding:12px; background:#fff1f2; border-left:4px solid #e11d48; margin-bottom:15px; font-size:0.9rem;"><strong>Rejection Note:</strong> ${esc(p.rejectionNote)}</div>` : ""}

      <div class="actions" style="display:flex; gap:10px; flex-wrap:wrap;">
        ${!isApproved ? `<button class="btn btn-success" style="background:#10b981; color:white; border:none; padding:8px 16px; border-radius:10px; cursor:pointer;" onclick="approve('${p._id}')"><i class="fas fa-check"></i> Approve</button>` : ""}
        ${!isRejected ? `<button class="btn btn-danger" style="background:#ef4444; color:white; border:none; padding:8px 16px; border-radius:10px; cursor:pointer;" onclick="openReject('${p._id}')"><i class="fas fa-times"></i> Reject</button>` : ""}
        <button class="btn btn-ghost" style="background:#f1f5f9; color:#475569; border:none; padding:8px 16px; border-radius:10px; cursor:pointer;" onclick="openEditModal('${p._id}')"><i class="fas fa-edit"></i> Edit</button>
        <button class="btn btn-danger" style="background:#fee2e2; color:#ef4444; border:none; padding:8px 16px; border-radius:10px; cursor:pointer;" onclick="deletePost('${p._id}')"><i class="fas fa-trash"></i> Delete</button>
        ${isApproved ? `<a href="/details/therapy-detail.html?id=${p._id}" target="_blank" class="btn btn-primary" style="background:var(--primary); color:white; border:none; padding:8px 16px; border-radius:10px; cursor:pointer; text-decoration:none;"><i class="fas fa-external-link-alt"></i> View Live</a>` : ""}
      </div>
    </div>
  `;
}

function renderPaginationControls(total, page, pages) {
  let container = document.getElementById("paginationControls");
  if (!container) {
    container = document.createElement("div");
    container.id = "paginationControls";
    container.style.cssText = "display:flex;align-items:center;justify-content:center;gap:12px;margin:24px 0;flex-wrap:wrap;";
    document.getElementById("postsContainer").insertAdjacentElement("afterend", container);
  }

  if (pages <= 1) { container.innerHTML = ""; return; }

  const range = [];
  for (let i = Math.max(1, page - 2); i <= Math.min(pages, page + 2); i++) range.push(i);

  container.innerHTML = `
    <button class="btn btn-ghost" style="padding:8px 16px;" ${page <= 1 ? "disabled" : ""}
      onclick="goToPage(${page - 1})">
      <i class="fas fa-chevron-left"></i> Prev
    </button>
    ${range.map(p =>
      `<button class="btn ${p === page ? "btn-primary" : "btn-ghost"}" style="padding:8px 16px;min-width:44px;"
        onclick="goToPage(${p})">${p}</button>`
    ).join("")}
    <button class="btn btn-ghost" style="padding:8px 16px;" ${page >= pages ? "disabled" : ""}
      onclick="goToPage(${page + 1})">
      Next <i class="fas fa-chevron-right"></i>
    </button>
  `;
}

function goToPage(page) {
  currentPage = page;
  loadPosts(false);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function esc(str) {
  return String(str || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
}

async function approve(id) {
  if (!confirm("Approve this provider?")) return;
  const res = await fetch(`${API_BASE}/${id}/approve`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } });
  if (res.ok) { clearAdminCache(); loadPosts(false); }
}

function openReject(id) {
  const note = prompt("Reason for rejection?", "");
  if (!note) return;
  fetch(`${API_BASE}/${id}/reject`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ note })
  }).then(r => r.json()).then(j => { if (j.success) { clearAdminCache(); loadPosts(false); } });
}

async function openEditModal(id) {
  const res = await fetch(`${API_BASE}/${id}`);
  const json = await res.json();
  if (!json.success) return alert("Failed to load");
  const p = json.data;

  document.getElementById("editPostId").value = id;
  const isOrg = p.postType === "organisation";
  document.getElementById("editPostType").value = p.postType || "therapist";
  
  // Toggle sections
  document.getElementById("therapistFields").style.display = isOrg ? "none" : "block";
  document.getElementById("organisationFields").style.display = isOrg ? "block" : "none";

  // Common
  document.getElementById("editContactPhone").value = p.contactNumber || "";
  document.getElementById("editContactEmail").value = p.email || "";
  document.getElementById("editDescription").value = p.description || "";
  document.getElementById("editStatus").value = p.status || "pending";
  document.getElementById("editRejectionNote").value = p.rejectionNote || "";
  document.getElementById("editRejectionNoteWrap").style.display = p.status === "rejected" ? "block" : "none";
  
  // Therapist
  document.getElementById("editFullName").value = p.fullName || "";
  document.getElementById("editLocationServed").value = p.serviceLocation || "";
  document.getElementById("editQualifications").value = p.qualifications || "";

  // Organisation
  if (isOrg) {
    document.getElementById("editOrganisationName").value = p.organisationName || "";
    document.getElementById("editAbn").value = p.abn || "";
    document.getElementById("editOrgContactName").value = p.fullName || "";
    document.getElementById("editOrgContactRole").value = p.contactRole || "";
    document.getElementById("editBusinessAddress").value = p.businessAddress || "";
    document.getElementById("editNdisStatus").value = p.ndisStatus || "";
    document.getElementById("editNdisNumber").value = p.ndisProviderNumber || "";
  }
  
  document.getElementById("editModal").style.display = "flex";
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("editStatus")?.addEventListener("change", function() {
    document.getElementById("editRejectionNoteWrap").style.display = this.value === "rejected" ? "block" : "none";
  });

  document.getElementById("saveEditBtn")?.addEventListener("click", async () => {
    const id = document.getElementById("editPostId").value;
    const postType = document.getElementById("editPostType").value;
    const body = {
      status: document.getElementById("editStatus").value,
      rejectionNote: document.getElementById("editRejectionNote").value.trim(),
      contactNumber: document.getElementById("editContactPhone").value.trim(),
      email: document.getElementById("editContactEmail").value.trim(),
      description: document.getElementById("editDescription").value.trim()
    };

    if (postType === "organisation") {
      body.organisationName = document.getElementById("editOrganisationName").value.trim();
      body.abn = document.getElementById("editAbn").value.trim();
      body.fullName = document.getElementById("editOrgContactName").value.trim();
      body.contactRole = document.getElementById("editOrgContactRole").value.trim();
      body.businessAddress = document.getElementById("editBusinessAddress").value.trim();
      body.ndisStatus = document.getElementById("editNdisStatus").value.trim();
      body.ndisProviderNumber = document.getElementById("editNdisNumber").value.trim();
    } else {
      body.fullName = document.getElementById("editFullName").value.trim();
      body.serviceLocation = document.getElementById("editLocationServed").value.trim();
      body.qualifications = document.getElementById("editQualifications").value.trim();
    }

    const res = await fetch(`${API_BASE}/${id}/admin-edit`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (data.success) {
      document.getElementById("editModal").style.display = "none";
      clearAdminCache();
      loadPosts(false);
    } else {
      alert(data.message || "Save failed");
    }
  });

  document.getElementById("closeEditModal")?.addEventListener("click", () => document.getElementById("editModal").style.display = "none");
  document.getElementById("closeEditModal2")?.addEventListener("click", () => document.getElementById("editModal").style.display = "none");
});

async function deletePost(id) {
  if (!confirm("Delete permanently?")) return;
  const res = await fetch(`${API_BASE}/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (res.ok) { clearAdminCache(); loadPosts(false); }
}

document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    loadPosts(true);
  };
});

document.getElementById("refreshBtn").onclick = () => { clearAdminCache(); loadPosts(false); };
document.getElementById("logoutBtn").onclick = () => { localStorage.clear(); location.href = "/index.html"; };

async function fetchStatusCounts() {
  try {
    const [p, a, r] = await Promise.all([
      fetch(`${API_BASE}/admin/all?page=1&limit=1&status=pending`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
      fetch(`${API_BASE}/admin/all?page=1&limit=1&status=approved`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
      fetch(`${API_BASE}/admin/all?page=1&limit=1&status=rejected`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json())
    ]);
    document.getElementById("pendingCount").textContent = p.total ?? "—";
    document.getElementById("approvedCount").textContent = a.total ?? "—";
    document.getElementById("rejectedCount").textContent = r.total ?? "—";
  } catch (e) {}
}

loadPosts();