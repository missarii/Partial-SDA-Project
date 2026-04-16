const API = "/plan-manage";
let filter = "all";
const token = localStorage.getItem('adminToken') || localStorage.getItem('token');

if (!token) {
  alert("Please login first");
  window.location.href = "/index.html";
}

async function load() {
  document.getElementById("posts").innerHTML = `<div style="text-align:center;padding:140px;"><i class="fas fa-spinner fa-spin fa-5x" style="color:var(--primary);"></i></div>`;
  try {
    const res = await fetch(`${API}/admin/all`, {
      headers: { "Authorization": `Bearer ${token}` }
    });

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({ message: `HTTP ${res.status}` }));
      throw new Error(errorData.message || `Failed to fetch: ${res.status}`);
    }

    const { success, data = [] } = await res.json();

    if (!success) {
      throw new Error("API returned success: false");
    }

    const filtered = filter === "all" ? data : data.filter(p => p.status === filter);

    if (filtered.length === 0) {
      document.getElementById("posts").innerHTML = `<div class="empty"><i class="fa-solid fa-file-invoice-dollar"></i>No ${filter} plan managers</div>`;
      return;
    }

    document.getElementById("posts").innerHTML = filtered.map(p => `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:start;">
          <div>
            <div class="business">${escape(p.businessName)}</div>
            <div class="name"><i class="fa-solid fa-user"></i> ${escape(p.name)}</div>
          </div>
          <div class="status status-${p.status}">${p.status.toUpperCase()}</div>
        </div>

        <div class="info-grid">
          <div class="info-item"><i class="fa-solid fa-location-dot"></i><strong>Service Area:</strong> ${escape(p.serviceArea)}</div>
          <div class="info-item"><i class="fa-solid fa-id-card"></i><strong>NDIS Reg #:</strong> ${escape(p.registrationNumber)}</div>
          <div class="info-item"><i class="fa-solid fa-phone"></i>${escape(p.contactPhone)}</div>
          <div class="info-item"><i class="fa-solid fa-envelope"></i>${escape(p.contactEmail)}</div>
        </div>

        <div class="description">${escape(p.description).replace(/\n/g, "<br>")}</div>

        ${p.status === "rejected" && p.rejectionNote ? `<div class="note">Rejection Reason: ${escape(p.rejectionNote)}</div>` : ""}

        <div class="actions">
          ${p.status !== "approved" ? `<button class="btn btn-success" onclick="approve('${p._id}')">Approve</button>` : ""}
          ${p.status !== "rejected" ? `<button class="btn btn-danger" onclick="reject('${p._id}')">Reject</button>` : ""}
          <button class="btn btn-ghost" onclick="del('${p._id}')">Delete</button>
          ${p.status === "approved" ? `<a href="/plan-manage.html" target="_blank" class="btn btn-primary">View Live</a>` : ""}
        </div>
      </div>
    `).join("");

  } catch (e) {
    console.error("Load error:", e);
    document.getElementById("posts").innerHTML = `<div class="card" style="background:#fee2e2;color:#dc2626;padding:50px;text-align:center;font-size:1.2rem;">
          <i class="fa-solid fa-triangle-exclamation" style="font-size:3rem;margin-bottom:20px;"></i><br>
          Failed to load posts<br>
          <small style="font-size:0.9rem;margin-top:10px;display:block;">${e.message}</small>
        </div>`;
  }
}

function escape(s) { return String(s || "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"); }

function approve(id) { if (confirm("Approve this Plan Manager?")) fetch(`${API}/${id}/approve`, { method: "PATCH", headers: { "Authorization": `Bearer ${token}` } }).then(load); }
function reject(id) { const note = prompt("Reason for rejection (optional):"); if (note !== null) fetch(`${API}/${id}/reject`, { method: "PATCH", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` }, body: JSON.stringify({ note }) }).then(load); }
function del(id) { if (confirm("Delete this post permanently?")) fetch(`${API}/${id}`, { method: "DELETE", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` }, body: JSON.stringify({}) }).then(load); }

document.querySelectorAll(".filter-btn").forEach(b => b.onclick = () => {
  document.querySelectorAll(".filter-btn").forEach(x => x.classList.remove("active"));
  b.classList.add("active");
  filter = b.dataset.filter;
  load();
});

document.getElementById("refreshBtn").onclick = load;
document.getElementById("logoutBtn").onclick = () => {
  localStorage.clear();
  location.href = "/index.html";
};
setInterval(load, 45000);
load();