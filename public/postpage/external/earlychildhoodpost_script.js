const API_BASE = "/early-childhood";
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
      name: document.getElementById("name"),
      address: document.getElementById("address"),
      serviceArea: document.getElementById("serviceArea"),
      availableHours: document.getElementById("availableHours"),
      contactPhone: document.getElementById("contactPhone"),
      contactEmail: document.getElementById("contactEmail"),
      typeOccupational: document.getElementById("typeOccupational"),
      typeSpeech: document.getElementById("typeSpeech"),
      typePhysio: document.getElementById("typePhysio"),
      typePsychology: document.getElementById("typePsychology"),
      typeCounselling: document.getElementById("typeCounselling"),
      typeBehavioural: document.getElementById("typeBehavioural"),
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
      const types = [
        els.typeOccupational.checked ? "Occupational Therapy" : null,
        els.typeSpeech.checked ? "Speech Therapy" : null,
        els.typePhysio.checked ? "Physiotherapy" : null,
        els.typePsychology.checked ? "Psychology" : null,
        els.typeCounselling.checked ? "Counselling" : null,
        els.typeBehavioural.checked ? "Behavioural Support" : null
      ].filter(Boolean);
      if (types.length === 0) {
        showFormAlert("At least one provider type must be selected", "error");
        return null;
      }
      return {
        posterEmail: userEmail,
        name: els.name.value.trim(),
        address: els.address.value.trim(),
        serviceArea: els.serviceArea.value.trim(),
        availableHours: els.availableHours.value.trim(),
        contactPhone: els.contactPhone.value.trim(),
        contactEmail: els.contactEmail.value.trim(),
        types: types,
        description: els.description.value.trim()
      };
    }
    function fillForm(post) {
      els.name.value = post.name || "";
      els.address.value = post.address || "";
      els.serviceArea.value = post.serviceArea || "";
      els.availableHours.value = post.availableHours || "";
      els.contactPhone.value = post.contactPhone || "";
      els.contactEmail.value = post.contactEmail || "";
      els.typeOccupational.checked = (post.types || []).includes("Occupational Therapy");
      els.typeSpeech.checked = (post.types || []).includes("Speech Therapy");
      els.typePhysio.checked = (post.types || []).includes("Physiotherapy");
      els.typePsychology.checked = (post.types || []).includes("Psychology");
      els.typeCounselling.checked = (post.types || []).includes("Counselling");
      els.typeBehavioural.checked = (post.types || []).includes("Behavioural Support");
      els.description.value = post.description || "";
      renderPhotoPreview(post.photos || []);
    }
    function resetForm() {
      editingId = null;
      selectedFiles = [];
      els.name.value = "";
      els.address.value = "";
      els.serviceArea.value = "";
      els.availableHours.value = "";
      els.contactPhone.value = "";
      els.contactEmail.value = "";
      els.typeOccupational.checked = false;
      els.typeSpeech.checked = false;
      els.typePhysio.checked = false;
      els.typePsychology.checked = false;
      els.typeCounselling.checked = false;
      els.typeBehavioural.checked = false;
      els.description.value = "";
      els.photoFiles.value = "";
      els.photoPreview.innerHTML = "";
      els.createBtn.style.display = "inline-flex";
      els.updateBtn.style.display = "none";
      els.formTitle.textContent = "Create ECI Post";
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
      // Removed single file restriction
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
      if (!data) return;
      if (!data.name || !data.address || !data.serviceArea || !data.availableHours || !data.contactPhone || !data.contactEmail || !data.description) {
        showFormAlert("Name, address, service area, available hours, contact phone, email, and description are required", "error");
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
            headers: { "Authorization": `Bearer ${token}` },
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
      if (!data.name || !data.address || !data.serviceArea || !data.availableHours || !data.contactPhone || !data.contactEmail || !data.description) {
        showFormAlert("Name, address, service area, available hours, contact phone, email, and description are required", "error");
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
        const data = await res.json();

        if (!data.success) {
          els.postsList.innerHTML = `<div class="alert alert-error">Failed to load posts: ${data.message}</div>`;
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
      for (const post of filtered) {
        const el = document.createElement("div");
        el.className = "post";
        const statusClass = `status-${post.status}`;
        const statusText = post.status.charAt(0).toUpperCase() + post.status.slice(1);
        el.innerHTML = `
      <div class="status-badge ${statusClass}">${statusText}</div>
      <strong style="color:var(--text-main);font-size:1.05rem">${escapeHtml(post.name || "(no name)")}</strong>
      <div class="muted" style="margin-top:4px"><i class="fa-solid fa-location-dot" style="margin-right: 5px;"></i>${escapeHtml(post.address || "")}</div>
      <div class="muted" style="margin-top:4px"><i class="fa-solid fa-map-marked-alt" style="margin-right: 5px;"></i>Service Area: ${escapeHtml(post.serviceArea || "")}</div>
      <div class="muted" style="margin-top:4px"><i class="fa-solid fa-clock" style="margin-right: 5px;"></i>${escapeHtml(post.availableHours || "")}</div>
${post.types && post.types.length ? `<div class="meta">${post.types.map(a => `<span class="tag">${escapeHtml(a)}</span>`).join(" ")}</div>` : ""}
      <div style="margin-top:10px;font-size:.9rem; color: var(--text-muted);">${escapeHtml((post.description || "").slice(0, 150))}${(post.description || "").length > 150 ? "..." : ""}</div>
${post.photos && post.photos.length ? `<div class="thumbs" style="margin-top:8px">${post.photos.map(u => `<img src="${u}" />`).join("")}</div>` : ""}
${post.status === "rejected" && post.rejectionNote ? `<div class="note"><i class="fa-solid fa-triangle-exclamation" style="margin-right: 5px;"></i>Rejection reason: ${escapeHtml(post.rejectionNote)}</div>` : ""}
      <div class="actions">
        <button class="btn-base btn-ghost" data-edit="${post._id}"><i class="fa-solid fa-pen-to-square"></i> Edit</button>
        <button class="btn-base btn-warn" data-delete="${post._id}"><i class="fa-solid fa-trash-can"></i> Delete</button>
        ${post.status === "approved" ? `<a href="/early-childhood.html?id=${post._id}" target="_blank" class="btn-base btn-primary"><i class="fa-solid fa-eye"></i> View Public</a>` : ""}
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
        els.formTitle.textContent = "Edit ECI Post";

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

        let msg = "Interested Users:\n\n";
        users.forEach((u, i) => {
          msg += `${i + 1}. ${u.name}\n`;
          msg += `   Email: ${u.email || "N/A"}\n`;
          msg += `   Phone: ${u.phone || "N/A"}\n`;
          msg += `   Message: ${u.message || "N/A"}\n`;
          msg += `   Date: ${new Date(u.createdAt).toLocaleString()}\n\n`;
        });

        alert(msg);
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
        loadMyPosts();
      });
    });
    // ---------- REFRESH ----------
    document.getElementById("refreshBtn").addEventListener("click", loadMyPosts);
    // ---------- INIT ----------
    init();