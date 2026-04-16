const API = "/social";
let filter = "all";
let token = localStorage.getItem("adminToken") || localStorage.getItem("token");

async function load() {
  if (!token) {
    alert("Please log in as admin");
    window.location.href = "/login.html";
    return;
  }

  document.getElementById("posts").innerHTML = `<div style="text-align:center;padding:160px;"><i class="fas fa-spinner fa-spin fa-6x" style="color:var(--primary);"></i></div>`;
  try {
    const res = await fetch(`${API}/admin/all`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const { data = [] } = res.ok ? await res.json() : {};

    const filtered = filter === "all" ? data : data.filter(p => p.status === filter);

    if (filtered.length === 0) {
      document.getElementById("posts").innerHTML = `<div class="empty"><i class="fa-solid fa-people-group"></i>No ${filter} social programs</div>`;
      return;
    }

    document.getElementById("posts").innerHTML = filtered.map(p => {
      const mainPhoto = p.photos?.[0] || "https://placehold.co/600x400/e2e8f0/1e293b?text=No+Image";
      return `
      <div class="card">
        <div style="display:flex; gap:20px; align-items:start;">
          <img src="${mainPhoto}" style="width:120px; height:120px; object-fit:cover; border-radius:12px; border:1px solid #eee;" />
          <div style="flex:1;">
            <div style="display:flex; justify-content:space-between; align-items:start;">
              <div>
                <div class="activity">${escape(p.activityName)}</div>
                <div style="color:var(--muted); font-size:1.1rem;">
                  <i class="fa-solid fa-location-dot"></i> ${escape(p.location)} • 
                  <i class="fa-solid fa-calendar"></i> ${new Date(p.date).toLocaleDateString('en-AU', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </div>
              </div>
              <div class="status status-${p.status}">${p.status.toUpperCase()}</div>
            </div>

            <div class="meta-grid" style="margin-top:15px;">
              <div class="meta-item"><i class="fa-solid fa-tag"></i><strong>Type:</strong> ${escape(p.type)}</div>
              <div class="meta-item"><i class="fa-solid fa-phone"></i>${escape(p.contactPhone)}</div>
              <div class="meta-item"><i class="fa-solid fa-envelope"></i>${escape(p.contactEmail)}</div>
            </div>

            <div class="description" style="margin-top:15px;">${escape(p.description).replace(/\n/g, "<br>")}</div>

            ${p.features ? `<div class="features"><i class="fa-solid fa-star"></i> Features: ${escape(p.features)}</div>` : ""}

            ${p.status === "rejected" && p.rejectionNote ? `<div class="note">Rejection Reason: ${escape(p.rejectionNote)}</div>` : ""}

            <div class="actions" style="margin-top:20px;">
              ${p.status !== "approved" ? `<button class="btn btn-success" onclick="approve('${p._id}')">Approve</button>` : ""}
              ${p.status !== "rejected" ? `<button class="btn btn-danger" onclick="reject('${p._id}')">Reject</button>` : ""}
              <button class="btn btn-ghost" onclick="edit('${p._id}')">Edit</button>
              <button class="btn btn-ghost" onclick="del('${p._id}')">Delete</button>
              ${p.status === "approved" ? `<a href="/social.html?id=${p._id}" target="_blank" class="btn btn-primary">View Live</a>` : ""}
            </div>
          </div>
        </div>
      </div>
    `;
    }).join("");

  } catch (e) {
    console.error(e);
    document.getElementById("posts").innerHTML = `<div class="card" style="background:#fee2e2;color:#dc2626;padding:60px;text-align:center;font-size:1.3rem;">Failed to load programs</div>`;
  }
}

function escape(s) { return String(s || "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"); }

function approve(id) { if (confirm("Approve this social program?")) fetch(`${API}/${id}/approve`, { method: "PATCH" }).then(load); }
function reject(id) { const note = prompt("Reason for rejection (optional):"); if (note !== null) fetch(`${API}/${id}/reject`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note }) }).then(load); }
function del(id) { if (confirm("Delete this program permanently?")) fetch(`${API}/${id}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ adminOverride: true }) }).then(load); }

// Edit Logic
let currentEditId = null;
async function edit(id) {
  try {
    const res = await fetch(`${API}/${id}`);
    const { data } = await res.json();
    if (!data) return alert("Failed to load");

    currentEditId = id;
    document.getElementById("editId").value = id;
    document.getElementById("editName").value = data.activityName || "";
    document.getElementById("editType").value = data.type || "Sports Activities";
    document.getElementById("editLocation").value = data.location || "";
    document.getElementById("editDate").value = data.date || "";
    document.getElementById("editPhone").value = data.contactPhone || "";
    document.getElementById("editEmail").value = data.contactEmail || "";
    document.getElementById("editDesc").value = data.description || "";
    document.getElementById("editFeatures").value = data.features || "";

    document.getElementById("editModal").style.display = "flex";
  } catch (e) { console.error(e); alert("Error loading post"); }
}

async function saveEdit() {
  const id = document.getElementById("editId").value;
  const body = {
    activityName: document.getElementById("editName").value,
    type: document.getElementById("editType").value,
    location: document.getElementById("editLocation").value,
    date: document.getElementById("editDate").value,
    contactPhone: document.getElementById("editPhone").value,
    contactEmail: document.getElementById("editEmail").value,
    description: document.getElementById("editDesc").value,
    features: document.getElementById("editFeatures").value
  };

  try {
    const res = await fetch(`${API}/${id}/admin-edit`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (data.success) {
      closeEditModal();
      load();
    } else {
      alert(data.message || "Failed to save");
    }
  } catch (e) { console.error(e); alert("Error saving"); }
}

function closeEditModal() {
  document.getElementById("editModal").style.display = "none";
}

document.querySelectorAll(".filter-btn").forEach(b => b.onclick = () => {
  document.querySelectorAll(".filter-btn").forEach(x => x.classList.remove("active"));
  b.classList.add("active");
  filter = b.dataset.filter;
  load();
});

document.getElementById("refreshBtn").onclick = load;
document.getElementById("logoutBtn").onclick = () => {
  localStorage.clear();
  location.href = "/login.html";
};
setInterval(load, 50000);
load();