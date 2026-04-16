const API_BASE = "/plan-manage";
    let userEmail = null;
    let editingId = null;
    let selectedFiles = [];
    let currentFilter = "all";
    // ---------- INIT ----------
    async function init() {
      // Get user info from token
      token = localStorage.getItem('token');
      if (!token) {
        alert("Please login first");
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
      name: document.getElementById("name"),
      businessName: document.getElementById("businessName"),
      serviceArea: document.getElementById("serviceArea"),
      registrationNumber: document.getElementById("registrationNumber"),
      contactPhone: document.getElementById("contactPhone"),
      contactEmail: document.getElementById("contactEmail"),
      description: document.getElementById("description"),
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
        name: els.name.value.trim(),
        businessName: els.businessName.value.trim(),
        serviceArea: els.serviceArea.value.trim(),
        registrationNumber: els.registrationNumber.value.trim(),
        contactPhone: els.contactPhone.value.trim(),
        contactEmail: els.contactEmail.value.trim(),
        description: els.description.value.trim()
      };
    }
    function fillForm(post) {
      els.name.value = post.name || "";
      els.businessName.value = post.businessName || "";
      els.serviceArea.value = post.serviceArea || "";
      els.registrationNumber.value = post.registrationNumber || "";
      els.contactPhone.value = post.contactPhone || "";
      els.contactEmail.value = post.contactEmail || "";
      els.description.value = post.description || "";
    }
    function resetForm() {
      editingId = null;
      selectedFiles = [];
      els.name.value = "";
      els.businessName.value = "";
      els.serviceArea.value = "";
      els.registrationNumber.value = "";
      els.contactPhone.value = "";
      els.contactEmail.value = "";
      els.description.value = "";
      els.createBtn.style.display = "inline-flex";
      els.updateBtn.style.display = "none";
      els.formTitle.textContent = "Create Plan Management Post";
      showFormAlert("Form reset", "info");
    }
    // ---------- CREATE POST ----------
    els.createBtn.addEventListener("click", async () => {
      const data = collectForm();
      if (!data.name || !data.businessName || !data.serviceArea || !data.registrationNumber || !data.contactPhone || !data.contactEmail || !data.description) {
        showFormAlert("All fields are required", "error");
        return;
      }
      els.createBtn.disabled = true;
      els.createBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Creating...`;
      try {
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
      if (!data.name || !data.businessName || !data.serviceArea || !data.registrationNumber || !data.contactPhone || !data.contactEmail || !data.description) {
        showFormAlert("All fields are required", "error");
        return;
      }
      els.updateBtn.disabled = true;
      els.updateBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Saving...`;
      try {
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
        const res = await fetch(`${API_BASE}/mine?email=${encodeURIComponent(userEmail)}`, {
          headers: { "Authorization": `Bearer ${token}` }
        });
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
      for (const post of filtered) {
        const el = document.createElement("div");
        el.className = "post";
        const statusClass = `status-${post.status}`;
        const statusText = post.status.charAt(0).toUpperCase() + post.status.slice(1);
        el.innerHTML = `
      <div class="status-badge ${statusClass}">${statusText}</div>
      <strong style="color:var(--text-main);font-size:1.05rem">${escapeHtml(post.businessName || "(no business name)")}</strong>
      <div class="muted" style="margin-top:4px">Name: ${escapeHtml(post.name || "")}</div>
      <div class="muted" style="margin-top:4px"><i class="fa-solid fa-location-dot" style="margin-right: 5px;"></i>Service Area: ${escapeHtml(post.serviceArea || "")}</div>
      <div class="muted" style="margin-top:4px">Registration: ${escapeHtml(post.registrationNumber || "")}</div>
      <div style="margin-top:10px;font-size:.9rem; color: var(--text-muted);">${escapeHtml((post.description || "").slice(0, 150))}${(post.description || "").length > 150 ? "..." : ""}</div>
${post.status === "rejected" && post.rejectionNote ? `<div class="note"><i class="fa-solid fa-triangle-exclamation" style="margin-right: 5px;"></i>Rejection reason: ${escapeHtml(post.rejectionNote)}</div>` : ""}
      <div class="actions">
        <button class="btn-base btn-ghost" data-edit="${post._id}"><i class="fa-solid fa-pen-to-square"></i> Edit</button>
        <button class="btn-base btn-warn" data-delete="${post._id}"><i class="fa-solid fa-trash-can"></i> Delete</button>
        <button class="btn-base btn-primary" data-interest="${post._id}"><i class="fa-solid fa-users"></i> View Interested</button>
        ${post.status === "approved" ? `<a href="/plan-manage.html" target="_blank" class="btn-base btn-ghost"><i class="fa-solid fa-eye"></i> View Public</a>` : ""}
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
      els.postsList.querySelectorAll("[data-interest]").forEach(btn => {
        btn.addEventListener("click", async (e) => {
          const id = e.currentTarget.dataset.interest;
          await viewInterest(id);
        });
      });
    }

    // ---------- VIEW INTEREST ----------
    async function viewInterest(id) {
      const modal = document.getElementById("interestModal");
      const list = document.getElementById("interestList");
      list.innerHTML = `<div style="text-align:center; padding:20px;"><i class="fa-solid fa-spinner fa-spin"></i> Loading...</div>`;
      modal.style.display = "flex";

      try {
        const res = await fetch(`${API_BASE}/${id}/interested`, {
          headers: { "Authorization": `Bearer ${token}` }
        });
        const data = await res.json();

        if (!data.success) {
          list.innerHTML = `<div class="alert alert-error">Failed to load interested parties</div>`;
          return;
        }

        if (!data.data || data.data.length === 0) {
          list.innerHTML = `<div style="text-align:center; padding:20px; color:var(--text-muted);">No one has expressed interest yet.</div>`;
          return;
        }

        list.innerHTML = data.data.map(i => `
      <div style="background:rgba(255,255,255,0.5); padding:15px; border-radius:12px; margin-bottom:10px; border:1px solid rgba(0,0,0,0.05);">
        <div style="font-weight:600; font-size:1.05rem;">${escapeHtml(i.name)}</div>
        <div style="font-size:0.9rem; color:var(--text-muted); margin-top:4px;">
          <i class="fa-solid fa-envelope"></i> ${escapeHtml(i.email || "N/A")} 
          <span style="margin:0 8px;">|</span> 
          <i class="fa-solid fa-phone"></i> ${escapeHtml(i.phone || "N/A")}
        </div>
        ${i.message ? `<div style="margin-top:8px; background:rgba(255,255,255,0.8); padding:10px; border-radius:8px; font-size:0.95rem;">${escapeHtml(i.message)}</div>` : ""}
        <div style="margin-top:8px; font-size:0.8rem; color:var(--text-muted); text-align:right;">
          ${new Date(i.createdAt).toLocaleString()}
        </div>
      </div>
    `).join("");

      } catch (err) {
        console.error(err);
        list.innerHTML = `<div class="alert alert-error">Error loading data</div>`;
      }
    }

    document.getElementById("closeInterestModal").onclick = () => {
      document.getElementById("interestModal").style.display = "none";
    };
    // ---------- EDIT POST ----------
    async function loadPostForEdit(id) {
      try {
        const res = await fetch(`${API_BASE}/${id}`, {
          headers: { "Authorization": `Bearer ${token}` }
        });
        const data = await res.json();
        if (!data.success) {
          showFormAlert("Failed to load post", "error");
          return;
        }
        editingId = id;
        fillForm(data.data);
        els.createBtn.style.display = "none";
        els.updateBtn.style.display = "inline-flex";
        els.formTitle.textContent = "Edit Plan Management Post";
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
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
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