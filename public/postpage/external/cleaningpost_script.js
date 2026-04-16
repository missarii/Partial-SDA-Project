const API_BASE = "/cleaning";
    let userEmail = null;
    let editingId = null;
    let selectedFiles = [];
    let currentFilter = "all";
    // ---------- INIT ----------
    async function init() {
      const token = localStorage.getItem('token');
      if (!token) {
        window.location.href = 'index.html';
        return;
      }
      try {
        const res = await fetch('/me', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
          userEmail = data.email;
          document.getElementById("userEmail").textContent = userEmail;
        } else {
          window.location.href = 'index.html';
        }
      } catch {
        window.location.href = 'index.html';
      }
      await loadMyPosts();
    }
    // ---------- DOM REFS ----------
    const els = {
      providerName: document.getElementById("providerName"),
      serviceArea: document.getElementById("serviceArea"),
      contactPhone: document.getElementById("contactPhone"),
      contactEmail: document.getElementById("contactEmail"),
      servResidential: document.getElementById("servResidential"),
      servSDA: document.getElementById("servSDA"),
      servNDIS: document.getElementById("servNDIS"),
      servEndLease: document.getElementById("servEndLease"),
      servCommercial: document.getElementById("servCommercial"),
      servSpecialised: document.getElementById("servSpecialised"),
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
      const services = [
        els.servResidential.checked ? "Residential Cleaning" : null,
        els.servSDA.checked ? "SDA Cleaning" : null,
        els.servNDIS.checked ? "NDIS-Funded Cleaning" : null,
        els.servEndLease.checked ? "End of Lease Cleaning" : null,
        els.servCommercial.checked ? "Commercial Cleaning" : null,
        els.servSpecialised.checked ? "Specialised Cleaning" : null
      ].filter(Boolean);
      if (services.length === 0) {
        showFormAlert("At least one service must be selected", "error");
        return null;
      }
      return {
        posterEmail: userEmail,
        providerName: els.providerName.value.trim(),
        serviceArea: els.serviceArea.value.trim(),
        contactPhone: els.contactPhone.value.trim(),
        contactEmail: els.contactEmail.value.trim(),
        services: services,
        description: els.description.value.trim(),
        testimonials: els.testimonials.value.trim() || null
      };
    }
    function fillForm(post) {
      els.providerName.value = post.providerName || "";
      els.serviceArea.value = post.serviceArea || "";
      els.contactPhone.value = post.contactPhone || "";
      els.contactEmail.value = post.contactEmail || "";
      els.servResidential.checked = (post.services || []).includes("Residential Cleaning");
      els.servSDA.checked = (post.services || []).includes("SDA Cleaning");
      els.servNDIS.checked = (post.services || []).includes("NDIS-Funded Cleaning");
      els.servEndLease.checked = (post.services || []).includes("End of Lease Cleaning");
      els.servCommercial.checked = (post.services || []).includes("Commercial Cleaning");
      els.servSpecialised.checked = (post.services || []).includes("Specialised Cleaning");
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
      els.servResidential.checked = false;
      els.servSDA.checked = false;
      els.servNDIS.checked = false;
      els.servEndLease.checked = false;
      els.servCommercial.checked = false;
      els.servSpecialised.checked = false;
      els.description.value = "";
      els.testimonials.value = "";
      els.photoFiles.value = "";
      els.photoPreview.innerHTML = "";
      els.createBtn.style.display = "inline-flex";
      els.updateBtn.style.display = "none";
      els.formTitle.textContent = "Create Cleaning Post";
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
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ photoUrl: url, posterEmail: userEmail })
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
      if (!data) return;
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
        // Upload photos if any
        if (selectedFiles.length > 0) {
          const formData = new FormData();
          for (const file of selectedFiles) {
            formData.append("photos", file);
          }
          const photoRes = await fetch(`${API_BASE}/${postId}/photo`, {
            method: "POST",
            body: formData
          });
          const photoResult = await photoRes.json();
          if (!photoResult.success) {
            showFormAlert("Post created but photo upload failed", "error");
          }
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
      if (!data) return;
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
          headers: { "Content-Type": "application/json" },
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
        const res = await fetch(`${API_BASE}/mine?email=${encodeURIComponent(userEmail)}`);
        const data = await res.json();
        if (!data.success) {
          els.postsList.innerHTML = `<div class="alert alert-error">Failed to load posts</div>`;
          return;
        }
        renderPosts(data.data || []);
        allPostsCache = data.data || [];
      } catch (err) {
        console.error(err);
        els.postsList.innerHTML = `<div class="alert alert-error">Error loading posts</div>`;
      }
    }
    function renderPosts(posts) {
      // Filter by current filter
      let filtered = posts;
      if (currentFilter !== "all") {
        filtered = posts.filter(p => p.status === currentFilter);
      }
      if (filtered.length === 0) {
        els.postsList.innerHTML = `<div class="small muted" style="text-align:center;padding:20px"><i class="fa-solid fa-box-open" style="font-size: 2rem; opacity: 0.5; margin-bottom: 10px;"></i><br>No posts found in the '${currentFilter}' category.</div>`;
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
${post.services && post.services.length ? `<div class="meta">${post.services.map(a => `<span class="tag">${escapeHtml(a)}</span>`).join(" ")}</div>` : ""}
      <div style="margin-top:10px;font-size:.9rem; color: var(--text-muted);">${escapeHtml((post.description || "").slice(0, 150))}${(post.description || "").length > 150 ? "..." : ""}</div>
${post.testimonials ? `<div style="margin-top:10px;font-size:.9rem; color: var(--text-muted); font-style:italic;">Testimonials: ${escapeHtml((post.testimonials || "").slice(0, 100))}${(post.testimonials || "").length > 100 ? "..." : ""}</div>` : ""}
${post.photos && post.photos.length ? `<div class="thumbs" style="margin-top:8px">${post.photos.map(u => `<img src="${u}" />`).join("")}</div>` : ""}
${post.status === "rejected" && post.rejectionNote ? `<div class="note"><i class="fa-solid fa-triangle-exclamation" style="margin-right: 5px;"></i>Rejection reason: ${escapeHtml(post.rejectionNote)}</div>` : ""}
      <div class="actions">
        <button class="btn-base btn-ghost" data-edit="${post._id}"><i class="fa-solid fa-pen-to-square"></i> Edit</button>
        <button class="btn-base btn-info" onclick='openMessages("${post._id}")'><i class="fa-solid fa-envelope"></i> Msgs (${post.messages ? post.messages.length : 0})</button>
        <button class="btn-base btn-warn" data-delete="${post._id}"><i class="fa-solid fa-trash-can"></i> Delete</button>
${post.status === "approved" ? `<a href="/cleaning.html?id=${post._id}" target="_blank" class="btn-base btn-primary"><i class="fa-solid fa-eye"></i> View Public</a>` : ""}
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
      els.postsList.querySelectorAll("[data-delete]").forEach(btn => {
        btn.addEventListener("click", async (e) => {
          const id = e.currentTarget.dataset.delete;
          await deletePost(id);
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
        editingId = id;
        selectedFiles = [];
        fillForm(data.data);
        els.createBtn.style.display = "none";
        els.updateBtn.style.display = "inline-flex";
        els.formTitle.textContent = "Edit Cleaning Post";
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

    // ---------- MESSAGES ----------
    let allPostsCache = []; // Store posts to access messages easily

    function openMessages(id) {
      const post = allPostsCache.find(p => p._id === id);
      if (!post) return;

      const list = document.getElementById("msgList");
      list.innerHTML = "";

      if (!post.messages || post.messages.length === 0) {
        list.innerHTML = `<div style="text-align:center; color:#888; padding:20px;">No messages yet.</div>`;
      } else {
        // Sort by date desc
        const sorted = [...post.messages].sort((a, b) => new Date(b.date) - new Date(a.date));

        sorted.forEach(msg => {
          const div = document.createElement("div");
          div.style.cssText = "background:#f9f9f9; padding:15px; border-radius:10px; margin-bottom:10px; border:1px solid #eee;";
          div.innerHTML = `
        <div style="display:flex; justify-content:space-between; margin-bottom:5px;">
          <strong style="color:var(--primary)">${escapeHtml(msg.name)}</strong>
          <small style="color:#888">${new Date(msg.date).toLocaleDateString()}</small>
        </div>
        <div style="font-size:0.9rem; margin-bottom:5px;">
          <a href="mailto:${escapeHtml(msg.email)}" style="color:var(--text-main); text-decoration:none;"><i class="fa-solid fa-envelope"></i> ${escapeHtml(msg.email)}</a>
          ${msg.phone ? ` | <a href="tel:${escapeHtml(msg.phone)}" style="color:var(--text-main); text-decoration:none;"><i class="fa-solid fa-phone"></i> ${escapeHtml(msg.phone)}</a>` : ""}
        </div>
        <div style="background:white; padding:10px; border-radius:8px; border:1px solid #eee; margin-top:8px; font-size:0.95rem;">
          ${escapeHtml(msg.message)}
        </div>
      `;
          list.appendChild(div);
        });
      }

      document.getElementById("msgModal").style.display = "flex";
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