const API_BASE = "/employment";
    let userEmail = null;
    let editingId = null;
    let selectedProfilePhoto = null;
    let selectedGalleryFiles = [];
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
      employerName: document.getElementById("employerName"),
      registrationNumber: document.getElementById("registrationNumber"),
      bio: document.getElementById("bio"),
      contactPhone: document.getElementById("contactPhone"),
      contactEmail: document.getElementById("contactEmail"),
      location: document.getElementById("location"),
      postType: document.getElementById("postType"),
      jobFields: document.getElementById("jobFields"),
      jobTitle: document.getElementById("jobTitle"),
      industry: document.getElementById("industry"),
      workType: document.getElementById("workType"),
      mode: document.getElementById("mode"),
      jobDescription: document.getElementById("jobDescription"),
      programFields: document.getElementById("programFields"),
      programName: document.getElementById("programName"),
      startDateTime: document.getElementById("startDateTime"),
      videoUrl: document.getElementById("videoUrl"),
      programDescription: document.getElementById("programDescription"),
      profilePhotoFile: document.getElementById("profilePhotoFile"),
      profilePhotoPreview: document.getElementById("profilePhotoPreview"),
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
    els.postType.addEventListener("change", (e) => {
      if (e.target.value === "Job Listing") {
        els.jobFields.style.display = "block";
        els.programFields.style.display = "none";
      } else {
        els.jobFields.style.display = "none";
        els.programFields.style.display = "block";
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
      const postType = els.postType.value;
      let specificData = {};
      if (postType === "Job Listing") {
        specificData = {
          jobTitle: els.jobTitle.value.trim(),
          industry: els.industry.value.trim(),
          workType: els.workType.value,
          mode: els.mode.value,
          jobDescription: els.jobDescription.value.trim()
        };
        if (!specificData.jobTitle || !specificData.industry || !specificData.jobDescription) {
          showFormAlert("Job title, industry, and description are required for job listings", "error");
          return null;
        }
      } else {
        specificData = {
          programName: els.programName.value.trim(),
          startDateTime: els.startDateTime.value || null,
          videoUrl: els.videoUrl.value.trim() || null,
          programDescription: els.programDescription.value.trim()
        };
        if (!specificData.programName || !specificData.programDescription) {
          showFormAlert("Program name and description are required for training programs", "error");
          return null;
        }
      }
      const commonData = {
        posterEmail: userEmail,
        employerName: els.employerName.value.trim(),
        registrationNumber: els.registrationNumber.value.trim() || null,
        bio: els.bio.value.trim(),
        contactPhone: els.contactPhone.value.trim(),
        contactEmail: els.contactEmail.value.trim(),
        location: els.location.value.trim(),
        postType: postType
      };
      if (!commonData.employerName || !commonData.bio || !commonData.contactPhone || !commonData.contactEmail || !commonData.location) {
        showFormAlert("Employer name, bio, contact phone, email, and location are required", "error");
        return null;
      }
      return { ...commonData, ...specificData };
    }
    function fillForm(post) {
      els.employerName.value = post.employerName || "";
      els.registrationNumber.value = post.registrationNumber || "";
      els.bio.value = post.bio || "";
      els.contactPhone.value = post.contactPhone || "";
      els.contactEmail.value = post.contactEmail || "";
      els.location.value = post.location || "";
      els.postType.value = post.postType || "Job Listing";
      if (post.postType === "Job Listing") {
        els.jobFields.style.display = "block";
        els.programFields.style.display = "none";
        els.jobTitle.value = post.jobTitle || "";
        els.industry.value = post.industry || "";
        els.workType.value = post.workType || "Full Time";
        els.mode.value = post.mode || "Physical";
        els.jobDescription.value = post.jobDescription || "";
      } else {
        els.jobFields.style.display = "none";
        els.programFields.style.display = "block";
        els.programName.value = post.programName || "";
        els.startDateTime.value = post.startDateTime || "";
        els.videoUrl.value = post.videoUrl || "";
        els.programDescription.value = post.programDescription || "";
      }
      renderProfilePreview(post.profilePhoto);
      renderPhotoPreview(post.photos || []);
    }
    function resetForm() {
      editingId = null;
      selectedProfilePhoto = null;
      selectedGalleryFiles = [];
      els.employerName.value = "";
      els.registrationNumber.value = "";
      els.bio.value = "";
      els.contactPhone.value = "";
      els.contactEmail.value = "";
      els.location.value = "";
      els.postType.value = "Job Listing";
      els.jobFields.style.display = "block";
      els.programFields.style.display = "none";
      els.jobTitle.value = "";
      els.industry.value = "";
      els.workType.value = "Full Time";
      els.mode.value = "Physical";
      els.jobDescription.value = "";
      els.programName.value = "";
      els.startDateTime.value = "";
      els.videoUrl.value = "";
      els.programDescription.value = "";
      els.profilePhotoFile.value = "";
      els.profilePhotoPreview.innerHTML = "";
      els.photoFiles.value = "";
      els.photoPreview.innerHTML = "";
      els.createBtn.style.display = "inline-flex";
      els.updateBtn.style.display = "none";
      els.formTitle.textContent = "Create Employment Post";
      showFormAlert("Form reset", "info");
    }
    // ---------- PHOTO HANDLING ----------
    function renderProfilePreview(url) {
      els.profilePhotoPreview.innerHTML = "";
      if (url) {
        const wrap = document.createElement("div");
        wrap.className = "thumb-wrap";
        wrap.innerHTML = `<img src="${url}" /><div class="small" style="text-align:center">Current</div>`;
        els.profilePhotoPreview.appendChild(wrap);
      }
    }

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
      for (let i = 0; i < selectedGalleryFiles.length; i++) {
        const file = selectedGalleryFiles[i];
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

    els.profilePhotoFile.addEventListener("change", (e) => {
      if (e.target.files && e.target.files[0]) {
        selectedProfilePhoto = e.target.files[0];
        // Preview
        const reader = new FileReader();
        reader.onload = (ev) => {
          els.profilePhotoPreview.innerHTML = `<div class="thumb-wrap"><img src="${ev.target.result}" /></div>`;
        };
        reader.readAsDataURL(selectedProfilePhoto);
      }
    });

    els.photoFiles.addEventListener("change", (e) => {
      const files = Array.from(e.target.files);
      selectedGalleryFiles = [...selectedGalleryFiles, ...files];
      renderPhotoPreview(editingId ? [] : []); // Re-render logic needs improvement for edit mode, but simple for now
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
              headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
              body: JSON.stringify({ photoUrl: url })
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
          // Remove from selectedGalleryFiles
          selectedGalleryFiles.splice(parseInt(index), 1);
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
        if (selectedProfilePhoto || selectedGalleryFiles.length > 0) {
          const formData = new FormData();
          if (selectedProfilePhoto) formData.append("profilePhoto", selectedProfilePhoto);
          for (const file of selectedGalleryFiles) {
            formData.append("photos", file);
          }
          const photoRes = await fetch(`${API_BASE}/${postId}/upload`, {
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
        if (selectedProfilePhoto || selectedGalleryFiles.length > 0) {
          const formData = new FormData();
          if (selectedProfilePhoto) formData.append("profilePhoto", selectedProfilePhoto);
          for (const file of selectedGalleryFiles) {
            formData.append("photos", file);
          }
          const photoRes = await fetch(`${API_BASE}/${editingId}/upload`, {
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
        if (!res.ok) throw new Error(`Server error: ${res.status}`);

        const data = await res.json();
        if (!data.success) {
          els.postsList.innerHTML = `<div class="alert alert-error">Failed to load posts: ${data.message || 'Unknown error'}</div>`;
          return;
        }
        renderPosts(data.data || []);
      } catch (err) {
        console.error(err);
        els.postsList.innerHTML = `<div class="alert alert-error">Error loading posts: ${err.message}</div>`;
      }
    }

    async function loadPostForEdit(id) {
      try {
        const res = await fetch(`${API_BASE}/${id}`);
        const json = await res.json();
        if (json.success) {
          editingId = id;
          els.formTitle.textContent = "Edit Employment Post";
          els.createBtn.style.display = "none";
          els.updateBtn.style.display = "inline-flex";
          fillForm(json.data);
          document.getElementById("formCard").scrollIntoView({ behavior: "smooth" });
        }
      } catch (e) {
        console.error(e);
        showFormAlert("Failed to load post for editing", "error");
      }
    }

    async function deletePost(id) {
      if (!confirm("Are you sure you want to delete this post?")) return;
      try {
        const res = await fetch(`${API_BASE}/${id}`, {
          method: "DELETE",
          headers: { "Authorization": `Bearer ${token}` }
        });
        const json = await res.json();
        if (json.success) {
          showStatus("Post deleted", "success");
          loadMyPosts();
        } else {
          showStatus(json.message || "Failed to delete", "error");
        }
      } catch (e) {
        showStatus("Error deleting post", "error");
      }
    }

    function renderPosts(posts) {
      // Filter by current filter
      let filtered = posts;
      if (currentFilter !== "all") {
        filtered = posts.filter(p => p.status === currentFilter);
      }
      if (filtered.length === 0) {
        els.postsList.innerHTML = `
          <div class="small muted" style="text-align:center;padding:40px 20px">
            <i class="fa-solid fa-folder-open" style="font-size: 2.5rem; opacity: 0.3; margin-bottom: 15px;"></i><br>
            ${currentFilter === 'all' ? "You haven't created any posts yet." : `No posts found in the '${currentFilter}' category.`}
          </div>`;
        return;
      }
      els.postsList.innerHTML = "";
      for (const post of filtered) {
        const el = document.createElement("div");
        el.className = "post";
        const statusClass = `status-${post.status}`;
        const statusText = post.status.charAt(0).toUpperCase() + post.status.slice(1);
        let title = post.postType === "Job Listing" ? post.jobTitle : post.programName;
        let desc = post.postType === "Job Listing" ? post.jobDescription : post.programDescription;
        let extra = "";
        if (post.postType === "Job Listing") {
          extra = `
<div class="meta">
  <span class="badge">${escapeHtml(post.industry || "")}</span>
  <span class="badge">${escapeHtml(post.workType || "")}</span>
  <span class="badge">${escapeHtml(post.mode || "")}</span>
</div>
`;
        } else {
          extra = `
<div class="meta">
${post.startDateTime ? `<span class="tag">Start: ${new Date(post.startDateTime).toLocaleString()}</span>` : ""}
${post.videoUrl ? `<span class="tag">Video Available</span>` : ""}
</div>
`;
        }

        // Notifications badge
        const interestedCount = post.interested ? post.interested.length : 0;
        const notifBadge = interestedCount > 0
          ? `<div style="background:var(--accent); color:white; padding:4px 8px; border-radius:12px; font-size:0.8rem; display:inline-flex; align-items:center; gap:4px; margin-bottom:8px;"><i class="fa-solid fa-bell"></i> ${interestedCount} Interested</div>`
          : '';

        el.innerHTML = `
      <div class="status-badge ${statusClass}">${statusText}</div>
      ${notifBadge}
      <div style="display:flex; gap:12px; align-items:flex-start;">
        ${post.profilePhoto ? `<img src="${post.profilePhoto}" style="width:50px; height:50px; border-radius:8px; object-fit:cover;">` : ''}
        <div>
          <strong style="color:var(--text-main);font-size:1.05rem">${escapeHtml(title || "(no title)")}</strong>
          <div style="font-size:0.9rem; color:var(--text-muted);">(${escapeHtml(post.postType || "")})</div>
        </div>
      </div>
      
      <div class="muted" style="margin-top:4px"><i class="fa-solid fa-location-dot" style="margin-right: 5px;"></i>${escapeHtml(post.location || "")}</div>
      <div class="muted" style="margin-top:4px">Employer: ${escapeHtml(post.employerName || "")}</div>
${extra}
      <div style="margin-top:10px;font-size:.9rem; color: var(--text-muted);">${escapeHtml((desc || "").slice(0, 150))}${(desc || "").length > 150 ? "..." : ""}</div>
${post.photos && post.photos.length ? `<div class="thumbs" style="margin-top:8px">${post.photos.map(u => `<img src="${u}" />`).join("")}</div>` : ""}
${post.status === "rejected" && post.rejectionNote ? `<div class="note"><i class="fa-solid fa-triangle-exclamation" style="margin-right: 5px;"></i>Rejection reason: ${escapeHtml(post.rejectionNote)}</div>` : ""}
      <div class="actions">
        <button class="btn-base btn-ghost" data-edit="${post._id}"><i class="fa-solid fa-pen-to-square"></i> Edit</button>
        <button class="btn-base btn-warn" data-delete="${post._id}"><i class="fa-solid fa-trash-can"></i> Delete</button>
${post.status === "approved" ? `<a href="/employment.html?id=${post._id}" target="_blank" class="btn-base btn-primary"><i class="fa-solid fa-eye"></i> View Public</a>` : ""}
        <button class="btn-base btn-ghost" data-view-interested="${post._id}"><i class="fa-solid fa-users"></i> Notifications (${interestedCount})</button>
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
      els.postsList.querySelectorAll("[data-view-interested]").forEach(btn => {
        btn.addEventListener("click", async (e) => {
          const id = e.currentTarget.dataset.viewInterested;
          await viewInterested(id);
        });
      });
    }

    async function viewInterested(id) {
      try {
        const res = await fetch(`${API_BASE}/${id}/interested`, {
          headers: { "Authorization": `Bearer ${token}` }
        });
        const data = await res.json();
        if (!data.success) {
          alert(data.message || "Failed to load interested users");
          return;
        }
        const interested = data.data || [];
        let content = "Interested Users:\n\n";
        if (interested.length === 0) {
          content += "No one has expressed interest yet.";
        } else {
          interested.forEach((i, idx) => {
            content += `${idx + 1}. ${i.name} (${i.email || "N/A"}, ${i.phone || "N/A"})\nMessage: ${i.message || "N/A"}\nDate: ${new Date(i.createdAt).toLocaleString()}\n\n`;
          });
        }
        alert(content);
      } catch (err) {
        console.error(err);
        alert("Error loading interested users");
      }
    }

    // Filter Buttons
    document.querySelectorAll(".filter-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        currentFilter = btn.dataset.filter;
        loadMyPosts();
      });
    });

    document.getElementById("refreshBtn").addEventListener("click", loadMyPosts);

    init();