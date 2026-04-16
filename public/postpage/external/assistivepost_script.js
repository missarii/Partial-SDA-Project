// ---------- IMMEDIATE REDIRECT CHECK ----------
    const token = localStorage.getItem('token');
    if (!token) {
      window.location.href = "/index.html";
    }
    const API_BASE = "/assistive";
    let userEmail = null;
    let editingId = null;
    let selectedFiles = [];
    let currentFilter = "all";
    // ---------- INIT ----------
    async function init() {
      // Double-check token (shouldn't reach here without token due to immediate redirect above)
      const token = localStorage.getItem('token');
      if (!token) {
        window.location.href = "/index.html";
        return;
      }

      try {
        const res = await fetch("/me", {
          headers: { "Authorization": `Bearer ${token}` }
        });
        const data = await res.json();
        if (!data.success) {
          alert("Session expired, please login again");
          localStorage.removeItem('token');
          window.location.href = "/index.html";
          return;
        }
        userEmail = data.email;
        document.getElementById("userEmail").textContent = userEmail;
        await loadMyPosts();
      } catch (err) {
        console.error("Auth error:", err);
        alert("Authentication failed");
        window.location.href = "/index.html";
      }
    }
    // ---------- DOM REFS ----------
    const els = {
      providerName: document.getElementById("providerName"),
      serviceArea: document.getElementById("serviceArea"),
      contactPhone: document.getElementById("contactPhone"),
      contactEmail: document.getElementById("contactEmail"),
      title: document.getElementById("title"),
      category: document.getElementById("category"),
      subType: document.getElementById("subType"),
      subTypeWrapper: document.getElementById("subTypeWrapper"),
      brand: document.getElementById("brand"),
      size: document.getElementById("size"),
      weight: document.getElementById("weight"),
      colour: document.getElementById("colour"),
      price: document.getElementById("price"),
      description: document.getElementById("description"),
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
    // ---------- CONDITIONAL FIELDS ----------
    els.category.addEventListener("change", (e) => {
      if (e.target.value === "Home Modification Services") {
        els.subTypeWrapper.style.display = "block";
      } else {
        els.subTypeWrapper.style.display = "none";
        els.subType.value = "";
      }
    });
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
      const category = els.category.value;
      const subType = category === "Home Modification Services" ? els.subType.value : null;
      if (category === "Home Modification Services" && !subType) {
        showFormAlert("Home modification type is required", "error");
        return null;
      }
      return {
        posterEmail: userEmail,
        providerName: els.providerName.value.trim(),
        serviceArea: els.serviceArea.value.trim(),
        contactPhone: els.contactPhone.value.trim(),
        contactEmail: els.contactEmail.value.trim(),
        title: els.title.value.trim(),
        category: category,
        subType: subType,
        brand: els.brand.value.trim() || null,
        size: els.size.value.trim() || null,
        weight: els.weight.value.trim() || null,
        colour: els.colour.value.trim() || null,
        price: els.price.value.trim(),
        description: els.description.value.trim()
      };
    }
    function fillForm(post) {
      els.providerName.value = post.providerName || "";
      els.serviceArea.value = post.serviceArea || "";
      els.contactPhone.value = post.contactPhone || "";
      els.contactEmail.value = post.contactEmail || "";
      els.title.value = post.title || "";
      els.category.value = post.category || "Mobility Aids";
      if (post.category === "Home Modification Services") {
        els.subTypeWrapper.style.display = "block";
        els.subType.value = post.subType || "";
      } else {
        els.subTypeWrapper.style.display = "none";
        els.subType.value = "";
      }
      els.brand.value = post.brand || "";
      els.size.value = post.size || "";
      els.weight.value = post.weight || "";
      els.colour.value = post.colour || "";
      els.price.value = post.price || "";
      els.description.value = post.description || "";
      renderPhotoPreview(post.photos || []);
    }
    function resetForm() {
      editingId = null;
      selectedFiles = [];
      els.providerName.value = "";
      els.serviceArea.value = "";
      els.contactPhone.value = "";
      els.contactEmail.value = "";
      els.title.value = "";
      els.category.value = "Mobility Aids";
      els.subTypeWrapper.style.display = "none";
      els.subType.value = "";
      els.brand.value = "";
      els.size.value = "";
      els.weight.value = "";
      els.colour.value = "";
      els.price.value = "";
      els.description.value = "";
      els.photoFiles.value = "";
      els.photoPreview.innerHTML = "";
      els.createBtn.style.display = "inline-flex";
      els.updateBtn.style.display = "none";
      els.formTitle.textContent = "Create Assistive Post";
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
        showFormAlert("Maximum 6 images allowed", "error");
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
      if (!data.providerName || !data.serviceArea || !data.contactPhone || !data.contactEmail || !data.title || !data.price || !data.description) {
        showFormAlert("Provider name, service area, contact phone, email, item title, price, and description are required", "error");
        return;
      }
      els.createBtn.disabled = true;
      els.createBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Creating...`;
      try {
        // Create post
        const res = await fetch(`${API_BASE}/post`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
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
      if (!data.providerName || !data.serviceArea || !data.contactPhone || !data.contactEmail || !data.title || !data.price || !data.description) {
        showFormAlert("Provider name, service area, contact phone, email, item title, price, and description are required", "error");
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

      // Calculate total interest
      const totalInterest = filtered.reduce((acc, p) => acc + (p.interested ? p.interested.length : 0), 0);
      if (totalInterest > 0) {
        const alert = document.createElement("div");
        alert.className = "alert alert-success";
        alert.style.marginBottom = "15px";
        alert.innerHTML = `<i class="fa-solid fa-bell" style="margin-right:8px"></i> You have <strong>${totalInterest}</strong> interested inquiries across your posts!`;
        els.postsList.appendChild(alert);
      }
      for (const post of filtered) {
        const el = document.createElement("div");
        el.className = "post";
        const statusClass = `status-${post.status}`;
        const statusText = post.status.charAt(0).toUpperCase() + post.status.slice(1);
        let categoryDisplay = escapeHtml(post.category || "");
        if (post.subType) {
          categoryDisplay += `: ${escapeHtml(post.subType)}`;
        }
        el.innerHTML = `
      <div class="status-badge ${statusClass}">${statusText}</div>
      <strong style="color:var(--text-main);font-size:1.05rem">${escapeHtml(post.title || "(no title)")}</strong>
      <div class="muted" style="margin-top:4px"><i class="fa-solid fa-location-dot" style="margin-right: 5px;"></i>${escapeHtml(post.serviceArea || "")}</div>
      <div class="meta">
        <div class="badge">${categoryDisplay}</div>
${post.brand ? `<div class="badge">Brand: ${escapeHtml(post.brand)}</div>` : ""}
      </div>
${post.size || post.weight || post.colour ? `<div class="meta">
${post.size ? `<span class="tag">Size: ${escapeHtml(post.size)}</span>` : ""}
${post.weight ? `<span class="tag">Weight: ${escapeHtml(post.weight)}</span>` : ""}
${post.colour ? `<span class="tag">Colour: ${escapeHtml(post.colour)}</span>` : ""}
</div>` : ""}
      <div class="badge" style="margin-top:10px">Price: ${escapeHtml(post.price || "")}</div>
      <div style="margin-top:10px;font-size:.9rem; color: var(--text-muted);">${escapeHtml((post.description || "").slice(0, 150))}${(post.description || "").length > 150 ? "..." : ""}</div>
${post.photos && post.photos.length ? `<div class="thumbs" style="margin-top:8px">${post.photos.map(u => `<img src="${u}" />`).join("")}</div>` : ""}
${post.status === "rejected" && post.rejectionNote ? `<div class="note"><i class="fa-solid fa-triangle-exclamation" style="margin-right: 5px;"></i>Rejection reason: ${escapeHtml(post.rejectionNote)}</div>` : ""}
      <div class="actions">
        <button class="btn-base btn-ghost" data-edit="${post._id}"><i class="fa-solid fa-pen-to-square"></i> Edit</button>
        <button class="btn-base btn-warn" data-delete="${post._id}"><i class="fa-solid fa-trash-can"></i> Delete</button>
${post.status === "approved" ? `<a href="/assistive.html?id=${post._id}" target="_blank" class="btn-base btn-primary"><i class="fa-solid fa-eye"></i> View Public</a>` : ""}
${post.interested && post.interested.length > 0 ? `<button class="btn-base btn-ok btn-pulse" data-interested="${post._id}"><i class="fa-solid fa-user-check"></i> Interested (${post.interested.length})</button>` : ""}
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
        editingId = id;
        selectedFiles = [];
        fillForm(data.data);
        els.createBtn.style.display = "none";
        els.updateBtn.style.display = "inline-flex";
        els.formTitle.textContent = "Edit Assistive Post";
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
    // ---------- VIEW INTERESTED USERS ----------
    async function viewInterestedUsers(id) {
      try {
        const res = await fetch(`${API_BASE}/${id}/interested?posterEmail=${encodeURIComponent(userEmail)}`);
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

        // Populate Modal
        const list = document.getElementById("interestedList");
        list.innerHTML = "";
        users.forEach(u => {
          const item = document.createElement("div");
          item.style.background = "rgba(0,0,0,0.03)";
          item.style.padding = "15px";
          item.style.borderRadius = "12px";
          item.style.border = "var(--border)";
          item.innerHTML = `
        <div style="font-weight:600; font-size:1.1rem; margin-bottom:5px;">${escapeHtml(u.name)}</div>
        <div style="font-size:0.9rem; color:var(--text-muted); margin-bottom:10px;">
          <i class="fa-solid fa-envelope"></i> ${escapeHtml(u.email || "N/A")} &bull; 
          <i class="fa-solid fa-phone"></i> ${escapeHtml(u.phone || "N/A")}
        </div>
        <div style="background:white; padding:10px; border-radius:8px; font-size:0.95rem;">
          ${escapeHtml(u.message || "No message")}
        </div>
        <div style="margin-top:8px; font-size:0.8rem; color:var(--text-muted); text-align:right;">
          Received: ${new Date(u.createdAt).toLocaleString()}
        </div>
      `;
          list.appendChild(item);
        });

        document.getElementById("interestedModal").style.display = "flex";

      } catch (err) {
        console.error(err);
        alert("Error loading interested users");
      }
    }

    document.getElementById("closeInterestedModal").addEventListener("click", () => {
      document.getElementById("interestedModal").style.display = "none";
    });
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