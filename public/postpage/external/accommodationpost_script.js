const API_BASE = "/accommodation";
let userEmail = null;
let editingId = null;
let selectedFiles = [];
let currentFilter = "all";
let token = null;

// Caching + Pagination
const CACHE_PRE  = "acc_mine_";       // acc_mine_{filter}_p{N}
const CACHE_META = "acc_mine_meta_";  // acc_mine_meta_{filter} → {total,pages}
const CACHE_TS   = "acc_mine_ts";     // shared last-fetch timestamp
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;
const PAGE_SIZE  = 10;
let currentPage  = 1;
let totalPages   = 1;
let totalCount   = 0;

function pageKey(filter, page) { return `${CACHE_PRE}${filter}_p${page}`; }
function metaKey(filter)       { return `${CACHE_META}${filter}`; }

function clearMineCache() {
  Object.keys(localStorage)
    .filter(k => k.startsWith("acc_mine_"))
    .forEach(k => localStorage.removeItem(k));
  currentPage = 1; totalPages = 1; totalCount = 0;
}

// ---------- INIT ----------
async function init() {
  // Check if logged in
  token = localStorage.getItem("token");

  if (!token) {
    window.location.href = "../login.html?redirect=" + encodeURIComponent(window.location.href);
    return;
  }

  // Fetch user info from /me
  try {
    const res = await fetch('/me', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    if (data.success) {
      userEmail = data.email;
      document.getElementById("userEmail").textContent = userEmail;
      await loadMyPosts();
    } else {
      localStorage.removeItem('token');
      window.location.href = "../login.html?redirect=" + encodeURIComponent(window.location.href);
    }
  } catch (err) {
    console.error(err);
    localStorage.removeItem('token');
    window.location.href = "../login.html?redirect=" + encodeURIComponent(window.location.href);
  }
}

// ---------- DOM REFS ----------
const els = {
  title: document.getElementById("title"),
  location: document.getElementById("location"),
  state: document.getElementById("state"),
  fundingEligibility: document.getElementById("fundingEligibility"),
  designCategory: document.getElementById("designCategory"),
  silAvailability: document.getElementById("silAvailability"),
  respiteAvailability: document.getElementById("respiteAvailability"),
  stayLength: document.getElementById("stayLength"),
  accWheel: document.getElementById("accWheel"),
  accSmart: document.getElementById("accSmart"),
  accHoist: document.getElementById("accHoist"),
  description: document.getElementById("description"),
  contactPhone: document.getElementById("contactPhone"),
  photoFiles: document.getElementById("photoFiles"),
  photoPreview: document.getElementById("photoPreview"),
  createBtn: document.getElementById("createBtn"),
  updateBtn: document.getElementById("updateBtn"),
  resetBtn: document.getElementById("resetBtn"),
  status: document.getElementById("status"),
  postsList: document.getElementById("postsList"),
  formAlert: document.getElementById("formAlert"),
  formTitle: document.getElementById("formTitle")
};

// ---------- HELPERS ----------
function showStatus(msg, type = "info") {
  els.status.innerHTML = `<div class="alert alert-${type}">${msg}</div>`;
  setTimeout(() => els.status.innerHTML = "", 5000);
}

function showFormAlert(msg, type = "info") {
  els.formAlert.innerHTML = `<div class="alert alert-${type}">${msg}</div>`;
  setTimeout(() => els.formAlert.innerHTML = "", 5000);
}

function escapeHtml(s) {
  if (!s) return "";
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// ---------- FORM HANDLING ----------
function collectForm() {
  return {
    posterEmail: userEmail,
    title: els.title.value.trim(),
    location: els.location.value.trim(),
    state: els.state.value,
    fundingEligibility: els.fundingEligibility.value,
    designCategory: els.designCategory.value,
    silAvailability: els.silAvailability.value,
    respiteAvailability: els.respiteAvailability.value,
    stayLength: els.stayLength.value || null,
    accessibilityFeatures: [
      els.accWheel.checked ? "Wheelchair Accessible" : null,
      els.accSmart.checked ? "Smart Home" : null,
      els.accHoist.checked ? "Hoist Ready" : null
    ].filter(Boolean),
    description: els.description.value.trim(),
    contactPhone: els.contactPhone.value.trim()
  };
}

function fillForm(post) {
  els.title.value = post.title || "";
  els.location.value = post.location || "";
  if (els.state) els.state.value = post.state || "";
  els.fundingEligibility.value = post.fundingEligibility || "NDIS Funded";
  els.designCategory.value = post.designCategory || "Improved Livability";
  els.silAvailability.value = post.silAvailability || "No";
  els.respiteAvailability.value = post.respiteAvailability || "No";
  els.stayLength.value = post.stayLength || "";
  els.accWheel.checked = (post.accessibilityFeatures || []).includes("Wheelchair Accessible");
  els.accSmart.checked = (post.accessibilityFeatures || []).includes("Smart Home");
  els.accHoist.checked = (post.accessibilityFeatures || []).includes("Hoist Ready");
  els.description.value = post.description || "";
  els.contactPhone.value = post.contactPhone || "";
  renderPhotoPreview(post.photos || []);
}

function resetForm() {
  editingId = null;
  selectedFiles = [];
  els.title.value = "";
  els.location.value = "";
  if (els.state) els.state.value = "";
  els.fundingEligibility.value = "NDIS Funded";
  els.designCategory.value = "Improved Livability";
  els.silAvailability.value = "No";
  els.respiteAvailability.value = "No";
  els.stayLength.value = "";
  els.accWheel.checked = false;
  els.accSmart.checked = false;
  els.accHoist.checked = false;
  els.description.value = "";
  els.contactPhone.value = "";
  els.photoFiles.value = "";
  els.photoPreview.innerHTML = "";
  els.createBtn.style.display = "inline-flex";
  els.updateBtn.style.display = "none";
  els.formTitle.textContent = "Create Accommodation Post";
  showFormAlert("Form reset", "info");
}

// ---------- PHOTO HANDLING ----------
function renderPhotoPreview(existingPhotos = []) {
  els.photoPreview.innerHTML = "";

  // Show existing photos (from server)
  for (const url of existingPhotos) {
    const wrap = document.createElement("div");
    wrap.className = "thumb-wrap";
    wrap.innerHTML = `
      <img src="${url}" />
      <button class="remove-photo" data-url="${url}" title="Remove">×</button>
    `;
    els.photoPreview.appendChild(wrap);
  }

  // Show newly selected files
  for (let i = 0; i < selectedFiles.length; i++) {
    const file = selectedFiles[i];
    const reader = new FileReader();
    reader.onload = (e) => {
      const wrap = document.createElement("div");
      wrap.className = "thumb-wrap";
      wrap.innerHTML = `
        <img src="${e.target.result}" />
        <button class="remove-photo" data-index="${i}" title="Remove">×</button>
      `;
      els.photoPreview.appendChild(wrap);
    };
    reader.readAsDataURL(file);
  }
}

els.photoFiles.addEventListener("change", (e) => {
  const files = Array.from(e.target.files);
  selectedFiles = [...selectedFiles, ...files];
  if (selectedFiles.length > 10) {
    showFormAlert("Maximum 10 photos allowed", "error");
    selectedFiles = selectedFiles.slice(0, 10);
  }
  renderPhotoPreview(editingId ? [] : []);
});

// Delegate remove photo
els.photoPreview.addEventListener("click", async (e) => {
  if (e.target.classList.contains("remove-photo")) {
    const url = e.target.dataset.url;
    const index = e.target.dataset.index;

    if (url && editingId) {
      // Remove from server
      if (!confirm("Delete this photo from server?")) return;
      try {
        const res = await fetch(`${API_BASE}/${editingId}/photo`, {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({ photoUrl: url }) // No need for posterEmail, handled by backend auth
        });
        const data = await res.json();
        if (data.success) {
          showFormAlert("Photo deleted", "success");
          clearMineCache();
          // Reload post to update
          const postRes = await fetch(`${API_BASE}/${editingId}`);
          const postData = await postRes.json();
          if (postData.success) fillForm(postData.data);
        } else {
          showFormAlert(data.message || "Failed to delete photo", "error");
        }
      } catch (err) {
        showFormAlert("Error deleting photo", "error");
      }
    } else if (index !== undefined) {
      // Remove from selectedFiles
      selectedFiles.splice(parseInt(index), 1);
      renderPhotoPreview();
    }
  }
});

// ---------- CREATE POST ----------
els.createBtn.addEventListener("click", async () => {
  const data = collectForm();
  if (!data.title || !data.location || !data.description) {
    showFormAlert("Title, location, and description are required", "error");
    return;
  }
  if (!data.state) {
    showFormAlert("Please select a state", "error");
    return;
  }
  // Enforce minimum 5 photos
  const existingCount = 0; // new post has no existing photos
  const totalPhotos = selectedFiles.length + existingCount;
  if (totalPhotos < 5) {
    showFormAlert(`Please upload at least 5 photos (you have ${totalPhotos})`, "error");
    return;
  }

  els.createBtn.disabled = true;
  els.createBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Creating...`;

  try {
    // Create post
    const res = await fetch(`${API_BASE}/post`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(data)
    });
    const result = await res.json();

    if (!result.success) {
      showFormAlert(result.message || "Failed to create post", "error");
      return;
    }

    const postId = result.post._id;

    // Upload photos if any
    if (selectedFiles.length > 0) {
      const formData = new FormData();
      for (const file of selectedFiles) {
        formData.append("photos", file);
      }

      const photoRes = await fetch(`${API_BASE}/${postId}/photo`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }, // Add auth for photo upload too
        body: formData
      });
      const photoResult = await photoRes.json();
      if (!photoResult.success) {
        showFormAlert("Post created but photo upload failed", "error");
      }
    }

    showFormAlert("Post created successfully! Awaiting admin approval.", "success");
    clearMineCache();
    resetForm();
    await loadMyPosts();
  } catch (err) {
    console.error(err);
    showFormAlert("Error creating post", "error");
  } finally {
    els.createBtn.disabled = false;
    els.createBtn.innerHTML = `<i class="fa-solid fa-plus"></i> Create Post`;
  }
});

// ---------- UPDATE POST ----------
els.updateBtn.addEventListener("click", async () => {
  if (!editingId) return;

  const data = collectForm();
  if (!data.title || !data.location || !data.description) {
    showFormAlert("Title, location, and description are required", "error");
    return;
  }

  els.updateBtn.disabled = true;
  els.updateBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Saving...`;

  try {
    // Update post data
    const res = await fetch(`${API_BASE}/${editingId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(data)
    });
    const result = await res.json();

    if (!result.success) {
      showFormAlert(result.message || "Failed to update post", "error");
      return;
    }

    // Upload new photos if any
    if (selectedFiles.length > 0) {
      const formData = new FormData();
      for (const file of selectedFiles) {
        formData.append("photos", file);
      }

      const photoRes = await fetch(`${API_BASE}/${editingId}/photo`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }, // Also secure this
        body: formData
      });
      const photoResult = await photoRes.json();
      if (!photoResult.success) {
        showFormAlert("Post updated but photo upload failed", "error");
      }
    }

    showFormAlert("Post updated successfully!", "success");
    clearMineCache();
    resetForm();
    await loadMyPosts();
  } catch (err) {
    console.error(err);
    showFormAlert("Error updating post", "error");
  } finally {
    els.updateBtn.disabled = false;
    els.updateBtn.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Save Changes`;
  }
});

els.resetBtn.addEventListener("click", resetForm);

// ---------- PAGINATION RENDERER ----------
function renderPagination(total, pages) {
  let pager = document.getElementById("postsPagination");
  if (!pager) {
    pager = document.createElement("div");
    pager.id = "postsPagination";
    pager.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:16px;";
    els.postsList.parentElement.appendChild(pager);
  }
  if (pages <= 1) { pager.innerHTML = ""; return; }

  const s = (active) =>
    `display:inline-flex;align-items:center;justify-content:center;min-width:36px;height:36px;` +
    `padding:0 10px;border-radius:10px;border:1px solid var(--border-color,rgba(0,0,0,0.12));` +
    `cursor:pointer;font-size:.85rem;font-weight:600;transition:.2s;` +
    (active ? `background:var(--primary,#4f46e5);color:#fff;border-color:var(--primary,#4f46e5);`
            : `background:var(--bg-card,#fff);color:var(--text-main,#111);`);

  let html = `<span style="font-size:.85rem;color:var(--text-muted);margin-right:4px;">Page:</span>`;
  if (currentPage > 1) html += `<button onclick="goToPage(${currentPage-1})" style="${s(false)}"><i class="fa-solid fa-chevron-left"></i></button>`;

  let st = Math.max(1, Math.min(currentPage - 3, pages - 6));
  let en = Math.min(pages, st + 6);
  if (st > 1) html += `<button onclick="goToPage(1)" style="${s(false)}">1</button><span style="padding:0 4px;color:var(--text-muted);">…</span>`;
  for (let i = st; i <= en; i++) html += `<button onclick="goToPage(${i})" style="${s(i===currentPage)}">${i}</button>`;
  if (en < pages) html += `<span style="padding:0 4px;color:var(--text-muted);">…</span><button onclick="goToPage(${pages})" style="${s(false)}">${pages}</button>`;

  if (currentPage < pages) html += `<button onclick="goToPage(${currentPage+1})" style="${s(false)}"><i class="fa-solid fa-chevron-right"></i></button>`;
  html += `<span style="font-size:.8rem;color:var(--text-muted);margin-left:4px;">(${total} total)</span>`;
  pager.innerHTML = html;
}

// ---------- FETCH A PAGE (with per-page cache) ----------
async function fetchPage(page, showLoader = true) {
  if (showLoader) {
    els.postsList.innerHTML = `<div class="loading"><div class="spinner"></div><div style="margin-top:10px">Loading your posts…</div></div>`;
  }
  const statusParam = currentFilter !== "all" ? `&status=${currentFilter}` : "";
  const res  = await fetch(`${API_BASE}/mine?page=${page}&limit=${PAGE_SIZE}${statusParam}`, {
    headers: { "Authorization": `Bearer ${token}` }
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.message || "Fetch failed");

  totalCount = data.totalCount;
  totalPages = data.totalPages;

  // Cache this page safely (ignore quota errors)
  try {
    localStorage.setItem(pageKey(currentFilter, page), JSON.stringify(data.data || []));
    localStorage.setItem(metaKey(currentFilter), JSON.stringify({ total: totalCount, pages: totalPages }));
    localStorage.setItem(CACHE_TS, Date.now().toString());
  } catch (e) { /* quota exceeded — skip caching, still render */ }

  return data.data || [];
}

// ---------- LOAD MY POSTS ----------
async function loadMyPosts() {
  try {
    const cachedTs   = localStorage.getItem(CACHE_TS);
    const cachedPage = localStorage.getItem(pageKey(currentFilter, currentPage));
    const cachedMeta = localStorage.getItem(metaKey(currentFilter));

    if (cachedTs && cachedPage && cachedMeta && (Date.now() - Number(cachedTs)) < SEVEN_DAYS) {
      // Render from cache immediately
      const meta = JSON.parse(cachedMeta);
      totalCount = meta.total; totalPages = meta.pages;
      console.log("[Cache] Rendering page", currentPage, "from localStorage");
      renderPosts(JSON.parse(cachedPage));
      renderPagination(totalCount, totalPages);

      // Background validate
      try {
        const allMeta = localStorage.getItem(metaKey("all"));
        const allTotal = allMeta ? JSON.parse(allMeta).total : totalCount;
        const tsRes  = await fetch(`${API_BASE}/mine/last-update`, { headers: { "Authorization": `Bearer ${token}` } });
        const tsData = await tsRes.json();
        if (tsData.success && tsData.timestamp <= Number(cachedTs) && tsData.total === allTotal) {
          console.log("[Cache] Valid — skipping DB fetch");
          return;
        }
        console.log("[Cache] Stale — clearing and re-fetching");
        clearMineCache();
      } catch (e) { /* ignore validation errors */ }
    }

    // Fetch from server
    const posts = await fetchPage(currentPage);
    renderPosts(posts);
    renderPagination(totalCount, totalPages);
  } catch (err) {
    console.error(err);
    els.postsList.innerHTML = `<div class="alert alert-error">Error loading posts. Please try the Refresh button.</div>`;
  }
}

function goToPage(n) {
  currentPage = n;
  const cachedTs   = localStorage.getItem(CACHE_TS);
  const cachedPage = localStorage.getItem(pageKey(currentFilter, n));
  const cachedMeta = localStorage.getItem(metaKey(currentFilter));

  if (cachedTs && cachedPage && cachedMeta && (Date.now() - Number(cachedTs)) < SEVEN_DAYS) {
    const meta = JSON.parse(cachedMeta);
    totalCount = meta.total; totalPages = meta.pages;
    renderPosts(JSON.parse(cachedPage));
    renderPagination(totalCount, totalPages);
  } else {
    fetchPage(n, true)
      .then(posts => { renderPosts(posts); renderPagination(totalCount, totalPages); })
      .catch(err => {
        console.error(err);
        els.postsList.innerHTML = `<div class="alert alert-error">Error loading page. Please try again.</div>`;
      });
  }
  els.postsList.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderPosts(posts) {
  if (posts.length === 0) {
    els.postsList.innerHTML = `<div class="small muted" style="text-align:center;padding:20px"><i class="fa-solid fa-box-open" style="font-size: 2rem; opacity: 0.5; margin-bottom: 10px;"></i><br>No posts found in the '${currentFilter}' category.</div>`;
    return;
  }

  els.postsList.innerHTML = "";
  for (const post of posts) {
    const el = document.createElement("div");
    el.className = "post";

    const statusClass = `status-${post.status}`;
    const statusText = post.status.charAt(0).toUpperCase() + post.status.slice(1);
    const canEdit = post.status === "pending" || post.status === "rejected";

    el.innerHTML = `
      <div class="status-badge ${statusClass}">${statusText}</div>
      <strong style="color:var(--text-main);font-size:1.05rem">${escapeHtml(post.title || "(no title)")}</strong>
      <div class="muted" style="margin-top:4px"><i class="fa-solid fa-location-dot" style="margin-right: 5px;"></i>${escapeHtml(post.location || "")}${post.state ? ` <span style="font-size:0.8rem;background:rgba(79,70,229,0.1);color:var(--primary);padding:2px 7px;border-radius:10px;margin-left:4px;">${escapeHtml(post.state)}</span>` : ""}</div>
      <div class="meta">
        <div class="badge">${escapeHtml(post.designCategory || "")}</div>
        <div class="badge" style="background:rgba(79,70,229,0.07);color:var(--primary);">${escapeHtml(post.fundingEligibility || "")}</div>
        <div class="badge" style="background:rgba(79,70,229,0.07);color:var(--primary);">SIL: ${escapeHtml(post.silAvailability || "No")}</div>
        <div class="badge" style="background:rgba(79,70,229,0.07);color:var(--primary);">Respite: ${escapeHtml(post.respiteAvailability || "No")}</div>
      </div>
      ${post.accessibilityFeatures && post.accessibilityFeatures.length ? `<div class="meta">${post.accessibilityFeatures.map(a => `<span class="tag">${escapeHtml(a)}</span>`).join(" ")}</div>` : ""}
      <div style="margin-top:10px;font-size:.9rem; color: var(--text-muted);">${escapeHtml((post.description || "").slice(0, 150))}${(post.description || "").length > 150 ? "..." : ""}</div>
      ${post.photos && post.photos.length ? `<div class="thumbs" style="margin-top:8px">${post.photos.map(u => `<img src="${u}" />`).join("")}</div>` : ""}
      ${post.status === "rejected" && post.rejectionNote ? `<div class="note"><i class="fa-solid fa-triangle-exclamation" style="margin-right: 5px;"></i>Rejection reason: ${escapeHtml(post.rejectionNote)}</div>` : ""}
      <div class="actions">
        ${canEdit
          ? `<button class="btn-base btn-ghost" data-edit="${post._id}"><i class="fa-solid fa-pen-to-square"></i> Edit</button>`
          : `<span style="font-size:0.85rem;color:var(--text-muted);padding:8px 12px;border:1px solid rgba(0,0,0,0.1);border-radius:10px;"><i class="fa-solid fa-lock"></i> Approved — Admin Edit Only</span>`
        }
        ${post.status === "approved" ? `<a href="/accommodation.html?id=${post._id}" target="_blank" class="btn-base btn-primary"><i class="fa-solid fa-eye"></i> View Public</a>` : ""}
        ${post.interested && post.interested.length > 0 ? `<button class="btn-base btn-ok" data-interested="${post._id}"><i class="fa-solid fa-user-check"></i> Interested (${post.interested.length})</button>` : ""}
      </div>
      <div style="margin-top:8px;font-size:.8rem;color:var(--text-muted)">
        <i class="fa-solid fa-calendar-days" style="margin-right: 3px;"></i> Created: ${new Date(post.createdAt).toLocaleString()} | Updated: ${new Date(post.updatedAt).toLocaleString()}
      </div>
    `;

    els.postsList.appendChild(el);
  }

  // Attach event handlers
  els.postsList.querySelectorAll("[data-edit]").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      const id = e.currentTarget.dataset.edit;
      await loadPostForEdit(id);
    });
  });

  // Note: delete button removed — only admin can delete from admin panel

  // Note: Data-view button in original was mapped to anchor tag here for simplicity

  els.postsList.querySelectorAll("[data-interested]").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      const id = e.currentTarget.dataset.interested;
      await viewInterestedUsers(id);
    });
  });
}

