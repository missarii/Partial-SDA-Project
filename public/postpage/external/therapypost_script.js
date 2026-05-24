const API_BASE = "/therapy";
const CACHE_KEY = "therapy_individual_mine_data";
const CACHE_TS_KEY = "therapy_individual_mine_ts";
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

let userEmail = null;
let editingId = null;
let selectedFiles = [];
let currentFilter = "all";

// ---------- DOM REFS ----------
const els = {
  fullName: document.getElementById("fullName"),
  services: document.getElementById("services"),
  state: document.getElementById("state"),
  serviceLocation: document.getElementById("serviceLocation"),
  contactNumber: document.getElementById("contactNumber"),
  email: document.getElementById("email"),
  qualifications: document.getElementById("qualifications"),
  aboutYou: document.getElementById("aboutYou"),
  description: document.getElementById("description"),
  fundingTypeAccepted: document.getElementById("fundingTypeAccepted"),
  typeOfClients: document.getElementById("typeOfClients"),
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
  const funding = getSelectedCheckboxes(els.fundingTypeAccepted);
  const clients = getSelectedCheckboxes(els.typeOfClients);
  
  if (funding.length === 0) {
    showFormAlert("At least one Funding Type must be selected", "error");
    return null;
  }
  if (clients.length === 0) {
    showFormAlert("At least one Type of Client must be selected", "error");
    return null;
  }
  
  return {
    fullName: els.fullName.value.trim(),
    services: [els.services.value], // Send as array for schema compatibility
    state: els.state.value,
    serviceLocation: els.serviceLocation.value.trim(),
    contactNumber: els.contactNumber.value.trim(),
    email: els.email.value.trim(),
    qualifications: els.qualifications.value.trim(),
    aboutYou: els.aboutYou.value.trim(),
    description: els.description.value.trim(),
    fundingTypeAccepted: funding,
    typeOfClients: clients
  };
}

function fillForm(post) {
  els.fullName.value = post.fullName || "";
  els.services.value = (post.services && post.services[0]) || "";
  els.state.value = post.state || "";
  els.serviceLocation.value = post.serviceLocation || "";
  els.contactNumber.value = post.contactNumber || "";
  els.email.value = post.email || "";
  els.qualifications.value = post.qualifications || "";
  els.aboutYou.value = post.aboutYou || "";
  els.description.value = post.description || "";
  setSelectedCheckboxes(els.fundingTypeAccepted, post.fundingTypeAccepted);
  setSelectedCheckboxes(els.typeOfClients, post.typeOfClients);
  renderPhotoPreview(post.photo ? [post.photo] : []);
}

function resetForm() {
  editingId = null;
  selectedFiles = [];
  els.fullName.value = "";
  els.services.value = "";
  els.state.value = "";
  els.serviceLocation.value = "";
  els.contactNumber.value = "";
  els.email.value = "";
  els.qualifications.value = "";
  els.aboutYou.value = "";
  els.description.value = "";
  els.fundingTypeAccepted.querySelectorAll('input').forEach(i => i.checked = false);
  els.typeOfClients.querySelectorAll('input').forEach(i => i.checked = false);
  els.photoFiles.value = "";
  els.photoPreview.innerHTML = "";
  els.createBtn.style.display = "inline-flex";
  els.updateBtn.style.display = "none";
  els.formTitle.textContent = "Create Therapy Post";
  showFormAlert("Form reset", "info");
}

// ---------- PHOTO HANDLING ----------
function renderPhotoPreview(existingPhotos = []) {
  els.photoPreview.innerHTML = "";
  // Show existing photos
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
  if (files.length > 0) {
    selectedFiles = [files[0]]; // Profile is single photo
  }
  renderPhotoPreview();
});

