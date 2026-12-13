<?php
require_once 'koneksi.php';

$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;

if ($method === 'GET') {
    $stmt = $pdo->query("
        SELECT id, category, amount, expense_date, note
        FROM expenses
        ORDER BY expense_date DESC, id DESC
    ");
    sendJson($stmt->fetchAll());
}

if ($method === 'POST') {
    $data = getJsonInput();
    $category = trim($data['category'] ?? '');
    $amount = (int)($data['amount'] ?? 0);
    $expenseDate = trim($data['expense_date'] ?? '');
    $note = trim($data['note'] ?? '');

    if ($category === '' || $amount <= 0 || $expenseDate === '' || $note === '') {
        sendJson(['message' => 'Jenis pengeluaran, jumlah (> 0), tanggal, dan keterangan wajib diisi.'], 400);
    }

    $stmt = $pdo->prepare("
        INSERT INTO expenses (category, amount, expense_date, note)
        VALUES (?, ?, ?, ?)
    ");
    $stmt->execute([$category, $amount, $expenseDate, $note]);
    sendJson(['id' => (int)$pdo->lastInsertId(), 'message' => 'Pengeluaran berhasil dicatat.'], 201);
}

if ($method === 'DELETE') {
    if ($id <= 0) sendJson(['message' => 'ID pengeluaran tidak valid.'], 400);

    $stmt = $pdo->prepare("DELETE FROM expenses WHERE id = ?");
    $stmt->execute([$id]);
    sendJson(['message' => 'Pengeluaran berhasil dihapus.']);
}