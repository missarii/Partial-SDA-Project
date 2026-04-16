const API_BASE = "/employment";
let token = localStorage.getItem("adminToken") || localStorage.getItem("token");
let currentFilter = "all";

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
      const res = await fetch(`${API_BASE}/admin/all`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const json = await res.json();
        posts = json.data || [];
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
      const isJob = post.postType === "Job Listing";
      const title = isJob ? post.jobTitle : post.programName;
      const desc = isJob ? post.jobDescription : post.programDescription;

      const profileImg = post.profilePhoto
        ? `<img src="${post.profilePhoto}" style="width:50px; height:50px; border-radius:8px; object-fit:cover; margin-right:10px;">`
        : `<div style="width:50px; height:50px; border-radius:8px; background:#eee; display:flex; align-items:center; justify-content:center; margin-right:10px; color:#aaa;"><i class="fas fa-user"></i></div>`;

      return `
        <div class="card">
          <div class="post-header">
            <div style="display:flex; align-items:center;">
              ${profileImg}
              <div>
                <div class="post-title">${escape(title || "Untitled Opportunity")}</div>
                <div style="color:var(--muted); margin-top:6px; font-size:0.95rem;">
                  <i class="fas fa-envelope"></i> ${escape(post.posterEmail)}
                  • <i class="fas fa-calendar-alt"></i> ${new Date(post.createdAt).toLocaleDateString()}
                </div>
              </div>
            </div>
            <div class="status-badge status-${post.status}">
              ${post.status.charAt(0).toUpperCase() + post.status.slice(1)}
            </div>
          </div>

          <div style="margin:16px 0; line-height:1.7;">
            <strong>Location:</strong> ${escape(post.location || "Not specified")}<br>
            <strong>Description:</strong> ${escape(desc?.substring(0, 300) || "No description")}${desc?.length > 300 ? "..." : ""}
          </div>

          <div class="meta">
            <span class="badge">${post.postType}</span>
            ${isJob ? `
              <span class="badge">${escape(post.industry || "N/A")}</span>
              <span class="badge">${post.workType || "N/A"}</span>
              <span class="badge">${post.mode || "N/A"}</span>
            ` : `
              ${post.startDateTime ? `<span class="badge">Starts: ${new Date(post.startDateTime).toLocaleString()}</span>` : ""}
              ${post.videoUrl ? `<span class="badge">Video Included</span>` : ""}
            `}
          </div>

          ${post.photos?.length ? `<div class="photos">${post.photos.map(p => `<img src="${p}" loading="lazy" />`).join("")}</div>` : ""}

          ${isRejected && post.rejectionNote ? `
            <div class="rejection-note">
              <strong>Rejection Note Sent:</strong><br>
              ${escape(post.rejectionNote)}
            </div>` : ""}

          <div class="actions">
            ${!isApproved ? `<button class="btn btn-success" onclick="approve('${post._id}')">Approve</button>` : ""}
            ${!isRejected ? `<button class="btn btn-danger" onclick="openReject('${post._id}')">Reject</button>` : ""}
            <button class="btn btn-ghost" onclick="openEdit('${post._id}')">Edit Title & Description</button>
            <button class="btn btn-danger" onclick="deletePost('${post._id}')">Delete Post</button>
            ${isApproved ? `<a href="/employment.html?id=${post._id}" target="_blank" class="btn btn-primary">View Live</a>` : ""}
            <button class="btn btn-ghost" onclick="viewInterested('${post._id}')">View Interested</button>
          </div>
        </div>
      `;
    }).join("");

  } catch (e) {
    console.error(e);
    document.getElementById("posts").innerHTML = `<div class="card" style="background:#fee2e2;color:#dc2626;padding:30px;text-align:center;">Failed to load posts</div>`;
  }
}

function escape(str) {
  return String(str || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
}

async function approve(id) {
  if (!confirm("Approve this listing? It will appear publicly.")) return;
  await fetch(`${API_BASE}/${id}/approve`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } });
  loadPosts();
}

function openReject(id) {
  const note = prompt("Why are you rejecting this post?\n(This message will be emailed to the user)", "");
  if (!note || !note.trim()) return alert("Please provide a reason");
  fetch(`${API_BASE}/${id}/reject`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ note: note.trim() })
  }).then(() => loadPosts());
}

async function openEdit(id) {
  const post = (await fetch(`${API_BASE}/${id}`).then(r => r.json())).data;
  const isJob = post.postType === "Job Listing";
  const currentTitle = isJob ? post.jobTitle : post.programName;
  const currentDesc = isJob ? post.jobDescription : post.programDescription;

  const newTitle = prompt("Edit Title:", currentTitle || "");
  if (newTitle === null) return;
  const newDesc = prompt("Edit Description:", currentDesc || "");
  if (newDesc === null) return;

  const updateData = {};
  if (isJob) {
    updateData.jobTitle = newTitle.trim();
    updateData.jobDescription = newDesc.trim();
  } else {
    updateData.programName = newTitle.trim();
    updateData.programDescription = newDesc.trim();
  }

  await fetch(`${API_BASE}/${id}/admin-edit`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(updateData)
  });
  loadPosts();
}

async function deletePost(id) {
  if (!confirm("Permanently delete this post and all photos?")) return;
  await fetch(`${API_BASE}/${id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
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
  localStorage.clear();
  location.href = "/login.html";
};

// View Interested
async function viewInterested(id) {
  try {
    const res = await fetch(`${API_BASE}/${id}/interested`, { headers: { Authorization: `Bearer ${token}` } });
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

// Auto refresh every 20 seconds
setInterval(loadPosts, 20000);

// Start
loadPosts();