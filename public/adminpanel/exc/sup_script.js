const API_BASE = "/support";
let currentFilter = "all";
const token = localStorage.getItem('token');
const PLACEHOLDER_IMG = "https://placehold.co/600x400?text=No+Photo";

async function loadPosts() {
  if (!token) {
    alert("Please log in as admin");
    window.location.href = "/login.html";
    return;
  }

  document.getElementById("postsContainer").innerHTML = '<div class="loading"><i class="fas fa-spinner"></i><br><br>Loading...</div>';

  try {
    let posts = [];
    try {
      const res = await fetch(`${API_BASE}/`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const json = await res.json();
        posts = json.posts || [];
      }
    } catch (e) {
      const [pending, approved] = await Promise.all([
        fetch(`${API_BASE}/pending`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
        fetch(`${API_BASE}/public`).then(r => r.json())
      ]);
      posts = [...(pending.data || []), ...(approved.data || [])];
    }

    const filtered = currentFilter === "all" ? posts : posts.filter(p => p.status === currentFilter);
    document.getElementById("totalCount").textContent = posts.length;

    if (filtered.length === 0) {
      document.getElementById("postsContainer").innerHTML = `
        <div class="empty">
          <i class="fas fa-inbox"></i>
          No ${currentFilter === "all" ? "" : currentFilter} posts found
        </div>`;
      return;
    }

    document.getElementById("postsContainer").innerHTML = filtered.map(post => {
      const isApproved = post.status === "approved";
      const isRejected = post.status === "rejected";

      // Photo logic: if photos exist, show them. Else show placeholder.
      let photosHtml = "";
      if (post.photos && post.photos.length > 0) {
        photosHtml = `<div class="photos">${post.photos.map(p => `<img src="${p}" loading="lazy" />`).join("")}</div>`;
      } else {
        photosHtml = `<div class="photos"><img src="${PLACEHOLDER_IMG}" loading="lazy" style="opacity:0.6" /></div>`;
      }

      return `
        <div class="card">
          <div class="post-header">
            <div>
              <div class="post-title">${escape(post.name || "Coordinator")}</div>
              <div style="color:var(--muted); margin-top:6px; font-size:0.95rem;">
                <i class="fas fa-envelope"></i> ${escape(post.posterEmail)}
                • <i class="fas fa-calendar-alt"></i> ${new Date(post.createdAt).toLocaleDateString()}
              </div>
            </div>
            <div class="status-badge status-${post.status}">
              ${post.status.charAt(0).toUpperCase() + post.status.slice(1)}
            </div>
          </div>

          <div style="margin:16px 0; line-height:1.7;">
            <strong>Location:</strong> ${escape(post.location || "Not specified")}<br>
            <strong>Specialities:</strong> ${escape(post.specialities || "Not specified")}<br>
            <strong>Description:</strong> ${escape(post.description?.substring(0, 300) || "No description")}${post.description?.length > 300 ? "..." : ""}
          </div>

          <div class="meta">
            <span class="badge">NDIS: ${post.ndisRegistered || "No"}</span>
            <span class="badge">${post.languages?.join(', ') || "No languages"}</span>
          </div>

          ${photosHtml}

          ${isRejected && post.rejectionNote ? `
            <div class="rejection-note">
              <strong>Rejection Note Sent:</strong><br>
              ${escape(post.rejectionNote)}
            </div>` : ""}

          <div class="actions">
            ${!isApproved ? `<button class="btn btn-success" onclick="approve('${post._id}')">Approve</button>` : ""}
            ${!isRejected ? `<button class="btn btn-danger" onclick="openReject('${post._id}')">Reject</button>` : ""}
            <button class="btn btn-ghost" onclick="openEdit('${post._id}')">Edit & Photos</button>
            <button class="btn btn-danger" onclick="deletePost('${post._id}')">Delete Post</button>
            ${isApproved ? `<a href="/support.html?id=${post._id}" target="_blank" class="btn btn-primary">View Live</a>` : ""}
          </div>
        </div>
      `;
    }).join("");

  } catch (err) {
    console.error(err);
    document.getElementById("postsContainer").innerHTML = `<div class="card" style="background:#fee2e2; color:#dc2626; padding:20px;">Failed to load posts.</div>`;
  }
}

function escape(str) {
  return String(str || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
}

async function approve(id) {
  if (!confirm("Approve this listing? It will appear publicly.")) return;
  await fetch(`${API_BASE}/${id}/approve`, { method: "POST" });
  loadPosts();
}

function openReject(id) {
  const note = prompt("Why are you rejecting this post?\n(This message will be emailed to the user)", "");
  if (!note || !note.trim()) return alert("Please provide a reason");
  fetch(`${API_BASE}/${id}/reject`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ note: note.trim() })
  }).then(() => loadPosts());
}

