const API_BASE = "/accommodation";
let token = localStorage.getItem("adminToken") || localStorage.getItem("token");
let currentFilter = "all";
let currentPage = 1;
const PAGE_LIMIT = 20;
let totalPages = 1;
let viewerPhotos = [];
let viewerIndex = 0;
let searchTerm = "";
let searchTimer = null;

// Caching Constants
const CACHE_KEY = "accommodation_admin_data";
const CACHE_TS_KEY = "accommodation_admin_ts";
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

// ========== LOAD POSTS (paginated, lean — no photo blobs) ==========
async function loadPosts(resetPage = true) {
  if (!token) {
    alert("Please log in as admin");
    window.location.href = "/login.html";
    return;
  }

  if (resetPage) currentPage = 1;

  document.getElementById("postsContainer").innerHTML =
    '<div class="loading"><i class="fas fa-spinner"></i><br><br>Loading posts...</div>';

  try {
    const statusParam = currentFilter !== "all" ? `&status=${currentFilter}` : "";
    const searchParam = searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : "";
    const url = `${API_BASE}/admin/all?page=${currentPage}&limit=${PAGE_LIMIT}${statusParam}${searchParam}`;

    // CHECK CACHE (only if page 1 and no search/status filters)
    const canCache = currentPage === 1 && currentFilter === "all" && !searchTerm;
    if (canCache) {
      const cached = localStorage.getItem(CACHE_KEY);
      const cachedTs = localStorage.getItem(CACHE_TS_KEY);
      if (cached && cachedTs && (Date.now() - Number(cachedTs)) < SEVEN_DAYS) {
        try {
          const tsRes = await fetch(`${API_BASE}/last-update`);
          const tsData = await tsRes.json();
          // Note: Since admins might see "pending" posts, last-update from "approved" is just a hint.
          // But usually approved updates are the most frequent. 
          // For a true "change" tracking for admins, we'd need a separate endpoint, 
          // but let's use last-update as a base as requested.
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
    fetchStatusCounts(); // update the status chips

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

// ========== RENDER POST CARD (no photos embedded — just count) ==========
function renderPostCard(post) {
  const isApproved = post.status === "approved";
  const isRejected = post.status === "rejected";
  const photoCount = post.photoCount || 0; // count only, no blobs

  return `
    <div class="card" id="card-${post._id}">
      <div class="post-header">
        <div>
          <div class="post-title">${esc(post.title || "Untitled Listing")}</div>
          <div style="color:var(--muted); margin-top:6px; font-size:0.95rem;">
            <i class="fas fa-envelope"></i> ${esc(post.posterEmail)}
            &bull; <i class="fas fa-calendar-alt"></i> ${new Date(post.createdAt).toLocaleDateString()}
            &bull; <i class="fas fa-map-marker-alt"></i> ${esc(post.location || "N/A")}${post.state ? ` <strong>(${esc(post.state)})</strong>` : ""}
          </div>
        </div>
        <div class="status-badge status-${post.status}">
          ${post.status.charAt(0).toUpperCase() + post.status.slice(1)}
        </div>
      </div>

      <div style="margin:16px 0; line-height:1.7;">
        <strong>Contact:</strong> ${esc(post.contactPhone || "N/A")}<br>
        <strong>Design:</strong> ${esc(post.designCategory || "N/A")} &bull;
        <strong>Funding:</strong> ${esc(post.fundingEligibility || "N/A")} &bull;
        <strong>SIL:</strong> ${esc(post.silAvailability || "No")} &bull;
        <strong>Respite:</strong> ${esc(post.respiteAvailability || "No")}
      </div>

      <div style="background:rgba(0,0,0,0.03); border-radius:10px; padding:14px; margin-bottom:14px; border:1px solid rgba(0,0,0,0.06);">
        <strong style="display:block; margin-bottom:6px;">Description:</strong>
        <div style="white-space:pre-wrap; font-size:0.95rem; color:var(--muted); max-height:120px; overflow:hidden;">
          ${esc(post.description?.substring(0, 400) || "No description")}${post.description?.length > 400 ? "..." : ""}
        </div>
      </div>

      <div class="meta">
        <span class="badge">${post.designCategory || "N/A"}</span>
        <span class="badge">${post.fundingEligibility || "N/A"}</span>
        <span class="badge">SIL: ${post.silAvailability || "No"}</span>
        ${post.accessibilityFeatures?.length
          ? post.accessibilityFeatures.map(f =>
              `<span class="badge" style="background:rgba(16,185,129,0.1);color:#10b981;">${esc(f)}</span>`
            ).join("")
          : ""}
      </div>

      <!-- Photos: lazy loaded on demand -->
      <div id="photos-section-${post._id}" style="margin:16px 0;">
        ${photoCount > 0
          ? `<div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">
              <strong><i class="fas fa-images"></i> Photos (${photoCount})</strong>
              <button class="btn btn-ghost" style="padding:6px 14px; font-size:0.85rem;"
                onclick="loadPhotos('${post._id}', this)">
                <i class="fas fa-eye"></i> Load Photos
              </button>
            </div>
            <div id="photos-grid-${post._id}" class="photos"></div>`
          : `<div style="padding:12px; background:rgba(239,68,68,0.06); border-radius:10px; color:var(--danger); font-size:0.9rem;">
               <i class="fas fa-exclamation-triangle"></i> No photos uploaded
             </div>`
        }
      </div>

      ${isRejected && post.rejectionNote
        ? `<div class="rejection-note">
            <strong>Rejection Note Sent:</strong><br>
            ${esc(post.rejectionNote)}
          </div>`
        : ""}

      <div class="actions">
        ${!isApproved ? `<button class="btn btn-success" onclick="approve('${post._id}')"><i class="fas fa-check"></i> Approve</button>` : ""}
        ${!isRejected ? `<button class="btn btn-danger" onclick="openReject('${post._id}')"><i class="fas fa-times"></i> Reject</button>` : ""}
        <button class="btn btn-ghost" onclick="openEditModal('${post._id}')"><i class="fas fa-edit"></i> Edit Post</button>
        <button class="btn btn-danger" onclick="deletePost('${post._id}')"><i class="fas fa-trash"></i> Delete</button>
        ${isApproved ? `<a href="/accommodation.html?id=${post._id}" target="_blank" class="btn btn-primary"><i class="fas fa-external-link-alt"></i> View Live</a>` : ""}
      </div>
    </div>
  `;
}

// ========== LAZY LOAD PHOTOS (per post, on demand) ==========
async function loadPhotos(postId, btn) {
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Loading...';

  try {
    const res = await fetch(`${API_BASE}/${postId}/photos`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.message);

    const photos = json.photos || [];
    const grid = document.getElementById(`photos-grid-${postId}`);

    if (photos.length === 0) {
      grid.innerHTML = '<div style="color:var(--muted);font-size:0.9rem;">No photos found.</div>';
      btn.style.display = "none";
      return;
    }

    grid.innerHTML = photos.map((p, idx) =>
      `<img src="${p}" loading="lazy" onclick='openImageViewer(${JSON.stringify(photos)}, ${idx})'
        style="cursor:pointer;" title="Click to enlarge" />`
    ).join("");

    btn.innerHTML = '<i class="fas fa-eye-slash"></i> Hide Photos';
    btn.onclick = () => togglePhotoGrid(postId, btn, photos);

  } catch (err) {
    console.error(err);
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-eye"></i> Load Photos';
    alert("Failed to load photos: " + err.message);
  }
}

// Toggle show/hide of already-loaded photos
function togglePhotoGrid(postId, btn, photos) {
  const grid = document.getElementById(`photos-grid-${postId}`);
  if (grid.style.display === "none") {
    grid.style.display = "";
    btn.innerHTML = '<i class="fas fa-eye-slash"></i> Hide Photos';
    btn.onclick = () => togglePhotoGrid(postId, btn, photos);
  } else {
    grid.style.display = "none";
    btn.innerHTML = `<i class="fas fa-eye"></i> Show Photos (${photos.length})`;
    btn.onclick = () => togglePhotoGrid(postId, btn, photos);
  }
}

// ========== PAGINATION CONTROLS ==========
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
    <span style="color:var(--muted);font-size:0.9rem;">Page ${page} of ${pages} &bull; ${total} posts</span>
  `;
}

function goToPage(page) {
  currentPage = page;
  loadPosts(false);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ========== ESCAPE HTML ==========
function esc(str) {
  return String(str || "").replace(/[&<>"']/g, m =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]
  );
}

// ========== APPROVE ==========
async function approve(id) {
  if (!confirm("Approve this listing? It will appear publicly.")) return;
  const res = await fetch(`${API_BASE}/${id}/approve`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` }
  });
  const json = await res.json();
  if (!json.success) return alert("Approve failed: " + json.message);
  clearAdminCache();
  loadPosts(false);
}

// ========== REJECT ==========
function openReject(id) {
  const note = prompt("Why are you rejecting this post?\n(This message will be emailed to the user)", "");
  if (!note || !note.trim()) return alert("Please provide a reason");
  fetch(`${API_BASE}/${id}/reject`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ note: note.trim() })
  }).then(r => r.json()).then(json => {
    if (!json.success) alert("Reject failed: " + json.message);
    else {
      clearAdminCache();
      loadPosts(false);
    }
  });
}

