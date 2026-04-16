const API_BASE = "/gardening";
let userEmail = null;
let editingId = null;
let selectedFiles = [];
let currentFilter = "all";
let token = null;

// ---------- INIT ----------
async function init() {
  // Check if logged in
  token = localStorage.getItem("token");

  if (!token) {
    // This is a protected page, redirect if not logged in.
    window.location.href = "index.html";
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
      window.location.href = "index.html";
    }
  } catch (err) {
    console.error(err);
    window.location.href = "index.html";
  }
}
// ---------- DOM REFS ----------
const els = {
  providerName: document.getElementById("providerName"),
  serviceArea: document.getElementById("serviceArea"),
  contactPhone: document.getElementById("contactPhone"),
  contactEmail: document.getElementById("contactEmail"),
  type: document.getElementById("type"),
  servLawn: document.getElementById("servLawn"),
  servHedge: document.getElementById("servHedge"),
  servWeed: document.getElementById("servWeed"),
  servDesign: document.getElementById("servDesign"),
  servMakeover: document.getElementById("servMakeover"),
  servPlant: document.getElementById("servPlant"),
  servWeekly: document.getElementById("servWeekly"),
  servMonthly: document.getElementById("servMonthly"),
  description: document.getElementById("description"),
  testimonials: document.getElementById("testimonials"),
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
    providerName: els.providerName.value.trim(),
    serviceArea: els.serviceArea.value.trim(),
    contactPhone: els.contactPhone.value.trim(),
    contactEmail: els.contactEmail.value.trim(),
    type: els.type.value,
    services: [
      els.servLawn.checked ? "Lawn Mowing" : null,
      els.servHedge.checked ? "Hedge Trimming" : null,
      els.servWeed.checked ? "Weeding" : null,
      els.servDesign.checked ? "Design" : null,
      els.servMakeover.checked ? "Garden Makeovers" : null,
      els.servPlant.checked ? "Plant Selection" : null,
      els.servWeekly.checked ? "Weekly Packages" : null,
      els.servMonthly.checked ? "Monthly Packages" : null
    ].filter(Boolean),
    description: els.description.value.trim(),
    testimonials: els.testimonials.value.trim() || null
  };
}
function fillForm(post) {
  els.providerName.value = post.providerName || "";
  els.serviceArea.value = post.serviceArea || "";
  els.contactPhone.value = post.contactPhone || "";
  els.contactEmail.value = post.contactEmail || "";
  els.type.value = post.type || "General Gardening";
  els.servLawn.checked = (post.services || []).includes("Lawn Mowing");
  els.servHedge.checked = (post.services || []).includes("Hedge Trimming");
  els.servWeed.checked = (post.services || []).includes("Weeding");
  els.servDesign.checked = (post.services || []).includes("Design");
  els.servMakeover.checked = (post.services || []).includes("Garden Makeovers");
  els.servPlant.checked = (post.services || []).includes("Plant Selection");
  els.servWeekly.checked = (post.services || []).includes("Weekly Packages");
  els.servMonthly.checked = (post.services || []).includes("Monthly Packages");
  els.description.value = post.description || "";
  els.testimonials.value = post.testimonials || "";
  renderPhotoPreview(post.photos || []);
}
function resetForm() {
  editingId = null;
  selectedFiles = [];
  els.providerName.value = "";
  els.serviceArea.value = "";
  els.contactPhone.value = "";
  els.contactEmail.value = "";
  els.type.value = "General Gardening";
  els.servLawn.checked = false;
  els.servHedge.checked = false;
  els.servWeed.checked = false;
  els.servDesign.checked = false;
  els.servMakeover.checked = false;
  els.servPlant.checked = false;
  els.servWeekly.checked = false;
  els.servMonthly.checked = false;
  els.description.value = "";
  els.testimonials.value = "";
  els.photoFiles.value = "";
  els.photoPreview.innerHTML = "";
  els.createBtn.style.display = "inline-flex";
  els.updateBtn.style.display = "none";
  els.formTitle.textContent = "Create Gardening Post";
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
  if (selectedFiles.length > 6) {
    showFormAlert("Maximum 6 photos allowed", "error");
    selectedFiles = selectedFiles.slice(0, 6);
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
  if (!data.providerName || !data.serviceArea || !data.contactPhone || !data.contactEmail || !data.description) {
    showFormAlert("Provider name, service area, contact phone, email, and description are required", "error");
    return;
  }
  els.createBtn.disabled = true;
  els.createBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Creating...`;
  try {
    // Create post
    const res = await fetch(`${API_BASE}/post`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if (!result.success) {
      showFormAlert(result.message || "Failed to create post", "error");
      return;
    }
    const postId = result.post._id;
    console.log("Post created with ID:", postId);

    // Upload photos if any
    if (selectedFiles.length > 0) {
      console.log(`Uploading ${selectedFiles.length} photos...`);
      const formData = new FormData();
      for (const file of selectedFiles) {
        formData.append("photos", file);
        console.log("Adding photo:", file.name, "Size:", file.size);
      }

      try {
        const photoRes = await fetch(`${API_BASE}/${postId}/photo`, {
          method: "POST",
          headers: { "Authorization": `Bearer ${token}` },
          body: formData
        });
        const photoResult = await photoRes.json();
        console.log("Photo upload response:", photoResult);

        if (!photoResult.success) {
          console.error("Photo upload failed:", photoResult.message);
          showFormAlert(`Post created but photo upload failed: ${photoResult.message}`, "error");
        } else {
          console.log("Photos uploaded successfully:", photoResult.photos);
        }
      } catch (photoErr) {
        console.error("Photo upload error:", photoErr);
        showFormAlert("Post created but photo upload encountered an error", "error");
      }
    } else {
      console.log("No photos to upload");
    }
    showFormAlert("Post created successfully! Awaiting admin approval.", "success");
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
  if (!data.providerName || !data.serviceArea || !data.contactPhone || !data.contactEmail || !data.description) {
    showFormAlert("Provider name, service area, contact phone, email, and description are required", "error");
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
        headers: { "Authorization": `Bearer ${token}` },
        body: formData
      });
      const photoResult = await photoRes.json();
      if (!photoResult.success) {
        showFormAlert("Post updated but photo upload failed", "error");
      }
    }

    showFormAlert("Post updated successfully!", "success");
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
// ---------- LOAD MY POSTS ----------
async function loadMyPosts() {
  try {
    const res = await fetch(`${API_BASE}/mine`, {
      headers: { "Authorization": `Bearer ${token}` }
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }

    const data = await res.json();

    if (!data || !data.success) {
      const errorMsg = data && data.message ? data.message : "Unknown error";
      els.postsList.innerHTML = `<div class="alert alert-error">Failed to load posts: ${errorMsg}</div>`;
      return;
    }

    renderPosts(data.data || []);
  } catch (err) {
    console.error(err);
    els.postsList.innerHTML = `<div class="alert alert-error">Error loading posts: ${err.message}</div>`;
  }
}
function renderPosts(posts) {
  // Filter by current filter
  let filtered = posts;
  if (currentFilter !== "all") {
    filtered = posts.filter(p => p.status === currentFilter);
  }

  if (filtered.length === 0) {
    const filterText = currentFilter === "all" ? "" : ` in the '${currentFilter}' category`;
    els.postsList.innerHTML = `<div class="small muted" style="text-align:center;padding:20px"><i class="fa-solid fa-seedling" style="font-size: 2rem; opacity: 0.5; margin-bottom: 10px;"></i><br>No gardening posts found${filterText}.</div>`;
    return;
  }
  els.postsList.innerHTML = "";
  for (const post of filtered) {
    const el = document.createElement("div");
    el.className = "post";
    const statusClass = `status-${post.status}`;
    const statusText = post.status.charAt(0).toUpperCase() + post.status.slice(1);
    el.innerHTML = `
      <div class="status-badge ${statusClass}">${statusText}</div>
      <strong style="color:var(--text-main);font-size:1.05rem">${escapeHtml(post.providerName || "(no name)")}</strong>
      <div class="muted" style="margin-top:4px"><i class="fa-solid fa-location-dot" style="margin-right: 5px;"></i>${escapeHtml(post.serviceArea || "")}</div>
      <div class="meta">
        <div class="badge">${escapeHtml(post.type || "")}</div>
      </div>
${post.services && post.services.length ? `<div class="meta">${post.services.map(a => `<span class="tag">${escapeHtml(a)}</span>`).join(" ")}</div>` : ""}
      <div style="margin-top:10px;font-size:.9rem; color: var(--text-muted);">${escapeHtml((post.description || "").slice(0, 150))}${(post.description || "").length > 150 ? "..." : ""}</div>
${post.testimonials ? `<div style="margin-top:10px;font-size:.9rem; color: var(--text-muted); font-style:italic;">Testimonials: ${escapeHtml((post.testimonials || "").slice(0, 100))}${(post.testimonials || "").length > 100 ? "..." : ""}</div>` : ""}
${post.photos && post.photos.length ? `<div class="thumbs" style="margin-top:8px">${post.photos.map(u => `<img src="${u}" />`).join("")}</div>` : ""}
${post.status === "rejected" && post.rejectionNote ? `<div class="note"><i class="fa-solid fa-triangle-exclamation" style="margin-right: 5px;"></i>Rejection reason: ${escapeHtml(post.rejectionNote)}</div>` : ""}
      <div class="actions">
        <button class="btn-base btn-ghost" data-edit="${post._id}"><i class="fa-solid fa-pen-to-square"></i> Edit</button>
        <button class="btn-base btn-warn" data-delete="${post._id}"><i class="fa-solid fa-trash-can"></i> Delete</button>
        ${post.status === "approved" ? `<a href="/gardening.html?id=${post._id}" target="_blank" class="btn-base btn-primary"><i class="fa-solid fa-eye"></i> View Public</a>` : ""}
        ${post.interested && post.interested.length > 0 ? `<button class="btn-base btn-ok" data-interested="${post._id}"><i class="fa-solid fa-user-check"></i> Interested (${post.interested.length})</button>` : ""}
      </div>
      <div style="margin-top:8px;font-size:.8rem;color:var(--text-muted)">
        <i class="fa-solid fa-calendar-days" style="margin-right: 3px;"></i> Created: ${new Date(post.createdAt).toLocaleString()} | Updated: ${new Date(post.updatedAt).toLocaleString()}
      </div>
    `;
    els.postsList.appendChild(el);
  }

  // Attach event handlers after all posts are rendered
  els.postsList.querySelectorAll("[data-edit]").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      const id = e.currentTarget.dataset.edit;
      await loadPostForEdit(id);
    });
  });
  els.postsList.querySelectorAll("[data-delete]").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      const id = e.currentTarget.dataset.delete;
      await deletePost(id);
    });
  });
  els.postsList.querySelectorAll("[data-interested]").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      const id = e.currentTarget.dataset.interested;
      await showInterested(id);
    });
  });
}

// ---------- INTERESTED USERS ----------
async function showInterested(id) {
  try {
    const res = await fetch(`${API_BASE}/${id}/interested`);
    const json = await res.json();
    if (!json.success) throw new Error(json.message);

    const list = json.data;
    const container = document.getElementById("interestedList");
    container.innerHTML = "";

    if (list.length === 0) {
      container.innerHTML = "<p>No interested users yet.</p>";
    } else {
      list.forEach(u => {
        const item = document.createElement("div");
        item.style.padding = "15px";
        item.style.borderBottom = "1px solid #eee";
        item.innerHTML = `
          <div style="font-weight:bold; font-size:1.1rem; color:var(--text-main);">${escapeHtml(u.name)}</div>
          <div style="color:var(--text-muted); margin-top:4px;">
            <i class="fa-solid fa-envelope"></i> ${escapeHtml(u.email || "N/A")} 
            <span style="margin:0 8px;">|</span> 
            <i class="fa-solid fa-phone"></i> ${escapeHtml(u.phone || "N/A")}
          </div>
          ${u.message ? `<div style="margin-top:8px; background:rgba(0,0,0,0.03); padding:10px; border-radius:8px; color:var(--text-main);">${escapeHtml(u.message)}</div>` : ""}
          <div style="font-size:0.8rem; color:var(--text-muted); margin-top:8px;">${new Date(u.createdAt).toLocaleString()}</div>
        `;
        container.appendChild(item);
      });
    }

    document.getElementById("interestedModal").style.display = "flex";
  } catch (err) {
    console.error(err);
    alert("Failed to load interested users");
  }
}

document.getElementById("closeInterested").onclick = () => {
  document.getElementById("interestedModal").style.display = "none";
};

// ---------- EDIT POST ----------
async function loadPostForEdit(id) {
  try {
    const res = await fetch(`${API_BASE}/${id}`);
    const data = await res.json();

    if (!data.success) {
      showFormAlert("Failed to load post", "error");
      return;
    }

    editingId = id;
    selectedFiles = [];
    fillForm(data.data);
    els.createBtn.style.display = "none";
    els.updateBtn.style.display = "inline-flex";
    els.formTitle.textContent = "Edit Gardening Post";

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
      await loadMyPosts();
    } else {
      showStatus(data.message || "Failed to delete post", "error");
    }
  } catch (err) {
    console.error(err);
    showStatus("Error deleting post", "error");
  }
}

// ---------- FILTER BUTTONS ----------
document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.addEventListener("click", (e) => {
    document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    e.currentTarget.classList.add("active");
    currentFilter = e.currentTarget.dataset.filter;
    loadMyPosts();
  });
});
// ---------- REFRESH ----------
document.getElementById("refreshBtn").addEventListener("click", loadMyPosts);
// ---------- INIT ----------
init();