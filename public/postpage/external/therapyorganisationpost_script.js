const API_BASE     = "/therapy";
const CACHE_KEY    = "therapy_org_mine_data";
const CACHE_TS_KEY = "therapy_org_mine_ts";
const SEVEN_DAYS   = 7 * 24 * 60 * 60 * 1000;
const PAGE_SIZE    = 10;

let userEmail     = null;
let editingId     = null;
let selectedFiles = [];
let currentFilter = "all";
let currentPage   = 1;
let allMyPosts    = [];

// ---------- DOM REFS ----------
const els = {
  organisationName: document.getElementById("organisationName"),
  abn: document.getElementById("abn"),
  website: document.getElementById("website"),
  businessAddress: document.getElementById("businessAddress"),
  fullName: document.getElementById("fullName"),
  contactRole: document.getElementById("contactRole"),
  contactNumber: document.getElementById("contactNumber"),
  email: document.getElementById("email"),
  ndisStatus: document.getElementById("ndisStatus"),
  ndisProviderNumber: document.getElementById("ndisProviderNumber"),
  services: document.getElementById("services"),
  statesServiced: document.getElementById("statesServiced"),
  serviceDeliveryMethod: document.getElementById("serviceDeliveryMethod"),
  typeOfClients: document.getElementById("typeOfClients"),
  fundingTypeAccepted: document.getElementById("fundingTypeAccepted"),
  aboutYou: document.getElementById("aboutYou"),
  photoFiles: document.getElementById("photoFiles"),
  photoPreview: document.getElementById("photoPreview"),
  createBtn: document.getElementById("createBtn"),
  updateBtn: document.getElementById("updateBtn"),
  resetBtn: document.getElementById("resetBtn"),
  status: document.getElementById("status"),
  postsList: document.getElementById("postsList"),
  formAlert: document.getElementById("formAlert"),
  formTitle: document.getElementById("formTitle"),
  userEmailDisplay: document.getElementById("userEmail")
};

// ---------- INIT ----------
async function init() {
  const token = localStorage.getItem('token');
  if (token) {
    try {
      const res = await fetch('/me', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        userEmail = data.email;
        els.userEmailDisplay.textContent = data.email;
        await loadMyPosts();
      } else {
        handleNotLoggedIn();
      }
    } catch {
      handleNotLoggedIn();
    }
  } else {
    handleNotLoggedIn();
  }
}

function handleNotLoggedIn() {
  localStorage.removeItem('token');
  window.location.href = "../login.html?redirect=" + encodeURIComponent(window.location.href);
}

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
  return s.toString().replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
}

function validateABN(abn) {
  const cleanABN = abn.replace(/\s/g, "");
  if (!/^\d{11}$/.test(cleanABN)) return false;
  
  const weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  let sum = 0;
  for (let i = 0; i < 11; i++) {
    let digit = parseInt(cleanABN[i]);
    if (i === 0) digit -= 1;
    sum += digit * weights[i];
  }
  return sum % 89 === 0;
}

// ---------- FORM HANDLING ----------
function getSelectedCheckboxes(container) {
  return Array.from(container.querySelectorAll('input[type="checkbox"]:checked')).map(cb => cb.value);
}

function setSelectedCheckboxes(container, values) {
  if (!values) return;
  container.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    cb.checked = values.includes(cb.value);
  });
}

function collectForm() {
  const services = getSelectedCheckboxes(els.services);
  const states = getSelectedCheckboxes(els.statesServiced);
  const delivery = getSelectedCheckboxes(els.serviceDeliveryMethod);
  const clients = getSelectedCheckboxes(els.typeOfClients);
  const funding = getSelectedCheckboxes(els.fundingTypeAccepted);
  
  const abnValue = els.abn.value.trim();
  if (!validateABN(abnValue)) {
    showFormAlert("Invalid ABN format. Must be a valid 11-digit Australian Business Number.", "error");
    return null;
  }

  if (services.length === 0) { showFormAlert("Select at least one Service", "error"); return null; }
  if (states.length === 0) { showFormAlert("Select at least one State", "error"); return null; }
  if (delivery.length === 0) { showFormAlert("Select at least one Delivery Method", "error"); return null; }
  if (clients.length === 0) { showFormAlert("Select at least one Client Group", "error"); return null; }
  if (funding.length === 0) { showFormAlert("Select at least one Funding Type", "error"); return null; }
  
  return {
    postType: "organisation",
    organisationName: els.organisationName.value.trim(),
    abn: abnValue,
    website: els.website.value.trim(),
    businessAddress: els.businessAddress.value.trim(),
    fullName: els.fullName.value.trim(), // Primary Contact Person
    contactRole: els.contactRole.value.trim(),
    contactNumber: els.contactNumber.value.trim(),
    email: els.email.value.trim(),
    ndisStatus: els.ndisStatus.value,
    ndisProviderNumber: els.ndisProviderNumber.value.trim(),
    services: services,
    statesServiced: states,
    serviceDeliveryMethod: delivery,
    typeOfClients: clients,
    fundingTypeAccepted: funding,
    aboutYou: els.aboutYou.value.trim()
  };
}

