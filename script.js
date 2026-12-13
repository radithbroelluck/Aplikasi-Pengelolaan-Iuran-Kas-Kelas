(() => {
  "use strict";

  // Helper pemilih elemen DOM tunggal dan jamak
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  // Format tanggal hari ini (YYYY-MM-DD) untuk input type="date"
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  // Format angka ke mata uang Rupiah (contoh: Rp5.000)
  const money = (value) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(Number(value) || 0);

  // Format tanggal ISO (YYYY-MM-DD) ke format Indonesia yang mudah dibaca
  const prettyDate = (value) => {
    if (!value) return "—";
    const [y, m, d] = value.split("-").map(Number);
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(y, m - 1, d));
  };

  // Mencegah XSS dengan mengonversi karakter khusus HTML
  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[ch]));

  // Membuat baris kosong pada tabel jika data tidak ada
  const emptyRow = (cols, message) =>
    `<tr><td colspan="${cols}" class="empty">${escapeHTML(message)}</td></tr>`;

  // State lokal di memori (selalu disinkronkan dari respon API PHP)
  const state = {
    members: [],
    dues: [],
    payments: [],
    expenses: [],
    transactions: [],
  };

  // Menampilkan notifikasi toast di pojok layar
  function notify(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => toast.classList.remove("show"), 2800);
  }

  // Helper request HTTP ke backend PHP (api/*.php)
  async function apiRequest(url, options = {}) {
    const config = {
      method: options.method || "GET",
      headers: { "Content-Type": "application/json" },
    };
    if (options.body !== undefined) {
      config.body = JSON.stringify(options.body);
    }
    const res = await fetch(url, config);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || `Request gagal (${res.status})`);
    }
    return data;
  }

  // Navigasi sidebar responsif untuk layar kecil
  $("#menuBtn")?.addEventListener("click", () => {
    $("#sidebar")?.classList.toggle("open");
  });
  document.addEventListener("click", (e) => {
    const sidebar = $("#sidebar");
    const menuBtn = $("#menuBtn");
    if (
      window.innerWidth <= 800 &&
      sidebar?.classList.contains("open") &&
      !sidebar.contains(e.target) &&
      !menuBtn?.contains(e.target)
    ) {
      sidebar.classList.remove("open");
    }
  });

  // =========================================================================
  // CRUD 1: ANGGOTA KELAS (anggota.html <-> api/members.php)
  // =========================================================================

  // Mengembalikan form anggota ke mode tambah baru
  function resetMemberForm() {
    $("#memberForm")?.reset();
    if ($("#memberId")) $("#memberId").value = "";
    if ($("#memberFormTitle")) $("#memberFormTitle").textContent = "Tambah anggota kelas";
    if ($("#memberSubmit")) $("#memberSubmit").textContent = "＋ Tambah anggota";
    $("#memberCancel")?.classList.add("hidden");
  }

  // [READ] Mengambil daftar anggota dari MySQL via GET api/members.php
  async function loadMembers(search = "") {
    if (!$("#memberRows") && !$("#paymentMember") && !$("#filterMember")) return;
    const query = search ? `?search=${encodeURIComponent(search)}` : "";
    state.members = await apiRequest(`api/members.php${query}`);
    renderMembers();
    populateMemberSelects();
  }

  // Merender tabel anggota di halaman anggota.html
  function renderMembers() {
    const tbody = $("#memberRows");
    if (!tbody) return;
    const q = ($("#memberSearch")?.value || "").trim();
    if ($("#memberCountLabel")) {
      $("#memberCountLabel").textContent = `${state.members.length} anggota terdaftar`;
    }
    tbody.innerHTML = state.members.length
      ? state.members
          .map(
            (m) => `
          <tr>
            <td><b>${escapeHTML(m.name)}</b></td>
            <td>${escapeHTML(m.member_no)}</td>
            <td>${money(m.total_paid)}</td>
            <td>
              <div class="action-group">
                <button class="action-btn" data-action="edit-member" data-id="${m.id}">Edit</button>
                <button class="action-btn danger" data-action="delete-member" data-id="${m.id}">Hapus</button>
              </div>
            </td>
          </tr>`
          )
          .join("")
      : emptyRow(4, q ? "Anggota tidak ditemukan." : "Belum ada anggota. Tambahkan anggota melalui formulir di atas.");
  }

  // [CREATE & UPDATE] Menyimpan anggota baru (POST) atau mengubah data (PUT)
  $("#memberForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = ($("#memberId")?.value || "").trim();
    const name = ($("#memberName")?.value || "").trim();
    const member_no = ($("#memberNo")?.value || "").trim();
    if (!name || !member_no) return notify("Nama dan NIS/nomor anggota wajib diisi.");

    try {
      if (id) {
        await apiRequest(`api/members.php?id=${encodeURIComponent(id)}`, {
          method: "PUT",
          body: { name, member_no },
        });
        notify("Data anggota berhasil diperbarui.");
      } else {
        await apiRequest("api/members.php", {
          method: "POST",
          body: { name, member_no },
        });
        notify("Anggota berhasil ditambahkan.");
      }
      resetMemberForm();
      await loadMembers(($("#memberSearch")?.value || "").trim());
    } catch (err) {
      notify(err.message);
    }
  });

  // Mengisi form dengan data anggota yang ingin diedit
  function editMember(id) {
    const m = state.members.find((x) => String(x.id) === String(id));
    if (!m) return;
    $("#memberId").value = m.id;
    $("#memberName").value = m.name;
    $("#memberNo").value = m.member_no;
    $("#memberFormTitle").textContent = "Edit anggota kelas";
    $("#memberSubmit").textContent = "Simpan perubahan";
    $("#memberCancel").classList.remove("hidden");
    $("#memberName").focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // [DELETE] Menghapus anggota dari database via DELETE api/members.php?id=...
  async function deleteMember(id) {
    const m = state.members.find((x) => String(x.id) === String(id));
    if (!m) return;
    if (!confirm(`Hapus anggota "${m.name}"?`)) return;

    try {
      await apiRequest(`api/members.php?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      notify("Anggota berhasil dihapus.");
      await loadMembers(($("#memberSearch")?.value || "").trim());
    } catch (err) {
      notify(err.message);
    }
  }

  $("#memberCancel")?.addEventListener("click", resetMemberForm);
  $("#memberSearch")?.addEventListener("input", (e) => {
    loadMembers(e.target.value.trim()).catch((err) => notify(err.message));
  });

  // =========================================================================
  // CRUD 2: JENIS IURAN (jenis-iuran.html <-> api/dues.php)
  // =========================================================================

  // Mengembalikan form jenis iuran ke mode tambah baru
  function resetDueForm() {
    $("#dueForm")?.reset();
    if ($("#dueId")) $("#dueId").value = "";
    if ($("#dueFormTitle")) $("#dueFormTitle").textContent = "Tambah jenis iuran/tagihan";
    if ($("#dueSubmit")) $("#dueSubmit").textContent = "＋ Tambah jenis iuran";
    $("#dueCancel")?.classList.add("hidden");
  }

  // [READ] Mengambil daftar jenis iuran dari MySQL via GET api/dues.php
  async function loadDues() {
    if (!$("#dueRows") && !$("#paymentDue")) return;
    state.dues = await apiRequest("api/dues.php");
    renderDues();
    populateDueSelect();
  }

  // Merender tabel jenis iuran di halaman jenis-iuran.html
  function renderDues() {
    const tbody = $("#dueRows");
    if (!tbody) return;
    tbody.innerHTML = state.dues.length
      ? state.dues
          .map(
            (d) => `
          <tr>
            <td><b>${escapeHTML(d.name)}</b></td>
            <td class="right">${money(d.amount)}</td>
            <td>
              <div class="action-group">
                <button class="action-btn" data-action="edit-due" data-id="${d.id}">Edit</button>
                <button class="action-btn danger" data-action="delete-due" data-id="${d.id}">Hapus</button>
              </div>
            </td>
          </tr>`
          )
          .join("")
      : emptyRow(3, "Belum ada jenis iuran. Tambahkan jenis iuran terlebih dahulu.");
  }

  // [CREATE & UPDATE] Menyimpan jenis iuran baru (POST) atau mengubahnya (PUT)
  $("#dueForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = ($("#dueId")?.value || "").trim();
    const name = ($("#dueName")?.value || "").trim();
    const amount = Number($("#dueAmount")?.value);
    if (!name || !Number.isFinite(amount) || amount <= 0) {
      return notify("Isi nama dan nominal iuran dengan benar.");
    }

    try {
      if (id) {
        await apiRequest(`api/dues.php?id=${encodeURIComponent(id)}`, {
          method: "PUT",
          body: { name, amount },
        });
        notify("Jenis iuran berhasil diperbarui.");
      } else {
        await apiRequest("api/dues.php", {
          method: "POST",
          body: { name, amount },
        });
        notify("Jenis iuran berhasil ditambahkan.");
      }
      resetDueForm();
      await loadDues();
    } catch (err) {
      notify(err.message);
    }
  });

  // Mengisi form dengan data jenis iuran yang ingin diedit
  function editDue(id) {
    const d = state.dues.find((x) => String(x.id) === String(id));
    if (!d) return;
    $("#dueId").value = d.id;
    $("#dueName").value = d.name;
    $("#dueAmount").value = d.amount;
    $("#dueFormTitle").textContent = "Edit jenis iuran";
    $("#dueSubmit").textContent = "Simpan perubahan";
    $("#dueCancel").classList.remove("hidden");
    $("#dueName").focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // [DELETE] Menghapus jenis iuran dari database via DELETE api/dues.php?id=...
  async function deleteDue(id) {
    const d = state.dues.find((x) => String(x.id) === String(id));
    if (!d) return;
    if (!confirm(`Hapus jenis iuran "${d.name}"?`)) return;

    try {
      await apiRequest(`api/dues.php?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      notify("Jenis iuran berhasil dihapus.");
      await loadDues();
    } catch (err) {
      notify(err.message);
    }
  }

  $("#dueCancel")?.addEventListener("click", resetDueForm);

  // Mengisi pilihan dropdown anggota & jenis iuran
  function populateMemberSelects() {
    const options = state.members
      .map((m) => `<option value="${m.id}">${escapeHTML(m.name)} (${escapeHTML(m.member_no)})</option>`)
      .join("");
    const paySel = $("#paymentMember");
    const filterSel = $("#filterMember");
    if (paySel) {
      const prev = paySel.value;
      paySel.innerHTML = '<option value="">Pilih anggota...</option>' + options;
      paySel.value = prev;
    }
    if (filterSel) {
      const prev = filterSel.value;
      filterSel.innerHTML = '<option value="">Semua anggota</option>' + options;
      filterSel.value = prev;
    }
  }

  function populateDueSelect() {
    const dueSel = $("#paymentDue");
    if (!dueSel) return;
    const prev = dueSel.value;
    dueSel.innerHTML =
      '<option value="">Pilih jenis iuran...</option>' +
      state.dues.map((d) => `<option value="${d.id}">${escapeHTML(d.name)} — ${money(d.amount)}</option>`).join("");
    dueSel.value = prev;
  }

  // Otomatis mengisi nominal standar saat jenis iuran dipilih
  $("#paymentDue")?.addEventListener("change", () => {
    const d = state.dues.find((x) => String(x.id) === String($("#paymentDue").value));
    if (d && $("#paymentAmount")) $("#paymentAmount").value = d.amount;
  });

  // =========================================================================
  // CRUD 3: PEMBAYARAN IURAN (pembayaran.html <-> api/payments.php)
  // =========================================================================

  // [READ] Mengambil riwayat pembayaran iuran dari MySQL
  async function loadPayments() {
    if (!$("#paymentRows")) return;
    state.payments = await apiRequest("api/payments.php");
    $("#paymentRows").innerHTML = state.payments.length
      ? state.payments
          .map(
            (p) => `
          <tr>
            <td>${prettyDate(p.paid_date)}</td>
            <td>${escapeHTML(p.member_name)}</td>
            <td>${escapeHTML(p.due_name)}</td>
            <td>${escapeHTML(p.note || "—")}</td>
            <td class="right positive">${money(p.amount)}</td>
            <td><button class="action-btn danger" data-action="delete-payment" data-id="${p.id}">Hapus</button></td>
          </tr>`
          )
          .join("")
      : emptyRow(6, "Belum ada pembayaran yang dicatat.");
  }

  // [CREATE] Menyimpan pembayaran iuran baru ke database via POST api/payments.php
  $("#paymentForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const member_id = Number($("#paymentMember")?.value);
    const due_id = Number($("#paymentDue")?.value);
    const amount = Number($("#paymentAmount")?.value);
    const paid_date = $("#paymentDate")?.value || "";
    const note = ($("#paymentNote")?.value || "").trim();

    if (!member_id || !due_id) return notify("Pilih anggota dan jenis iuran.");
    if (!Number.isFinite(amount) || amount <= 0) return notify("Nominal pembayaran harus lebih dari nol.");
    if (!paid_date) return notify("Tanggal pembayaran wajib diisi.");

    try {
      await apiRequest("api/payments.php", {
        method: "POST",
        body: { member_id, due_id, amount, paid_date, note },
      });
      $("#paymentForm").reset();
      $("#paymentDate").value = todayISO();
      notify("Pembayaran berhasil dicatat.");
      await loadPayments();
    } catch (err) {
      notify(err.message);
    }
  });

  // [DELETE] Menghapus data pembayaran dari database via DELETE api/payments.php?id=...
  async function deletePayment(id) {
    if (!confirm("Hapus data pembayaran ini?")) return;
    try {
      await apiRequest(`api/payments.php?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      notify("Pembayaran berhasil dihapus.");
      await loadPayments();
    } catch (err) {
      notify(err.message);
    }
  }

  // =========================================================================
  // CRUD 4: PENGELUARAN KAS (pengeluaran.html <-> api/expenses.php)
  // =========================================================================

  // [READ] Mengambil riwayat pengeluaran kas dari MySQL
  async function loadExpenses() {
    if (!$("#expenseRows")) return;
    state.expenses = await apiRequest("api/expenses.php");
    $("#expenseRows").innerHTML = state.expenses.length
      ? state.expenses
          .map(
            (ex) => `
          <tr>
            <td>${prettyDate(ex.expense_date)}</td>
            <td>${escapeHTML(ex.category)}</td>
            <td>${escapeHTML(ex.note)}</td>
            <td class="right negative">${money(ex.amount)}</td>
            <td><button class="action-btn danger" data-action="delete-expense" data-id="${ex.id}">Hapus</button></td>
          </tr>`
          )
          .join("")
      : emptyRow(5, "Belum ada pengeluaran yang dicatat.");
  }

  // [CREATE] Menyimpan pengeluaran kas baru ke database via POST api/expenses.php
  $("#expenseForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const category = ($("#expenseCategory")?.value || "").trim();
    const amount = Number($("#expenseAmount")?.value);
    const expense_date = $("#expenseDate")?.value || "";
    const note = ($("#expenseNote")?.value || "").trim();

    if (!category || !note || !expense_date || !Number.isFinite(amount) || amount <= 0) {
      return notify("Lengkapi detail pengeluaran dengan benar.");
    }

    try {
      await apiRequest("api/expenses.php", {
        method: "POST",
        body: { category, amount, expense_date, note },
      });
      $("#expenseForm").reset();
      $("#expenseDate").value = todayISO();
      notify("Pengeluaran berhasil dicatat.");
      await loadExpenses();
    } catch (err) {
      notify(err.message);
    }
  });

  // [DELETE] Menghapus data pengeluaran dari database via DELETE api/expenses.php?id=...
  async function deleteExpense(id) {
    if (!confirm("Hapus data pengeluaran ini?")) return;
    try {
      await apiRequest(`api/expenses.php?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      notify("Pengeluaran berhasil dihapus.");
      await loadExpenses();
    } catch (err) {
      notify(err.message);
    }
  }

  // =========================================================================
  // SEMUA TRANSAKSI & FILTER (transaksi.html <-> api/transactions.php)
  // =========================================================================

  // [READ + FILTER] Mengambil daftar transaksi gabungan sesuai filter
  async function loadTransactions() {
    if (!$("#transactionRows")) return;
    const params = new URLSearchParams();
    const member_id = $("#filterMember")?.value || "";
    const type = ($("#filterType")?.value || "").trim();
    const note = ($("#filterNote")?.value || "").trim();
    const from = $("#filterFrom")?.value || "";
    const to = $("#filterTo")?.value || "";
    const kind = $("#filterKind")?.value || "";

    if (member_id) params.set("member_id", member_id);
    if (type) params.set("type", type);
    if (note) params.set("note", note);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (kind) params.set("kind", kind);

    const qs = params.toString() ? `?${params.toString()}` : "";
    const result = await apiRequest(`api/transactions.php${qs}`);
    const list = result.transactions || [];
    const sum = result.summary || { count: 0, total_income: 0, total_expense: 0 };

    $("#transactionRows").innerHTML = list.length
      ? list
          .map((t) => {
            const isIncome = t.kind === "income";
            return `
            <tr>
              <td>${prettyDate(t.date)}</td>
              <td><span class="badge ${isIncome ? "income" : "expense"}">${isIncome ? "Pemasukan" : "Pengeluaran"}</span></td>
              <td>${escapeHTML(t.member_name || "—")}</td>
              <td>${escapeHTML(t.type_name)}</td>
              <td>${escapeHTML(t.note || "—")}</td>
              <td class="right ${isIncome ? "positive" : "negative"}">${isIncome ? "+" : "−"} ${money(t.amount)}</td>
              <td><button class="action-btn danger" data-action="delete-transaction" data-id="${t.id}">Hapus</button></td>
            </tr>`;
          })
          .join("")
      : emptyRow(7, "Tidak ada transaksi yang sesuai.");

    if ($("#filterSummary")) {
      $("#filterSummary").textContent = `Menampilkan ${sum.count} transaksi • Pemasukan ${money(sum.total_income)} • Pengeluaran ${money(sum.total_expense)}`;
    }
  }

  // [DELETE] Menghapus transaksi (income-1 / expense-2) via DELETE api/transactions.php
  async function deleteTransaction(compositeId) {
    if (!confirm("Hapus transaksi ini?")) return;
    try {
      await apiRequest(`api/transactions.php?id=${encodeURIComponent(compositeId)}`, {
        method: "DELETE",
      });
      notify("Transaksi dihapus dan saldo diperbarui.");
      await Promise.all([loadTransactions(), loadPayments(), loadExpenses()]);
    } catch (err) {
      notify(err.message);
    }
  }

  ["filterMember", "filterType", "filterNote", "filterFrom", "filterTo", "filterKind"].forEach((id) => {
    $("#" + id)?.addEventListener("input", () => {
      loadTransactions().catch((err) => notify(err.message));
    });
  });

  $("#clearFilters")?.addEventListener("click", () => {
    ["filterMember", "filterType", "filterNote", "filterFrom", "filterTo", "filterKind"].forEach((id) => {
      const el = $("#" + id);
      if (el) el.value = "";
    });
    loadTransactions().catch((err) => notify(err.message));
  });

  // =========================================================================
  // DASHBOARD (dashboard.html <-> api/dashboard.php)
  // =========================================================================

  // [READ] Memuat ringkasan kas, statistik bulan ini, dan transaksi terbaru
  async function loadDashboard() {
    if (!$("#dashIncome")) return;
    const d = await apiRequest("api/dashboard.php");
    $("#dashIncome").textContent = money(d.total_income);
    $("#dashExpense").textContent = money(d.total_expense);
    $("#dashBalance").textContent = money(d.balance);
    $("#dashMembers").textContent = d.total_members;

    $("#monthIncome").textContent = money(d.month_income);
    $("#monthExpense").textContent = money(d.month_expense);
    $("#monthNet").textContent = money(d.month_net);

    const recent = d.recent_transactions || [];
    $("#recentRows").innerHTML = recent.length
      ? recent
          .map(
            (t) => `
          <tr>
            <td>${prettyDate(t.date)}</td>
            <td><span class="badge ${t.kind === "income" ? "income" : "expense"}">${t.kind === "income" ? "Masuk" : "Keluar"}</span></td>
            <td>${escapeHTML(t.description || t.type_name)}</td>
            <td class="right ${t.kind === "income" ? "positive" : "negative"}">${t.kind === "income" ? "+" : "−"} ${money(t.amount)}</td>
          </tr>`
          )
          .join("")
      : emptyRow(4, "Belum ada transaksi. Mulai dengan mencatat pembayaran atau pengeluaran.");
  }

  // =========================================================================
  // REKAP & BUKU KAS (rekap.html <-> api/reports.php)
  // =========================================================================

  // [READ] Memuat rekap periode, pembayaran per anggota, dan buku kas
  async function loadReports() {
    if (!$("#reportIncome")) return;
    const from = $("#reportFrom")?.value || "";
    const to = $("#reportTo")?.value || "";
    if (from && to && from > to) {
      return notify("Tanggal awal tidak boleh melewati tanggal akhir.");
    }

    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const qs = params.toString() ? `?${params.toString()}` : "";

    const r = await apiRequest(`api/reports.php${qs}`);
    const sum = r.summary || { income: 0, expense: 0, net: 0 };
    $("#reportIncome").textContent = money(sum.income);
    $("#reportExpense").textContent = money(sum.expense);
    $("#reportNet").textContent = money(sum.net);

    const members = r.member_summary || [];
    $("#memberReportRows").innerHTML = members.length
      ? members
          .map(
            (m) => `
          <tr>
            <td>${escapeHTML(m.name)}</td>
            <td>${escapeHTML(m.member_no)}</td>
            <td>${m.tx_count}</td>
            <td class="right">${money(m.total_payment)}</td>
          </tr>`
          )
          .join("")
      : emptyRow(4, "Tidak ada pembayaran anggota pada periode ini.");

    const book = r.cashbook || [];
    $("#cashbookRows").innerHTML = book.length
      ? book
          .map((row) => {
            const bal = Number(row.running_balance || 0);
            return `
            <tr>
              <td>${prettyDate(row.date)}</td>
              <td>${escapeHTML(row.description)}</td>
              <td class="positive">${row.income > 0 ? money(row.income) : "—"}</td>
              <td class="negative">${row.expense > 0 ? money(row.expense) : "—"}</td>
              <td class="${bal >= 0 ? "positive" : "negative"}">${money(bal)}</td>
            </tr>`;
          })
          .join("")
      : emptyRow(5, "Tidak ada transaksi pada periode ini.");
  }

  $("#applyReport")?.addEventListener("click", () => {
    loadReports().catch((err) => notify(err.message));
  });
  $("#reportFrom")?.addEventListener("change", () => {
    loadReports().catch((err) => notify(err.message));
  });
  $("#reportTo")?.addEventListener("change", () => {
    loadReports().catch((err) => notify(err.message));
  });
  $("#printReport")?.addEventListener("click", () => window.print());

  // Delegasi klik tombol aksi (Edit / Hapus) pada tabel
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === "edit-member") editMember(id);
    if (action === "delete-member") deleteMember(id).catch((err) => notify(err.message));
    if (action === "edit-due") editDue(id);
    if (action === "delete-due") deleteDue(id).catch((err) => notify(err.message));
    if (action === "delete-payment") deletePayment(id).catch((err) => notify(err.message));
    if (action === "delete-expense") deleteExpense(id).catch((err) => notify(err.message));
    if (action === "delete-transaction") deleteTransaction(id).catch((err) => notify(err.message));
  });

  // Inisialisasi saat halaman pertama kali dibuka
  async function init() {
    if ($("#today")) {
      $("#today").textContent = new Intl.DateTimeFormat("id-ID", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date());
    }
    if ($("#paymentDate")) $("#paymentDate").value = todayISO();
    if ($("#expenseDate")) $("#expenseDate").value = todayISO();

    try {
      await Promise.all([
        loadMembers(),
        loadDues(),
        loadPayments(),
        loadExpenses(),
        loadTransactions(),
        loadDashboard(),
        loadReports(),
      ]);
    } catch (err) {
      notify(`Gagal memuat data dari server: ${err.message}`);
    }
  }

  init();
})();