// ========== EDIT MODAL ==========
async function openEditModal(id) {
  const res = await fetch(`${API_BASE}/${id}`);
  const json = await res.json();
  if (!json.success) return alert("Failed to load post");
  const post = json.data;

  document.getElementById("editPostId").value = id;
  document.getElementById("editTitle").value = post.title || "";
  document.getElementById("editLocation").value = post.location || "";
  document.getElementById("editState").value = post.state || "";
  document.getElementById("editDesignCategory").value = post.designCategory || "";
  document.getElementById("editFundingEligibility").value = post.fundingEligibility || "";
  document.getElementById("editSilAvailability").value = post.silAvailability || "No";
  document.getElementById("editRespiteAvailability").value = post.respiteAvailability || "No";
  document.getElementById("editContactPhone").value = post.contactPhone || "";
  document.getElementById("editDescription").value = post.description || "";
  document.getElementById("editStatus").value = post.status || "pending";
  document.getElementById("editRejectionNote").value = post.rejectionNote || "";
  document.getElementById("editRejectionNoteWrap").style.display =
    post.status === "rejected" ? "block" : "none";
  document.getElementById("editModalAlert").innerHTML = "";

  document.getElementById("editModal").style.display = "flex";
}

document.addEventListener("DOMContentLoaded", () => {
  // Edit status change
  document.getElementById("editStatus")?.addEventListener("change", function () {
    document.getElementById("editRejectionNoteWrap").style.display =
      this.value === "rejected" ? "block" : "none";
  });

  // Save edit
  document.getElementById("saveEditBtn")?.addEventListener("click", async () => {
    const id = document.getElementById("editPostId").value;
    const alertEl = document.getElementById("editModalAlert");
    const body = {
      title: document.getElementById("editTitle").value.trim(),
      location: document.getElementById("editLocation").value.trim(),
      state: document.getElementById("editState").value,
      designCategory: document.getElementById("editDesignCategory").value,
      fundingEligibility: document.getElementById("editFundingEligibility").value,
      silAvailability: document.getElementById("editSilAvailability").value,
      respiteAvailability: document.getElementById("editRespiteAvailability").value,
      contactPhone: document.getElementById("editContactPhone").value.trim(),
      description: document.getElementById("editDescription").value.trim(),
      status: document.getElementById("editStatus").value,
      rejectionNote: document.getElementById("editRejectionNote").value.trim()
    };

    try {
      const res = await fetch(`${API_BASE}/${id}/admin-edit`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (data.success) {
        alertEl.innerHTML = `<div style="background:#dcfce7;color:#166534;padding:10px;border-radius:8px;margin-top:10px;">Saved successfully!</div>`;
        setTimeout(() => {
          document.getElementById("editModal").style.display = "none";
          clearAdminCache();
          loadPosts(false);
        }, 1200);
      } else {
        alertEl.innerHTML = `<div style="background:#fee2e2;color:#dc2626;padding:10px;border-radius:8px;margin-top:10px;">${data.message || "Save failed"}</div>`;
      }
    } catch (err) {
      alertEl.innerHTML = `<div style="background:#fee2e2;color:#dc2626;padding:10px;border-radius:8px;margin-top:10px;">Error saving changes</div>`;
    }
  });

  // Close edit modal
  document.getElementById("closeEditModal")?.addEventListener("click", () => {
    document.getElementById("editModal").style.display = "none";
  });

  // Image viewer controls
  document.getElementById("closeViewer")?.addEventListener("click", closeImageViewer);
  document.getElementById("viewerPrev")?.addEventListener("click", () => {
    viewerIndex = (viewerIndex - 1 + viewerPhotos.length) % viewerPhotos.length;
    updateViewer();
  });
  document.getElementById("viewerNext")?.addEventListener("click", () => {
    viewerIndex = (viewerIndex + 1) % viewerPhotos.length;
    updateViewer();
  });

  // Keyboard nav
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.getElementById("editModal").style.display = "none";
      document.getElementById("imageViewer").style.display = "none";
    }
    if (e.key === "ArrowLeft") {
      viewerIndex = (viewerIndex - 1 + viewerPhotos.length) % viewerPhotos.length;
      updateViewer();
    }
    if (e.key === "ArrowRight") {
      viewerIndex = (viewerIndex + 1) % viewerPhotos.length;
      updateViewer();
    }
  });
});