els.photoPreview.addEventListener("click", async (e) => {
  if (e.target.classList.contains("remove-photo")) {
    const url = e.target.dataset.url;
    const index = e.target.dataset.index;
    if (url && editingId) {
      if (!confirm("Delete this profile picture?")) return;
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
          showFormAlert("Photo removed", "success");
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
    
    showFormAlert("Post created! Awaiting approval.", "success");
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
    
    showFormAlert("Post updated!", "success");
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
}

// ---------- LOAD MY POSTS ----------
async function fetchAndCacheMyPosts() {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API_BASE}/mine`, {
    headers: { "Authorization": `Bearer ${token}` }
  });
  const data = await res.json();

  if (data.success) {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data.data || []));
    localStorage.setItem(CACHE_TS_KEY, Date.now().toString());
    renderPosts(data.data || []);
  } else {
    els.postsList.innerHTML = `<div class="alert alert-error">Failed to load posts: ${data.message}</div>`;
  }
}

async function loadMyPosts() {
  try {
    // 1. CHECK CACHE
    const cached = localStorage.getItem(CACHE_KEY);
    const cachedTs = localStorage.getItem(CACHE_TS_KEY);
    const token = localStorage.getItem('token');
    
    if (cached && cachedTs && (Date.now() - Number(cachedTs)) < SEVEN_DAYS) {
      try {
        const cachedData = JSON.parse(cached);
        // Render cached data immediately
        console.log("Loading 'My Posts' from cache immediately");
        renderPosts(cachedData);
        
        // Validate in background
        const tsRes = await fetch(`${API_BASE}/mine/last-update`, {
          headers: { "Authorization": `Bearer ${token}` }
        });
        const tsData = await tsRes.json();
        
        if (tsData.success && tsData.timestamp <= Number(cachedTs) && tsData.total === cachedData.length) {
          console.log("Cache is valid");
          return;
        }
        console.log("Cache is stale, revalidating...");
      } catch (e) {
        console.warn("Cache timestamp check failed, falling back to fetch", e);
      }
    }

    // 2. FETCH FRESH DATA
    await fetchAndCacheMyPosts();
  } catch (err) { 
    console.error(err); 
    els.postsList.innerHTML = `<div class="alert alert-error">Error loading posts. Please try refreshing.</div>`;
  }
}

function renderPosts(posts) {
  let filtered = currentFilter === "all" ? posts : posts.filter(p => p.status === currentFilter);
  
  if (filtered.length === 0) {
    els.postsList.innerHTML = `<div class="small muted" style="text-align:center;padding:20px">No posts found.</div>`;
    return;
  }
  
  els.postsList.innerHTML = filtered.map(p => `
    <div class="post">
      <div class="status-badge status-${p.status}">${p.status.toUpperCase()}</div>
      <strong style="color:var(--text-main);font-size:1.1rem">${escapeHtml(p.fullName)}</strong>
      <div class="muted" style="margin-top:4px"><i class="fa-solid fa-location-dot"></i> ${escapeHtml(p.serviceLocation)}${p.state ? `, ${escapeHtml(p.state)}` : ""}</div>
      <div class="meta" style="margin-top:8px">${p.services.map(s => `<span class="tag">${escapeHtml(s)}</span>`).join(" ")}</div>
      ${p.photo ? `<div class="thumbs" style="margin-top:8px"><img src="${p.photo}" style="width:80px;height:80px;border-radius:10px;object-fit:cover;" /></div>` : ""}
      ${p.status === "rejected" && p.rejectionNote ? `<div class="note"><i class="fa-solid fa-exclamation-circle"></i> Reason: ${escapeHtml(p.rejectionNote)}</div>` : ""}
      <div class="actions">
        <button class="btn-base btn-ghost" onclick="loadPostForEdit('${p._id}')"><i class="fa-solid fa-pen"></i> Edit</button>
        <button class="btn-base btn-warn" onclick="deletePost('${p._id}')"><i class="fa-solid fa-trash"></i> Delete</button>
        <button class="btn-base btn-info" onclick="viewInterestedUsers('${p._id}')"><i class="fa-solid fa-users"></i> Interests (${p.interested?.length || 0})</button>
        ${p.status === "approved" ? `<a href="/details/therapy-detail.html?id=${p._id}" target="_blank" class="btn-base btn-primary"><i class="fa-solid fa-eye"></i> View</a>` : ""}
      </div>
    </div>
  `).join("");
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
      els.formTitle.textContent = "Edit Therapy Post";
      document.getElementById("formCard").scrollIntoView({ behavior: "smooth" });
    }
  } catch (err) { console.error(err); }
}

async function deletePost(id) {
  if (!confirm("Delete this post permanently?")) return;
  try {
    const res = await fetch(`${API_BASE}/${id}`, {
      method: "DELETE",
      headers: { "Authorization": `Bearer ${localStorage.getItem('token')}` }
    });
    if (res.ok) {
      showStatus("Post deleted", "success");
      clearMineCache();
      await loadMyPosts();
    }
  } catch (err) { console.error(err); }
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

document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.addEventListener("click", (e) => {
    document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    e.currentTarget.classList.add("active");
    currentFilter = e.currentTarget.dataset.filter;
    loadMyPosts();
  });
});

document.getElementById("refreshBtn").addEventListener("click", () => {
  clearMineCache();
  loadMyPosts();
});

init();