function fillForm(post) {
  els.organisationName.value = post.organisationName || "";
  els.abn.value = post.abn || "";
  els.website.value = post.website || "";
  els.businessAddress.value = post.businessAddress || "";
  els.fullName.value = post.fullName || "";
  els.contactRole.value = post.contactRole || "";
  els.contactNumber.value = post.contactNumber || "";
  els.email.value = post.email || "";
  els.ndisStatus.value = post.ndisStatus || "";
  els.ndisProviderNumber.value = post.ndisProviderNumber || "";
  
  setSelectedCheckboxes(els.services, post.services);
  setSelectedCheckboxes(els.statesServiced, post.statesServiced);
  setSelectedCheckboxes(els.serviceDeliveryMethod, post.serviceDeliveryMethod);
  setSelectedCheckboxes(els.typeOfClients, post.typeOfClients);
  setSelectedCheckboxes(els.fundingTypeAccepted, post.fundingTypeAccepted);
  
  els.aboutYou.value = post.aboutYou || "";
  renderPhotoPreview(post.photo ? [post.photo] : []);
}

function resetForm() {
  editingId = null;
  selectedFiles = [];
  els.organisationName.value = "";
  els.abn.value = "";
  els.website.value = "";
  els.businessAddress.value = "";
  els.fullName.value = "";
  els.contactRole.value = "";
  els.contactNumber.value = "";
  els.email.value = "";
  els.ndisStatus.value = "";
  els.ndisProviderNumber.value = "";
  
  els.services.querySelectorAll('input').forEach(i => i.checked = false);
  els.statesServiced.querySelectorAll('input').forEach(i => i.checked = false);
  els.serviceDeliveryMethod.querySelectorAll('input').forEach(i => i.checked = false);
  els.typeOfClients.querySelectorAll('input').forEach(i => i.checked = false);
  els.fundingTypeAccepted.querySelectorAll('input').forEach(i => i.checked = false);
  
  els.aboutYou.value = "";
  els.photoFiles.value = "";
  els.photoPreview.innerHTML = "";
  els.createBtn.style.display = "inline-flex";
  els.updateBtn.style.display = "none";
  els.formTitle.textContent = "Organisation Registration";
}

// ---------- PHOTO HANDLING ----------
function renderPhotoPreview(existingPhotos = []) {
  els.photoPreview.innerHTML = "";
  for (const url of existingPhotos) {
    const wrap = document.createElement("div");
    wrap.className = "thumb-wrap";
    wrap.innerHTML = `
      <img src="${url}" />
      <button class="remove-photo" data-url="${url}" title="Remove">×</button>
    `;
    els.photoPreview.appendChild(wrap);
  }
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
  if (files.length > 0) selectedFiles = [files[0]];
  renderPhotoPreview();
});