// ---------- EDIT POST ----------
async function loadPostForEdit(id) {
  try {
    const res = await fetch(`${API_BASE}/${id}`);
    const data = await res.json();

    if (!data.success) {
      showFormAlert("Failed to load post", "error");
      return;
    }

    // Only allow editing pending or rejected posts
    if (data.data.status === "approved") {
      showFormAlert("Approved posts cannot be edited by users. Please contact admin.", "error");
      return;
    }

    editingId = id;
    selectedFiles = [];
    fillForm(data.data);
    els.createBtn.style.display = "none";
    els.updateBtn.style.display = "inline-flex";
    els.formTitle.textContent = "Edit Accommodation Post";

    // Scroll to form
    document.getElementById("formCard").scrollIntoView({ behavior: "smooth" });
    showFormAlert("Post loaded for editing", "info");
  } catch (err) {
    console.error(err);
    showFormAlert("Error loading post", "error");
  }
}

// ---------- DELETE POST ----------
async function deletePost(id) {
  if (!confirm("Are you sure you want to delete this post? This cannot be undone.")) {
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/${id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    const data = await res.json();

    if (data.success) {
      showStatus("Post deleted successfully", "success");
      clearMineCache();
      await loadMyPosts();
    } else {
      showStatus(data.message || "Failed to delete post", "error");
    }
  } catch (err) {
    console.error(err);
    showStatus("Error deleting post", "error");
  }
}

// ---------- VIEW INTERESTED USERS ----------
async function viewInterestedUsers(id) {
  try {
    const res = await fetch(`${API_BASE}/${id}/interested`, {
      headers: { "Authorization": `Bearer ${token}` }
    });
    const data = await res.json();

    if (!data.success) {
      alert("Failed to load interested users");
      return;
    }

    const users = data.data || [];
    if (users.length === 0) {
      alert("No interested users yet");
      return;
    }

    const list = document.getElementById("interestList");
    list.innerHTML = "";

    users.forEach(u => {
      const item = document.createElement("div");
      item.style.cssText = "background:rgba(0,0,0,0.03); padding:15px; border-radius:12px; margin-bottom:10px; border:1px solid rgba(0,0,0,0.05);";
      item.innerHTML = `
        <div style="display:flex; justify-content:space-between; margin-bottom:5px;">
          <strong>${escapeHtml(u.name)}</strong>
          <span style="font-size:0.85rem; color:var(--text-muted);">${new Date(u.createdAt).toLocaleDateString()}</span>
        </div>
        <div style="font-size:0.9rem; color:var(--text-muted); margin-bottom:8px;">
           <i class="fa-solid fa-envelope"></i> ${escapeHtml(u.email || "N/A")} &nbsp;|&nbsp; 
           <i class="fa-solid fa-phone"></i> ${escapeHtml(u.phone || "N/A")}
        </div>
        ${u.message ? `<div style="background:white; padding:10px; border-radius:8px; font-size:0.9rem; color:var(--text-main); border:1px solid rgba(0,0,0,0.05);">${escapeHtml(u.message)}</div>` : ""}
      `;
      list.appendChild(item);
    });

    const modal = document.getElementById("interestModal");
    modal.style.display = "flex";

    // Close handler
    document.getElementById("closeInterestModal").onclick = () => {
      modal.style.display = "none";
    };

    // Close on outside click
    modal.onclick = (e) => {
      if (e.target === modal) modal.style.display = "none";
    };

  } catch (err) {
    console.error(err);
    alert("Error loading interested users");
  }
}

// ---------- FILTER BUTTONS ----------
document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.addEventListener("click", (e) => {
    document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    e.currentTarget.classList.add("active");
    currentFilter = e.currentTarget.dataset.filter;
    currentPage = 1;   // reset to page 1 on filter change
    loadMyPosts();     // fetch from server (or per-page cache)
  });
});

// ---------- REFRESH ----------
document.getElementById("refreshBtn").addEventListener("click", () => {
  clearMineCache();
  loadMyPosts();
});

// ---------- INIT ----------
init();