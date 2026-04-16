const API_BASE = "/therapy";
    let userEmail = null;
    let editingId = null;
    let selectedFiles = [];
    let currentFilter = "all";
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
            document.getElementById("userName").textContent = data.email; // Show user ID based on email
            await loadMyPosts();
          } else {
            userEmail = null;
            document.getElementById("userName").textContent = "Not logged in";
            els.postsList.innerHTML = `<div class="small muted" style="text-align:center;padding:20px">Please log in to view and manage your therapy posts.</div>`;
          }
        } catch {
          userEmail = null;
          document.getElementById("userName").textContent = "Not logged in";
          els.postsList.innerHTML = `<div class="small muted" style="text-align:center;padding:20px">Please log in to view and manage your therapy posts.</div>`;
        }
      } else {
        userEmail = null;
        document.getElementById("userName").textContent = "Not logged in";
        els.postsList.innerHTML = `<div class="small muted" style="text-align:center;padding:20px">Please log in to view and manage your therapy posts.</div>`;
      }
    }
    // ---------- DOM REFS ----------
    const els = {
      fullName: document.getElementById("fullName"),
      qualifications: document.getElementById("qualifications"),
      locationServed: document.getElementById("locationServed"),
      contactPhone: document.getElementById("contactPhone"),
      contactEmail: document.getElementById("contactEmail"),
      languages: document.getElementById("languages"),
      servOccupational: document.getElementById("servOccupational"),
      servSpeech: document.getElementById("servSpeech"),
      servPhysio: document.getElementById("servPhysio"),
      servPsychology: document.getElementById("servPsychology"),
      servCounselling: document.getElementById("servCounselling"),
      servBehavioural: document.getElementById("servBehavioural"),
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
      const services = [
        els.servOccupational.checked ? "Occupational Therapy" : null,
        els.servSpeech.checked ? "Speech Therapy" : null,
        els.servPhysio.checked ? "Physiotherapy" : null,
        els.servPsychology.checked ? "Psychology" : null,
        els.servCounselling.checked ? "Counselling" : null,
        els.servBehavioural.checked ? "Behavioural Support" : null
      ].filter(Boolean);
      if (services.length === 0) {
        showFormAlert("At least one service must be selected", "error");
        return null;
      }
      const languages = els.languages.value.trim().split(',').map(l => l.trim()).filter(Boolean);
      return {
        posterEmail: userEmail,
        fullName: els.fullName.value.trim(),
        qualifications: els.qualifications.value.trim(),
        locationServed: els.locationServed.value.trim(),
        contactPhone: els.contactPhone.value.trim(),
        contactEmail: els.contactEmail.value.trim(),
        languages: languages.length > 0 ? languages : null,
        services: services,
        description: els.description.value.trim()
      };
    }
    function fillForm(post) {
      els.fullName.value = post.fullName || "";
      els.qualifications.value = post.qualifications || "";
      els.locationServed.value = post.locationServed || "";
      els.contactPhone.value = post.contactPhone || "";
      els.contactEmail.value = post.contactEmail || "";
      els.languages.value = (post.languages || []).join(", ");
      els.servOccupational.checked = (post.services || []).includes("Occupational Therapy");
      els.servSpeech.checked = (post.services || []).includes("Speech Therapy");
      els.servPhysio.checked = (post.services || []).includes("Physiotherapy");
      els.servPsychology.checked = (post.services || []).includes("Psychology");
      els.servCounselling.checked = (post.services || []).includes("Counselling");
      els.servBehavioural.checked = (post.services || []).includes("Behavioural Support");
      els.description.value = post.description || "";
      renderPhotoPreview(post.photo ? [post.photo] : []);
    }
    function resetForm() {
      editingId = null;
      selectedFiles = [];
      els.fullName.value = "";
      els.qualifications.value = "";
      els.locationServed.value = "";
      els.contactPhone.value = "";
      els.contactEmail.value = "";
      els.languages.value = "";
      els.servOccupational.checked = false;
      els.servSpeech.checked = false;
      els.servPhysio.checked = false;
      els.servPsychology.checked = false;
      els.servCounselling.checked = false;
      els.servBehavioural.checked = false;
      els.description.value = "";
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
      if (files.length > 0) {
        selectedFiles = [files[0]]; // Replace with new selection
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
                "Authorization": `Bearer ${localStorage.getItem('token')}`
              },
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
      if (!data.fullName || !data.qualifications || !data.locationServed || !data.contactPhone || !data.contactEmail || !data.description) {
        showFormAlert("Full name, qualifications, location served, contact phone, email, and description are required", "error");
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
        // Upload photos if any
        if (selectedFiles.length > 0) {
          const formData = new FormData();
          for (const file of selectedFiles) {
            formData.append("photos", file);
          }
          const photoRes = await fetch(`${API_BASE}/${postId}/photo`, {
            method: "POST",
            headers: { "Authorization": `Bearer ${localStorage.getItem('token')}` },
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
      if (!data.fullName || !data.qualifications || !data.locationServed || !data.contactPhone || !data.contactEmail || !data.description) {
        showFormAlert("Full name, qualifications, location served, contact phone, email, and description are required", "error");
        return;
      }
      els.updateBtn.disabled = true;
      els.updateBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Saving...`;
      try {
        // Update post data
        const res = await fetch(`${API_BASE}/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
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
            headers: { "Authorization": `Bearer ${localStorage.getItem('token')}` },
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
          headers: { "Authorization": `Bearer ${localStorage.getItem('token')}` }
        });
        const data = await res.json();
        if (!data.success) {
          els.postsList.innerHTML = `<div class="alert alert-error">Failed to load posts: ${data.message || 'Unknown error'}</div>`;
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
      <strong style="color:var(--text-main);font-size:1.05rem">${escapeHtml(post.fullName || "(no name)")}</strong>
      <div class="muted" style="margin-top:4px"><i class="fa-solid fa-location-dot" style="margin-right: 5px;"></i>${escapeHtml(post.locationServed || "")}</div>
${post.services && post.services.length ? `<div class="meta">${post.services.map(a => `<span class="tag">${escapeHtml(a)}</span>`).join(" ")}</div>` : ""}
      <div style="margin-top:10px;font-size:.9rem; color: var(--text-muted);">${escapeHtml((post.description || "").slice(0, 150))}${(post.description || "").length > 150 ? "..." : ""}</div>
${post.languages && post.languages.length ? `<div style="margin-top:10px;font-size:.9rem; color: var(--text-muted);">Languages: ${post.languages.map(l => escapeHtml(l)).join(", ")}</div>` : ""}
${post.photo ? `<div class="thumbs" style="margin-top:8px"><img src="${post.photo}" /></div>` : ""}
${post.status === "rejected" && post.rejectionNote ? `<div class="note"><i class="fa-solid fa-triangle-exclamation" style="margin-right: 5px;"></i>Rejection reason: ${escapeHtml(post.rejectionNote)}</div>` : ""}
      <div class="actions">
        <button class="btn-base btn-ghost" data-edit="${post._id}"><i class="fa-solid fa-pen-to-square"></i> Edit</button>
        <button class="btn-base btn-warn" data-delete="${post._id}"><i class="fa-solid fa-trash-can"></i> Delete</button>
        <button class="btn-base btn-info" data-interested="${post._id}"><i class="fa-solid fa-envelope"></i> View Interests ${post.interested && post.interested.length > 0 ? `<span style="background:white;color:var(--info);padding:2px 6px;border-radius:10px;font-size:0.75rem;margin-left:4px;font-weight:bold;">${post.interested.length}</span>` : ""}</button>
${post.status === "approved" ? `<a href="/therapy.html?id=${post._id}" target="_blank" class="btn-base btn-primary"><i class="fa-solid fa-eye"></i> View Public</a>` : ""}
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
        editingId = id;
        selectedFiles = [];
        fillForm(data.data);
        els.createBtn.style.display = "none";
        els.updateBtn.style.display = "inline-flex";
        els.formTitle.textContent = "Edit Therapy Post";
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
    // ---------- VIEW INTERESTED USERS ----------
    async function viewInterestedUsers(postId) {
      // Create modal if not exists
      let modal = document.getElementById("interestModal");
      if (!modal) {
        modal = document.createElement("div");
        modal.id = "interestModal";
        modal.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.8);display:flex;align-items:center;justify-content:center;z-index:3000;backdrop-filter:blur(5px);";
        modal.innerHTML = `
      <div style="background:white;width:90%;max-width:600px;padding:30px;border-radius:20px;max-height:80vh;overflow-y:auto;position:relative;">
        <button id="closeInterestModal" style="position:absolute;top:20px;right:20px;background:none;border:none;font-size:1.5rem;cursor:pointer;">&times;</button>
        <h2 style="margin-bottom:20px;color:var(--text-main);">Interested Users</h2>
        <div id="interestList">Loading...</div>
      </div>
    `;
        document.body.appendChild(modal);
        document.getElementById("closeInterestModal").onclick = () => modal.remove();
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
      }

      const list = document.getElementById("interestList");
      list.innerHTML = '<div class="spinner"></div>';

      try {
        const res = await fetch(`${API_BASE}/${postId}/interest`, {
          headers: { "Authorization": `Bearer ${localStorage.getItem('token')}` }
        });
        const data = await res.json();

        if (!data.success) {
          list.innerHTML = `<div class="alert alert-error">${data.message}</div>`;
          return;
        }

        if (data.data.length === 0) {
          list.innerHTML = `<div class="alert alert-info">No one has expressed interest yet.</div>`;
          return;
        }

        list.innerHTML = data.data.map(u => `
      <div style="background:var(--bg-body);padding:15px;border-radius:12px;margin-bottom:10px;border:1px solid rgba(0,0,0,0.05);">
        <div style="font-weight:600;font-size:1.1rem;">${escapeHtml(u.name)}</div>
        <div style="font-size:0.9rem;color:var(--text-muted);margin-top:4px;">
          ${u.email ? `<a href="mailto:${u.email}" style="color:var(--primary);text-decoration:none;"><i class="fa-solid fa-envelope"></i> ${escapeHtml(u.email)}</a>` : ""}
          ${u.phone ? `<span style="margin-left:10px;"><i class="fa-solid fa-phone"></i> ${escapeHtml(u.phone)}</span>` : ""}
        </div>
        ${u.message ? `<div style="margin-top:8px;font-size:0.95rem;background:white;padding:10px;border-radius:8px;">${escapeHtml(u.message)}</div>` : ""}
        <div style="font-size:0.8rem;color:var(--text-muted);margin-top:8px;text-align:right;">
          ${new Date(u.createdAt).toLocaleString()}
        </div>
      </div>
    `).join("");

      } catch (e) {
        list.innerHTML = `<div class="alert alert-error">Error loading interests</div>`;
      }
    }

    init();