els.photoPreview.addEventListener("click", async (e) => {
  if (e.target.classList.contains("remove-photo")) {
    const url = e.target.dataset.url;
    const index = e.target.dataset.index;
    if (url && editingId) {
      if (!confirm("Delete this logo?")) return;
      try {
        const res = await fetch(`${API_BASE}/${editingId}/photo`, {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${localStorage.getItem('token')}`
          },
          body: JSON.stringify({ photoUrl: url })
        });
        const data = await res.json();
        if (data.success) {
          clearMineCache();
          renderPhotoPreview([]);
        }
      } catch (err) { console.error(err); }
    } else if (index !== undefined) {
      selectedFiles.splice(parseInt(index), 1);
      renderPhotoPreview();
    }
  }
});

// ---------- CREATE POST ----------
els.createBtn.addEventListener("click", async () => {
  const data = collectForm();
  if (!data) return;
  
  els.createBtn.disabled = true;
  els.createBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Creating...`;
  
  try {
    const res = await fetch(`${API_BASE}/post`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${localStorage.getItem('token')}`
      },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if (!result.success) {
      showFormAlert(result.message || "Failed to create post", "error");
      return;
    }
    
    const postId = result.post._id;
    if (selectedFiles.length > 0) {
      const formData = new FormData();
      formData.append("photos", selectedFiles[0]);
      await fetch(`${API_BASE}/${postId}/photo`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${localStorage.getItem('token')}` },
        body: formData
      });
    }
    
    showFormAlert("Organisation registered! Awaiting approval.", "success");
    clearMineCache();
    resetForm();
    await loadMyPosts();
  } catch (err) {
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
  if (!data) return;
  
  els.updateBtn.disabled = true;
  els.updateBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Saving...`;
  
  try {
    const res = await fetch(`${API_BASE}/${editingId}`, {
      method: "PATCH",
      headers: { 
        "Content-Type": "application/json", 
        "Authorization": `Bearer ${localStorage.getItem('token')}` 
      },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if (!result.success) {
      showFormAlert(result.message || "Failed to update", "error");
      return;
    }
    
    if (selectedFiles.length > 0) {
      const formData = new FormData();
      formData.append("photos", selectedFiles[0]);
      await fetch(`${API_BASE}/${editingId}/photo`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${localStorage.getItem('token')}` },
        body: formData
      });
    }
    
    showFormAlert("Updated successfully!", "success");
    clearMineCache();
    resetForm();
    await loadMyPosts();
  } catch (err) {
    showFormAlert("Error updating", "error");
  } finally {
    els.updateBtn.disabled = false;
    els.updateBtn.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Save Changes`;
  }
});

els.resetBtn.addEventListener("click", resetForm);

function clearMineCache() {
  localStorage.removeItem(CACHE_KEY);
  localStorage.removeItem(CACHE_TS_KEY);
  allMyPosts  = [];
  currentPage = 1;
}

// ---------- PAGINATION RENDERER ----------
function renderPaginatedPosts() {
  const filtered = currentFilter === "all"
    ? allMyPosts
    : allMyPosts.filter(p => p.status === currentFilter);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = 1;

  const page = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  renderPosts(page);
  renderPagination(filtered.length, totalPages);
}

function renderPagination(total, totalPages) {
  let pager = document.getElementById("postsPagination");
  if (!pager) {
    pager = document.createElement("div");
    pager.id = "postsPagination";
    pager.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:16px;";
    els.postsList.parentElement.appendChild(pager);
  }
  if (totalPages <= 1) { pager.innerHTML = ""; return; }

  const btn = (label, pg, active) =>
    `<button onclick="goToPage(${pg})" style="display:inline-flex;align-items:center;justify-content:center;` +
    `min-width:36px;height:36px;padding:0 10px;border-radius:10px;` +
    `border:1px solid var(--border,rgba(0,0,0,0.12));cursor:pointer;font-size:.85rem;font-weight:600;transition:.2s;` +
    (active ? `background:var(--primary,#4f46e5);color:#fff;border-color:var(--primary,#4f46e5);` : `background:var(--bg-card,#fff);color:var(--text-main,#111);`) +
    `">${label}</button>`;

  let html = `<span style="font-size:.85rem;color:var(--text-muted);margin-right:4px;">Page:</span>`;
  if (currentPage > 1) html += btn('<i class="fa-solid fa-chevron-left"></i>', currentPage - 1, false);

  let start = Math.max(1, Math.min(currentPage - 3, totalPages - 6));
  let end   = Math.min(totalPages, start + 6);

  if (start > 1) html += btn(1, 1, false) + `<span style="padding:0 4px;color:var(--text-muted);">…</span>`;
  for (let i = start; i <= end; i++) html += btn(i, i, i === currentPage);
  if (end < totalPages) html += `<span style="padding:0 4px;color:var(--text-muted);">…</span>` + btn(totalPages, totalPages, false);

  if (currentPage < totalPages) html += btn('<i class="fa-solid fa-chevron-right"></i>', currentPage + 1, false);
  html += `<span style="font-size:.8rem;color:var(--text-muted);margin-left:4px;">(${total} total)</span>`;
  pager.innerHTML = html;
}