// ========== IMAGE VIEWER ==========
function openImageViewer(photos, index) {
  viewerPhotos = photos;
  viewerIndex = index;
  updateViewer();
  document.getElementById("imageViewer").style.display = "flex";
}

function closeImageViewer() {
  document.getElementById("imageViewer").style.display = "none";
}

function updateViewer() {
  if (!viewerPhotos.length) return;
  document.getElementById("viewerImg").src = viewerPhotos[viewerIndex];
  document.getElementById("viewerCounter").textContent =
    `${viewerIndex + 1} / ${viewerPhotos.length}`;
}

// ========== DELETE ==========
async function deletePost(id) {
  if (!confirm("Permanently delete this post and all photos?")) return;
  const res = await fetch(`${API_BASE}/${id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ adminOverride: true })
  });
  const json = await res.json();
  if (!json.success) return alert("Delete failed: " + json.message);
  clearAdminCache();
  loadPosts(false);
}

// ========== FILTER BUTTONS ==========
document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    loadPosts(true); // reset to page 1 on filter change
  };
});

// ========== TOOLBAR BUTTONS ==========
document.getElementById("refreshBtn").onclick = () => {
  clearAdminCache();
  loadPosts(false);
};
document.getElementById("logoutBtn").onclick = () => {
  localStorage.clear();
  location.href = "/index.html";
};

// Auto refresh every 60 seconds (increased from 30 since we no longer send massive payloads)
setInterval(() => loadPosts(false), 60000);

// Start
loadPosts();

// ========== STATUS COUNT CHIPS ==========
async function fetchStatusCounts() {
  try {
    const [p, a, r] = await Promise.all([
      fetch(`${API_BASE}/admin/all?page=1&limit=1&status=pending`,   { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
      fetch(`${API_BASE}/admin/all?page=1&limit=1&status=approved`,  { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
      fetch(`${API_BASE}/admin/all?page=1&limit=1&status=rejected`,  { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json())
    ]);
    if (document.getElementById("pendingCount"))  document.getElementById("pendingCount").textContent  = p.total  ?? "—";
    if (document.getElementById("approvedCount")) document.getElementById("approvedCount").textContent = a.total ?? "—";
    if (document.getElementById("rejectedCount")) document.getElementById("rejectedCount").textContent = r.total ?? "—";
  } catch (e) {
    console.warn("Status count fetch failed", e);
  }
}