// ---------- EDIT MODAL LOGIC ----------
let currentEditId = null;

async function openEdit(id) {
  currentEditId = id;
  const modal = document.getElementById("editModal");
  const nameIn = document.getElementById("editName");
  const descIn = document.getElementById("editDesc");
  const photosDiv = document.getElementById("editPhotos");
  const fileIn = document.getElementById("editFiles");

  // Reset
  nameIn.value = "Loading...";
  descIn.value = "Loading...";
  photosDiv.innerHTML = "";
  fileIn.value = "";
  modal.style.display = "flex";

  try {
    const res = await fetch(`${API_BASE}/${id}`);
    const json = await res.json();
    if (!json.success) throw new Error("Failed to load");
    const post = json.data || json.post; // handle different responses

    nameIn.value = post.name || "";
    descIn.value = post.description || "";

    // Render existing photos with delete button
    if (post.photos && post.photos.length) {
      photosDiv.innerHTML = post.photos.map(url => `
        <div style="position:relative; display:inline-block;">
          <img src="${url}" style="width:80px; height:80px; object-fit:cover; border-radius:5px; border:1px solid #ddd;">
          <button onclick="deletePhoto('${url}')" style="position:absolute; top:-5px; right:-5px; background:red; color:white; border:none; border-radius:50%; width:20px; height:20px; cursor:pointer; display:flex; align-items:center; justify-content:center; font-size:12px;">&times;</button>
        </div>
      `).join("");
    } else {
      photosDiv.innerHTML = "<span style='color:#888; font-size:0.9rem;'>No photos uploaded.</span>";
    }

  } catch (e) {
    alert("Error loading post details");
    modal.style.display = "none";
  }
}

document.getElementById("cancelEdit").onclick = () => {
  document.getElementById("editModal").style.display = "none";
};

document.getElementById("saveEdit").onclick = async () => {
  const name = document.getElementById("editName").value.trim();
  const description = document.getElementById("editDesc").value.trim();
  const files = document.getElementById("editFiles").files;

  if (!currentEditId) return;

  const btn = document.getElementById("saveEdit");
  btn.disabled = true;
  btn.textContent = "Saving...";

  try {
    // 1. Update text
    await fetch(`${API_BASE}/${currentEditId}/admin-edit`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description })
    });

    // 2. Upload photos if any
    if (files.length > 0) {
      const formData = new FormData();
      for (let i = 0; i < files.length; i++) {
        formData.append("photos", files[i]);
      }
      await fetch(`${API_BASE}/${currentEditId}/photo`, {
        method: "POST",
        body: formData
      });
    }

    document.getElementById("editModal").style.display = "none";
    loadPosts();
  } catch (e) {
    console.error(e);
    alert("Failed to save changes");
  } finally {
    btn.disabled = false;
    btn.textContent = "Save Changes";
  }
};

async function deletePhoto(url) {
  if (!confirm("Delete this photo?")) return;
  try {
    await fetch(`${API_BASE}/${currentEditId}/photo`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
      body: JSON.stringify({ photoUrl: url }) // Admin can delete any, but let's pass url
    });
    // Refresh modal content
    openEdit(currentEditId);
  } catch (e) {
    alert("Failed to delete photo");
  }
}

async function deletePost(id) {
  if (!confirm("Permanently delete this post and all photos?")) return;
  await fetch(`${API_BASE}/${id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ adminOverride: true })
  });
  loadPosts();
}

// Filters
document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    loadPosts();
  };
});

document.getElementById("refreshBtn").onclick = loadPosts;
document.getElementById("logoutBtn").onclick = () => {
  location.href = "/index.html";
};

// Auto refresh every 20 seconds
setInterval(loadPosts, 20000);

// Start
loadPosts();