function goToPage(n) {
  currentPage = n;
  renderPaginatedPosts();
  els.postsList.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- LOAD MY POSTS ----------
async function fetchAndCacheMyPosts(showLoader = true) {
  if (showLoader) {
    els.postsList.innerHTML = `<div class="loading"><div class="spinner"></div><div style="margin-top:10px">Loading your posts…</div></div>`;
  }
  const token = localStorage.getItem('token');
  const res   = await fetch(`${API_BASE}/mine`, { headers: { "Authorization": `Bearer ${token}` } });
  const data  = await res.json();

  if (!data.success) {
    els.postsList.innerHTML = `<div class="alert alert-error">Failed to load posts. Please try the Refresh button.</div>`;
    return;
  }

  allMyPosts = data.data || [];
  localStorage.setItem(CACHE_KEY,    JSON.stringify(allMyPosts));
  localStorage.setItem(CACHE_TS_KEY, Date.now().toString());
  currentPage = 1;
  renderPaginatedPosts();
}

async function loadMyPosts() {
  try {
    const cached   = localStorage.getItem(CACHE_KEY);
    const cachedTs = localStorage.getItem(CACHE_TS_KEY);
    const token    = localStorage.getItem('token');

    if (cached && cachedTs && (Date.now() - Number(cachedTs)) < SEVEN_DAYS) {
      try {
        allMyPosts = JSON.parse(cached);
        console.log("[Cache] Rendering from localStorage immediately");
        renderPaginatedPosts();

        const tsRes  = await fetch(`${API_BASE}/mine/last-update`, { headers: { "Authorization": `Bearer ${token}` } });
        const tsData = await tsRes.json();

        if (tsData.success && tsData.timestamp <= Number(cachedTs) && tsData.total === allMyPosts.length) {
          console.log("[Cache] Valid — skipping DB fetch");
          return;
        }
        console.log("[Cache] Stale — refreshing silently");
        await fetchAndCacheMyPosts(false);
        return;
      } catch (e) {
        console.warn("[Cache] Validation error, falling back", e);
      }
    }
    await fetchAndCacheMyPosts();
  } catch (err) {
    console.error(err);
    els.postsList.innerHTML = `<div class="alert alert-error">Error loading posts. Please try the Refresh button.</div>`;
  }
}

function renderPosts(posts) {  // receives the current PAGE slice only
  if (posts.length === 0) {
    els.postsList.innerHTML = `<div class="small muted" style="text-align:center;padding:20px">No posts found.</div>`;
    return;
  }
  
  els.postsList.innerHTML = posts.map(p => `
    <div class="post">
      <div class="status-badge status-${p.status}">${p.status.toUpperCase()}</div>
      <div style="font-size:0.8rem; color:var(--primary); font-weight:700; margin-bottom:4px;">${p.postType?.toUpperCase() || 'THERAPIST'}</div>
      <strong style="color:var(--text-main);font-size:1.1rem">${escapeHtml(p.postType === 'organisation' ? p.organisationName : p.fullName)}</strong>
      <div class="muted" style="margin-top:4px"><i class="fa-solid fa-location-dot"></i> ${escapeHtml(p.postType === 'organisation' ? p.businessAddress : p.serviceLocation)}</div>
      <div class="meta" style="margin-top:8px">${p.services.map(s => `<span class="tag">${escapeHtml(s)}</span>`).join(" ")}</div>
      ${p.photo ? `<div class="thumbs" style="margin-top:8px"><img src="${p.photo}" style="width:80px;height:80px;border-radius:10px;object-fit:cover;" /></div>` : ""}
      <div class="actions">
        <button class="btn-base btn-ghost" onclick="loadPostForEdit('${p._id}')"><i class="fa-solid fa-pen"></i> Edit</button>
        <button class="btn-base btn-warn" onclick="deletePost('${p._id}')"><i class="fa-solid fa-trash"></i> Delete</button>
        <button class="btn-base btn-info" onclick="viewInterestedUsers('${p._id}')"><i class="fa-solid fa-users"></i> Interests (${p.interested?.length || 0})</button>
        ${p.status === "approved" ? `<a href="/details/therapy-detail.html?id=${p._id}" target="_blank" class="btn-base btn-primary"><i class="fa-solid fa-eye"></i> View</a>` : ""}
      </div>
    </div>
  `).join("");
}

async function viewInterestedUsers(postId) {
  let modal = document.getElementById("interestModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "interestModal";
    modal.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.8);display:flex;align-items:center;justify-content:center;z-index:3000;backdrop-filter:blur(5px);";
    modal.innerHTML = `
      <div style="background:var(--bg-card);width:90%;max-width:600px;padding:30px;border-radius:20px;max-height:80vh;overflow-y:auto;position:relative;border:var(--border);">
        <button onclick="this.closest('#interestModal').remove()" style="position:absolute;top:20px;right:20px;background:none;border:none;font-size:1.5rem;cursor:pointer;color:var(--text-main);">&times;</button>
        <h2 style="margin-bottom:20px;color:var(--text-main);">Interested Parties</h2>
        <div id="interestList">Loading...</div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
  }

  const list = document.getElementById("interestList");
  try {
    const res = await fetch(`${API_BASE}/${postId}/interest`, {
      headers: { "Authorization": `Bearer ${localStorage.getItem('token')}` }
    });
    const data = await res.json();
    if (data.success && data.data.length > 0) {
      list.innerHTML = data.data.map(u => `
        <div style="background:rgba(0,0,0,0.02);padding:15px;border-radius:12px;margin-bottom:10px;border:1px solid rgba(0,0,0,0.05);">
          <div style="font-weight:600;font-size:1.1rem;">${escapeHtml(u.name)}</div>
          <div style="font-size:0.9rem;color:var(--text-muted);margin-top:4px;">
            ${u.email ? `<span><i class="fa-solid fa-envelope"></i> ${escapeHtml(u.email)}</span>` : ""}
            ${u.phone ? `<span style="margin-left:10px;"><i class="fa-solid fa-phone"></i> ${escapeHtml(u.phone)}</span>` : ""}
          </div>
          ${u.message ? `<div style="margin-top:8px;font-size:0.95rem;background:white;padding:10px;border-radius:8px;">${escapeHtml(u.message)}</div>` : ""}
          <div style="font-size:0.8rem;color:var(--text-muted);margin-top:8px;text-align:right;">${new Date(u.createdAt).toLocaleString()}</div>
        </div>
      `).join("");
    } else {
      list.innerHTML = `<div class="alert alert-info">No interests yet.</div>`;
    }
  } catch (e) { list.innerHTML = "Error loading data"; }
}

async function loadPostForEdit(id) {
  try {
    const res = await fetch(`${API_BASE}/${id}`);
    const json = await res.json();
    if (json.success) {
      editingId = id;
      selectedFiles = [];
      fillForm(json.data);
      els.createBtn.style.display = "none";
      els.updateBtn.style.display = "inline-flex";
      els.formTitle.textContent = "Edit Organisation Registration";
      document.getElementById("formCard").scrollIntoView({ behavior: "smooth" });
    }
  } catch (err) { console.error(err); }
}

async function deletePost(id) {
  if (!confirm("Delete this post?")) return;
  try {
    const res = await fetch(`${API_BASE}/${id}`, {
      method: "DELETE",
      headers: { "Authorization": `Bearer ${localStorage.getItem('token')}` }
    });
    if (res.ok) {
      clearMineCache();
      await loadMyPosts();
    }
  } catch (err) { console.error(err); }
}

document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.addEventListener("click", (e) => {
    document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    e.currentTarget.classList.add("active");
    currentFilter = e.currentTarget.dataset.filter;
    currentPage = 1;
    if (allMyPosts.length > 0) {
      renderPaginatedPosts();
    } else {
      loadMyPosts();
    }
  });
});

document.getElementById("refreshBtn").addEventListener("click", () => {
  clearMineCache();
  loadMyPosts();
});

// NDIS Number Toggle
els.ndisStatus.addEventListener("change", function() {
  const group = document.getElementById("ndisNumberGroup");
  if (this.value === "Registered NDIS Provider") {
    group.style.display = "block";
  } else {
    group.style.display = "none";
    els.ndisProviderNumber.value = "";
  }
});

init();
